// Маршруты REST API. Права доступа:
//   admin   — всё, включая сотрудников, прайс и удаление;
//   manager — клиенты, заказы (приём, выдача), справочная информация;
//   master  — только назначенные ему заказы и смена их статуса;
//   гость   — вход, заявка на регистрацию сотрудника, проверка статуса заказа по номеру и телефону.
const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const S = require('../validation/schemas');
const { validate } = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { AppError, notFound } = require('../utils/errors');
const { paginate, pageResult } = require('../utils/pagination');
const users = require('../services/usersService');
const prices = require('../services/priceService');
const orders = require('../services/ordersService');
const rates = require('../services/ratesService');
const dadata = require('../services/dadataService');
const clientsRepo = require('../repositories/clientsRepository');

const router = express.Router();
const idParam = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'Некорректный идентификатор');
  return id;
};
// Защита от перебора паролей и номеров заказов
const strictLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.isTest ? 1000 : 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Слишком много попыток, попробуйте позже' } });

const STAFF = ['admin', 'manager'];

// ---------- Публичные маршруты ----------
router.get('/health', (_req, res) => res.json({ status: 'ok', dadata: dadata.isConfigured() }));

router.post('/auth/register', strictLimit, validate(S.register), async (req, res) => {
  const user = await users.register(req.body);
  res.status(201).json({ message: 'Заявка на регистрацию принята. Войти можно после подтверждения администратором.', user });
});

router.post('/auth/login', strictLimit, validate(S.login), async (req, res) => {
  res.json(await users.login(req.body.email, req.body.password));
});

router.post('/public/track', strictLimit, validate(S.track), (req, res) => {
  res.json(orders.track(req.body.number, req.body.phone));
});

// ---------- Всё ниже — только для авторизованных ----------
router.use(authenticate);

router.get('/auth/me', (req, res) => res.json(req.user));
router.put('/auth/password', validate(S.changePassword), async (req, res) => {
  await users.changePassword(req.user.id, req.body.currentPassword, req.body.newPassword);
  res.json({ message: 'Пароль изменён' });
});

router.get('/dashboard', (req, res) => res.json(orders.dashboard(req.user)));

// ---------- Сотрудники (админ-панель) ----------
router.get('/users/masters', authorize(...STAFF), (_req, res) => {
  res.json(users.list({ role: 'master' }).filter((u) => u.is_active));
});
router.get('/users', authorize('admin'), (req, res) => res.json(users.list({ role: req.query.role, search: req.query.search })));
router.post('/users', authorize('admin'), validate(S.userCreate), async (req, res) => res.status(201).json(await users.create(req.body)));
router.put('/users/:id', authorize('admin'), validate(S.userUpdate), async (req, res) => res.json(await users.update(idParam(req), req.body, req.user)));
router.delete('/users/:id', authorize('admin'), (req, res) => { users.remove(idParam(req), req.user); res.status(204).end(); });

// ---------- Клиенты ----------
router.get('/clients', authorize(...STAFF), validate(S.clientsQuery, 'query'), (req, res) => {
  const pg = paginate(req.validQuery.page, req.validQuery.limit);
  const { items, total } = clientsRepo.list(req.validQuery, pg);
  res.json(pageResult(items, total, pg));
});
router.get('/clients/:id', authorize(...STAFF), (req, res) => {
  const client = clientsRepo.findById(idParam(req));
  if (!client) throw notFound('Клиент');
  res.json(client);
});
router.post('/clients', authorize(...STAFF), validate(S.client), (req, res) => {
  res.status(201).json(clientsRepo.findById(clientsRepo.create(req.body)));
});
router.put('/clients/:id', authorize(...STAFF), validate(S.client), (req, res) => {
  const id = idParam(req);
  if (!clientsRepo.findById(id)) throw notFound('Клиент');
  clientsRepo.update(id, req.body);
  res.json(clientsRepo.findById(id));
});
router.delete('/clients/:id', authorize('admin'), (req, res) => {
  const client = clientsRepo.findById(idParam(req));
  if (!client) throw notFound('Клиент');
  if (client.orders_count > 0) throw new AppError(409, 'У клиента есть заказы — удаление невозможно');
  clientsRepo.remove(client.id);
  res.status(204).end();
});

// ---------- Прайс-лист ----------
router.get('/categories', (_req, res) => res.json(prices.categories()));
router.post('/categories', authorize('admin'), validate(S.category), (req, res) => res.status(201).json({ id: prices.createCategory(req.body.name), name: req.body.name }));
router.put('/categories/:id', authorize('admin'), validate(S.category), (req, res) => { prices.updateCategory(idParam(req), req.body.name); res.json({ id: idParam(req), name: req.body.name }); });
router.delete('/categories/:id', authorize('admin'), (req, res) => { prices.removeCategory(idParam(req)); res.status(204).end(); });

router.get('/services', async (req, res) => {
  const active = req.query.active === undefined ? undefined : req.query.active === 'true';
  res.json(await prices.list({ search: req.query.search, categoryId: Number(req.query.categoryId) || undefined, active }));
});
router.get('/services/:id', async (req, res) => res.json(await prices.get(idParam(req))));
router.post('/services', authorize('admin'), validate(S.service), async (req, res) => res.status(201).json(await prices.create(req.body)));
router.put('/services/:id', authorize('admin'), validate(S.service), async (req, res) => res.json(await prices.update(idParam(req), req.body)));
router.delete('/services/:id', authorize('admin'), (req, res) => { prices.remove(idParam(req)); res.status(204).end(); });

// ---------- Заказы ----------
router.get('/statuses', (_req, res) => res.json(orders.statuses()));
router.get('/orders', validate(S.ordersQuery, 'query'), (req, res) => res.json(orders.list(req.validQuery, req.user)));
router.get('/orders/:id', (req, res) => res.json(orders.get(idParam(req), req.user)));
router.post('/orders', authorize(...STAFF), validate(S.order), async (req, res) => res.status(201).json(await orders.create(req.body, req.user)));
router.put('/orders/:id', authorize(...STAFF), validate(S.order), async (req, res) => res.json(await orders.update(idParam(req), req.body, req.user)));
router.patch('/orders/:id/status', validate(S.statusChange), (req, res) => res.json(orders.changeStatus(idParam(req), req.body, req.user)));
router.delete('/orders/:id', authorize('admin'), (req, res) => { orders.remove(idParam(req)); res.status(204).end(); });

// ---------- Сторонние API ----------
router.get('/rates', async (_req, res) => res.json(await rates.getRates()));
router.post('/rates/refresh', authorize('admin'), async (_req, res) => res.json(await rates.getRates({ force: true })));

const q = (req) => {
  const v = String(req.query.q || '').trim();
  if (v.length < 2 || v.length > 200) throw new AppError(400, 'Строка поиска: от 2 до 200 символов');
  return v;
};
router.get('/dadata/party/:inn', authorize(...STAFF), async (req, res) => {
  if (!/^\d{10}$|^\d{12}$/.test(req.params.inn)) throw new AppError(400, 'ИНН — 10 или 12 цифр');
  res.json(await dadata.findPartyByInn(req.params.inn));
});
router.get('/dadata/suggest/party', authorize(...STAFF), async (req, res) => res.json(await dadata.suggestParty(q(req))));
router.get('/dadata/suggest/address', authorize(...STAFF), async (req, res) => res.json(await dadata.suggestAddress(q(req))));

router.use((_req, _res, next) => next(new AppError(404, 'Маршрут API не найден')));

module.exports = router;
