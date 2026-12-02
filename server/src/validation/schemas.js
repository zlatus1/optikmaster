// Схемы валидации входных данных (zod). Используются middleware validate().
const { z } = require('zod');
const { normalizePhone, isValidInn } = require('../services/domain');

const emptyToNull = (v) => (typeof v === 'string' && v.trim() === '' ? null : v);
const optText = (max) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable().optional());
const phone = z.string().transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) ctx.addIssue({ code: 'custom', message: 'Телефон должен быть в формате +7XXXXXXXXXX' });
  return p;
});
const optPhone = z.preprocess(emptyToNull, phone.nullable().optional());
const password = z.string().min(8, 'Пароль не короче 8 символов').max(72)
  .regex(/[A-Za-zА-Яа-я]/, 'Пароль должен содержать буквы').regex(/\d/, 'Пароль должен содержать цифры');
const id = z.coerce.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата в формате ГГГГ-ММ-ДД');
const ROLES = ['admin', 'manager', 'master'];

const login = z.object({
  email: z.string().trim().email('Некорректный email'),
  password: z.string().min(1, 'Введите пароль'),
});

const changePassword = z.object({ currentPassword: z.string().min(1), newPassword: password });

// Самостоятельная регистрация сотрудника: учётная запись создаётся неактивной и ждёт подтверждения администратора
const register = z.object({
  email: z.string().trim().toLowerCase().email('Некорректный email'),
  password,
  fullName: z.string().trim().min(2, 'Укажите ФИО').max(120),
  phone: optPhone,
});

const userCreate = z.object({
  email: z.string().trim().toLowerCase().email('Некорректный email'),
  password,
  fullName: z.string().trim().min(2).max(120),
  phone: optPhone,
  role: z.enum(ROLES),
});

const userUpdate = z.object({
  email: z.string().trim().toLowerCase().email().optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: optPhone,
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
  password: password.optional(),
});

const client = z.object({
  type: z.enum(['person', 'company']).default('person'),
  name: z.string().trim().min(2, 'Укажите имя или название').max(300),
  phone,
  email: z.preprocess(emptyToNull, z.string().trim().email('Некорректный email').nullable().optional()),
  inn: z.preprocess(emptyToNull, z.string().trim().refine(isValidInn, 'Некорректный ИНН (ошибка контрольной суммы)').nullable().optional()),
  kpp: z.preprocess(emptyToNull, z.string().regex(/^\d{9}$/, 'КПП — 9 цифр').nullable().optional()),
  ogrn: z.preprocess(emptyToNull, z.string().regex(/^\d{13}$|^\d{15}$/, 'ОГРН — 13 или 15 цифр').nullable().optional()),
  address: optText(500),
  comment: optText(1000),
}).refine((c) => c.type === 'person' || c.inn, { message: 'Для организации обязателен ИНН', path: ['inn'] });

const category = z.object({ name: z.string().trim().min(2).max(100) });

const service = z.object({
  categoryId: id,
  name: z.string().trim().min(2).max(200),
  description: optText(1000),
  basePrice: z.coerce.number().min(0).max(10_000_000),
  currency: z.enum(['RUB', 'USD', 'EUR', 'CNY']).default('RUB'),
  markupPercent: z.coerce.number().min(0).max(1000).default(0),
  durationDays: z.coerce.number().int().min(0).max(365).default(1),
  isActive: z.boolean().default(true),
});

const prescription = z.object({
  od_sph: z.number().min(-30).max(30).nullable().optional(),
  od_cyl: z.number().min(-10).max(10).nullable().optional(),
  od_axis: z.number().int().min(0).max(180).nullable().optional(),
  os_sph: z.number().min(-30).max(30).nullable().optional(),
  os_cyl: z.number().min(-10).max(10).nullable().optional(),
  os_axis: z.number().int().min(0).max(180).nullable().optional(),
  pd: z.number().min(40).max(80).nullable().optional(),
  note: optText(500),
});

const orderItem = z.object({
  serviceId: id.nullable().optional(),
  name: z.string().trim().min(1).max(200).optional(),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  unitPrice: z.coerce.number().min(0).optional(), // если не указана — берётся из прайса по курсу ЦБ
});

const order = z.object({
  type: z.enum(['repair', 'manufacture']),
  clientId: id,
  masterId: id.nullable().optional(),
  description: z.string().trim().min(3, 'Опишите заказ').max(2000),
  dueDate: date.optional(),
  prepayment: z.coerce.number().min(0).default(0),
  items: z.array(orderItem).max(50).default([]),
  prescription: prescription.nullable().optional(),
});

const statusChange = z.object({
  status: z.enum(['new', 'diagnostics', 'waiting', 'in_work', 'ready', 'issued', 'cancelled']),
  comment: optText(500),
});

const ordersQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  status: z.string().max(20).optional(),
  type: z.enum(['repair', 'manufacture']).optional(),
  masterId: id.optional(),
  clientId: id.optional(),
  overdue: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  active: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  dateFrom: date.optional(),
  dateTo: date.optional(),
  sort: z.enum(['created_desc', 'created_asc', 'due_asc', 'due_desc']).default('created_desc'),
});

const clientsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  type: z.enum(['person', 'company']).optional(),
});

const track = z.object({ number: z.string().trim().min(3).max(20), phone });

module.exports = {
  register, login, changePassword, userCreate, userUpdate, client, category, service, order,
  statusChange, ordersQuery, clientsQuery, track, ROLES,
};
