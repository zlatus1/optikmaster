// Чистая бизнес-логика без обращения к БД и сети (покрыта юнит-тестами)

// Допустимые переходы между статусами заказа
const TRANSITIONS = {
  new: ['diagnostics', 'waiting', 'in_work', 'cancelled'],
  diagnostics: ['waiting', 'in_work', 'cancelled'],
  waiting: ['in_work', 'cancelled'],
  in_work: ['waiting', 'ready', 'cancelled'],
  ready: ['issued', 'in_work'],
  issued: [],
  cancelled: [],
};

// Статусы, которые может выставлять мастер (выдачу и отмену делает приёмщик/админ)
const MASTER_STATUSES = ['diagnostics', 'waiting', 'in_work', 'ready'];

function canTransition(from, to, role) {
  if (!TRANSITIONS[from]?.includes(to)) return false;
  if (role === 'master') return MASTER_STATUSES.includes(to);
  return true;
}

function allowedTransitions(from, role) {
  return (TRANSITIONS[from] || []).filter((to) => canTransition(from, to, role));
}

// Цена в рублях: базовая цена × курс ЦБ × (1 + наценка), округление до целого рубля
function priceInRub(basePrice, currency, markupPercent, rates) {
  const rate = currency === 'RUB' ? 1 : rates[currency];
  if (!rate) return null;
  return Math.round(basePrice * rate * (1 + (markupPercent || 0) / 100));
}

// Итог по заказу
function orderTotals(items, prepayment = 0) {
  const total = Math.round(items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0) * 100) / 100;
  return { total, prepayment, due: Math.max(0, Math.round((total - prepayment) * 100) / 100) };
}

// Нормализация телефона к виду +7XXXXXXXXXX
function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 11 && (digits[0] === '7' || digits[0] === '8')) return `+7${digits.slice(1)}`;
  if (digits.length === 10) return `+7${digits}`;
  return null;
}

// Проверка контрольной суммы ИНН (10 цифр — юрлицо, 12 — ИП/физлицо)
function isValidInn(inn) {
  if (!/^\d{10}$|^\d{12}$/.test(inn)) return false;
  const d = inn.split('').map(Number);
  const check = (coeffs) => (coeffs.reduce((s, c, i) => s + c * d[i], 0) % 11) % 10;
  if (inn.length === 10) return check([2, 4, 10, 3, 5, 9, 4, 6, 8]) === d[9];
  return check([7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === d[10]
    && check([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === d[11];
}

// Плановая дата готовности: сегодня + максимальный срок среди услуг заказа
function suggestDueDate(durations, from = new Date()) {
  const days = Math.max(1, ...durations.filter((x) => Number.isFinite(x)));
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

module.exports = {
  TRANSITIONS, MASTER_STATUSES, canTransition, allowedTransitions, priceInRub,
  orderTotals, normalizePhone, isValidInn, suggestDueDate,
};
