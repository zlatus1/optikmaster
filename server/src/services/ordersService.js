// Сервис заказов: создание, редактирование, смена статуса, права доступа по ролям
const { tx } = require('../db');
const repo = require('../repositories/ordersRepository');
const clientsRepo = require('../repositories/clientsRepository');
const servicesRepo = require('../repositories/servicesRepository');
const usersRepo = require('../repositories/usersRepository');
const rates = require('./ratesService');
const { canTransition, allowedTransitions, priceInRub, orderTotals, suggestDueDate } = require('./domain');
const { AppError, notFound } = require('../utils/errors');
const { paginate, pageResult } = require('../utils/pagination');

// Мастер видит и меняет только назначенные ему заказы
function assertAccess(order, user) {
  if (user.role === 'master' && order.master_id !== user.id) throw new AppError(403, 'Заказ назначен другому мастеру');
}

function list(query, user) {
  const filter = { ...query };
  if (user.role === 'master') filter.masterId = user.id;
  const pg = paginate(query.page, query.limit);
  const { items, total } = repo.list(filter, pg);
  return pageResult(items, total, pg);
}

function get(id, user) {
  const order = repo.findById(id);
  if (!order) throw notFound('Заказ');
  assertAccess(order, user);
  const items = repo.items(id);
  return {
    ...order,
    items,
    prescription: repo.prescription(id),
    history: repo.history(id),
    totals: orderTotals(items.map((i) => ({ quantity: i.quantity, unitPrice: i.unit_price })), order.prepayment),
    allowed_statuses: allowedTransitions(order.status, user.role),
  };
}

// Позиции заказа: цена берётся из прайса (с пересчётом по курсу ЦБ), если не задана вручную
async function resolveItems(items) {
  const r = await rates.getRatesSafe();
  const durations = [];
  const resolved = items.map((it) => {
    if (!it.serviceId) {
      if (!it.name || it.unitPrice === undefined) throw new AppError(400, 'Для произвольной позиции укажите название и цену');
      return { serviceId: null, name: it.name, quantity: it.quantity, unitPrice: it.unitPrice };
    }
    const s = servicesRepo.findById(it.serviceId);
    if (!s) throw new AppError(400, `Позиция прайса #${it.serviceId} не найдена`);
    durations.push(s.duration_days);
    const price = it.unitPrice ?? priceInRub(s.base_price, s.currency, s.markup_percent, r);
    if (price === null) throw new AppError(503, `Нет курса ${s.currency} для расчёта цены «${s.name}»`);
    return { serviceId: s.id, name: it.name || s.name, quantity: it.quantity, unitPrice: price };
  });
  return { resolved, durations };
}

function validateRefs(data) {
  if (!clientsRepo.findById(data.clientId)) throw new AppError(400, 'Клиент не найден');
  if (data.masterId) {
    const m = usersRepo.findById(data.masterId);
    if (!m || m.role !== 'master' || !m.is_active) throw new AppError(400, 'Мастер не найден или неактивен');
  }
}

async function create(data, user) {
  validateRefs(data);
  const { resolved, durations } = await resolveItems(data.items);
  const status = repo.statusByCode('new');
  const id = tx(() => {
    const orderId = repo.create({
      ...data,
      number: repo.nextNumber(),
      managerId: user.id,
      statusId: status.id,
      dueDate: data.dueDate || suggestDueDate(durations),
    });
    repo.replaceItems(orderId, resolved);
    if (data.type === 'manufacture' && data.prescription) repo.savePrescription(orderId, data.prescription);
    repo.addHistory(orderId, status.id, user.id, 'Заказ принят');
    return orderId;
  });
  return get(id, user);
}

async function update(id, data, user) {
  const order = repo.findById(id);
  if (!order) throw notFound('Заказ');
  if (order.is_final) throw new AppError(409, 'Завершённый заказ нельзя редактировать');
  validateRefs(data);
  const { resolved } = await resolveItems(data.items);
  tx(() => {
    repo.update(id, { ...data, dueDate: data.dueDate || order.due_date });
    repo.replaceItems(id, resolved);
    repo.savePrescription(id, data.type === 'manufacture' ? data.prescription : null);
  });
  return get(id, user);
}

function changeStatus(id, { status, comment }, user) {
  const order = repo.findById(id);
  if (!order) throw notFound('Заказ');
  assertAccess(order, user);
  if (!canTransition(order.status, status, user.role)) {
    throw new AppError(409, `Переход «${order.status_name}» → «${repo.statusByCode(status).name}» недоступен`);
  }
  const target = repo.statusByCode(status);
  tx(() => {
    repo.setStatus(id, target.id, target.is_final);
    repo.addHistory(id, target.id, user.id, comment);
  });
  return get(id, user);
}

function remove(id) {
  if (!repo.remove(id)) throw notFound('Заказ');
}

// Публичная проверка статуса заказа (гость): нужен номер и телефон клиента
function track(number, phone) {
  const order = repo.findByNumber(number.toUpperCase().replace(/^OM/, 'ОМ'));
  if (!order || order.client_phone !== phone) throw new AppError(404, 'Заказ не найден. Проверьте номер и телефон');
  return {
    number: order.number,
    type: order.type,
    status: order.status,
    status_name: order.status_name,
    due_date: order.due_date,
    created_at: order.created_at,
    total: order.total,
    prepayment: order.prepayment,
    history: repo.history(order.id).map(({ status_name, created_at }) => ({ status_name, created_at })),
  };
}

function dashboard(user) {
  const masterId = user.role === 'master' ? user.id : undefined;
  return {
    byStatus: repo.countByStatus(masterId),
    overdue: repo.overdueCount(masterId),
    revenue: user.role === 'master' ? [] : repo.revenueByMonth(6),
    mastersLoad: user.role === 'master' ? [] : repo.mastersLoad(),
    upcoming: repo.list({ active: true, masterId, sort: 'due_asc' }, { limit: 6, offset: 0 }).items,
  };
}

module.exports = { list, get, create, update, changeStatus, remove, track, dashboard, statuses: repo.statuses };
