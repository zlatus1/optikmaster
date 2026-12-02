// Форматирование значений для интерфейса
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });

export const fmtMoney = (v) => (v === null || v === undefined ? '—' : money.format(v));

export const fmtCurrency = (v, code) =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: code, maximumFractionDigits: 2 }).format(v);

// Даты из БД хранятся в UTC ('YYYY-MM-DD HH:MM:SS')
const parse = (s) => (s && s.length > 10 ? new Date(s.replace(' ', 'T') + 'Z') : new Date(s + 'T00:00:00'));

export const fmtDate = (s) => (s ? parse(s).toLocaleDateString('ru-RU') : '—');
export const fmtDateTime = (s) =>
  s ? parse(s).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const fmtPhone = (p) => {
  const m = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(p || '');
  return m ? `+7 (${m[1]}) ${m[2]}-${m[3]}-${m[4]}` : p || '—';
};

export const ORDER_TYPES = { repair: 'Ремонт', manufacture: 'Изготовление' };

export const fmtDiopter = (v) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + Number(v).toFixed(2));

export function daysLeft(due) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(due + 'T00:00:00') - today) / 86400000);
}
