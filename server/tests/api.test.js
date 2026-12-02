// Интеграционные тесты REST API: Express + SQLite (in-memory) + подменённые внешние API
process.env.NODE_ENV = 'test';
process.env.DADATA_API_KEY = 'test-key';
const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const { seed, DEMO_PASSWORD } = require('../src/seed');
const rates = require('../src/services/ratesService');
const dadata = require('../src/services/dadataService');

// Подмена ЦБ РФ: возвращаем фиксированный XML в кодировке windows-1251
rates._setFetch(async () => new Response(Buffer.from(
  '<ValCurs Date="02.12.2026"><Valute><CharCode>USD</CharCode><Nominal>1</Nominal><Value>80,0000</Value></Valute>'
  + '<Valute><CharCode>EUR</CharCode><Nominal>1</Nominal><Value>90,0000</Value></Valute>'
  + '<Valute><CharCode>CNY</CharCode><Nominal>1</Nominal><Value>11,0000</Value></Valute></ValCurs>',
)));
// Подмена DaData
dadata._setFetch(async (url, opts) => {
  const body = JSON.parse(opts.body);
  if (url.endsWith('findById/party')) {
    const found = body.query === '7707083893';
    return Response.json({ suggestions: found ? [{ value: 'ПАО СБЕРБАНК', data: { inn: '7707083893', kpp: '773601001', ogrn: '1027700132195', address: { unrestricted_value: '117312, г Москва, ул Вавилова, д 19' }, state: { status: 'ACTIVE' } } }] : [] });
  }
  return Response.json({ suggestions: [{ value: 'г Москва, ул Тверская', unrestricted_value: '125009, г Москва, ул Тверская', data: { postal_code: '125009' } }] });
});

const app = createApp();
const tokens = {};
const auth = (role) => ({ Authorization: `Bearer ${tokens[role]}` });

before(async () => {
  seed();
  for (const [role, email] of [['admin', 'admin@optik.local'], ['manager', 'manager@optik.local'], ['master', 'master1@optik.local']]) {
    const res = await request(app).post('/api/auth/login').send({ email, password: DEMO_PASSWORD });
    assert.equal(res.status, 200);
    tokens[role] = res.body.token;
  }
});

describe('Авторизация', () => {
  test('неверный пароль → 401', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@optik.local', password: 'wrong' });
    assert.equal(res.status, 401);
  });
  test('без токена → 401', async () => assert.equal((await request(app).get('/api/orders')).status, 401));
  test('поддельный токен → 401', async () => {
    assert.equal((await request(app).get('/api/orders').set('Authorization', 'Bearer abc.def.ghi')).status, 401);
  });
  test('GET /auth/me возвращает роль', async () => {
    const res = await request(app).get('/api/auth/me').set(auth('manager'));
    assert.equal(res.body.role, 'manager');
    assert.equal(res.body.password_hash, undefined); // хеш пароля не утекает
  });
});

describe('Разграничение прав', () => {
  test('мастер не видит список клиентов', async () => assert.equal((await request(app).get('/api/clients').set(auth('master'))).status, 403));
  test('приёмщик не управляет сотрудниками', async () => assert.equal((await request(app).get('/api/users').set(auth('manager'))).status, 403));
  test('мастер видит только свои заказы', async () => {
    const res = await request(app).get('/api/orders?limit=100').set(auth('master'));
    const me = (await request(app).get('/api/auth/me').set(auth('master'))).body;
    assert.ok(res.body.items.length > 0);
    assert.ok(res.body.items.every((o) => o.master_id === me.id));
  });
});

describe('CRUD клиентов', () => {
  let id;
  test('создание с нормализацией телефона', async () => {
    const res = await request(app).post('/api/clients').set(auth('manager')).send({ name: 'Тестов Тест', phone: '8 (999) 111-22-33' });
    assert.equal(res.status, 201);
    assert.equal(res.body.phone, '+79991112233');
    id = res.body.id;
  });
  test('ошибка валидации: некорректный ИНН', async () => {
    const res = await request(app).post('/api/clients').set(auth('manager')).send({ type: 'company', name: 'ООО Тест', phone: '+79990000000', inn: '1234567890' });
    assert.equal(res.status, 400);
    assert.equal(res.body.details[0].field, 'inn');
  });
  test('поиск по кириллице без учёта регистра', async () => {
    const res = await request(app).get('/api/clients').query({ search: 'тестов' }).set(auth('manager'));
    assert.equal(res.body.total, 1);
  });
  test('SQL-инъекция в поиске безопасна', async () => {
    const res = await request(app).get('/api/clients').query({ search: "' OR 1=1 --" }).set(auth('manager'));
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 0);
  });
  test('пагинация', async () => {
    const res = await request(app).get('/api/clients?page=2&limit=5').set(auth('admin'));
    assert.equal(res.body.items.length, 5);
    assert.equal(res.body.page, 2);
    assert.ok(res.body.pages >= 5);
  });
  test('обновление', async () => {
    const res = await request(app).put(`/api/clients/${id}`).set(auth('manager')).send({ name: 'Тестов Тест Тестович', phone: '+79991112233' });
    assert.equal(res.body.name, 'Тестов Тест Тестович');
  });
  test('удаление клиента с заказами запрещено', async () => {
    assert.equal((await request(app).delete('/api/clients/1').set(auth('admin'))).status, 409);
  });
  test('удаление (только админ)', async () => {
    assert.equal((await request(app).delete(`/api/clients/${id}`).set(auth('manager'))).status, 403);
    assert.equal((await request(app).delete(`/api/clients/${id}`).set(auth('admin'))).status, 204);
    assert.equal((await request(app).get(`/api/clients/${id}`).set(auth('admin'))).status, 404);
  });
});

describe('Заказы и жизненный цикл', () => {
  let order;
  test('создание заказа: цена линз пересчитана по курсу ЦБ', async () => {
    const lens = (await request(app).get('/api/services').query({ search: 'Линза 1.56' }).set(auth('manager'))).body[0];
    assert.equal(lens.price_rub, 1120); // 4 USD × 80 × 3.5
    const res = await request(app).post('/api/orders').set(auth('manager')).send({
      type: 'manufacture', clientId: 1, masterId: 3, description: 'Очки для чтения',
      items: [{ serviceId: lens.id, quantity: 2 }, { name: 'Срочность', quantity: 1, unitPrice: 500 }],
      prescription: { od_sph: 1.5, os_sph: 1.75, pd: 63 }, prepayment: 1000,
    });
    assert.equal(res.status, 201);
    order = res.body;
    assert.match(order.number, /^ОМ-\d{6}$/);
    assert.equal(order.totals.total, 2740);
    assert.equal(order.totals.due, 1740);
    assert.equal(order.prescription.pd, 63);
    assert.equal(order.status, 'new');
    assert.ok(order.due_date >= new Date().toISOString().slice(0, 10));
  });
  test('мастер переводит заказ в работу и в «Готов»', async () => {
    let res = await request(app).patch(`/api/orders/${order.id}/status`).set(auth('master')).send({ status: 'in_work' });
    assert.equal(res.status, 200);
    res = await request(app).patch(`/api/orders/${order.id}/status`).set(auth('master')).send({ status: 'ready', comment: 'Готово' });
    assert.equal(res.body.status, 'ready');
  });
  test('мастер не может выдать заказ', async () => {
    const res = await request(app).patch(`/api/orders/${order.id}/status`).set(auth('master')).send({ status: 'issued' });
    assert.equal(res.status, 409);
  });
  test('приёмщик выдаёт заказ; история пишется', async () => {
    const res = await request(app).patch(`/api/orders/${order.id}/status`).set(auth('manager')).send({ status: 'issued' });
    assert.equal(res.body.status, 'issued');
    assert.ok(res.body.completed_at);
    assert.deepEqual(res.body.history.map((h) => h.status), ['new', 'in_work', 'ready', 'issued']);
  });
  test('гость проверяет статус по номеру и телефону', async () => {
    const client = (await request(app).get('/api/clients/1').set(auth('admin'))).body;
    const ok = await request(app).post('/api/public/track').send({ number: order.number, phone: client.phone });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.status_name, 'Выдан');
    assert.equal(ok.body.client_name, undefined); // персональные данные не раскрываются
    const bad = await request(app).post('/api/public/track').send({ number: order.number, phone: '+70000000000' });
    assert.equal(bad.status, 404);
  });
  test('фильтр по статусу и просрочке', async () => {
    const res = await request(app).get('/api/orders?status=issued&limit=100').set(auth('admin'));
    assert.ok(res.body.items.every((o) => o.status === 'issued'));
    const overdue = await request(app).get('/api/orders?overdue=true&limit=100').set(auth('admin'));
    assert.ok(overdue.body.items.every((o) => o.is_overdue === 1));
  });
  test('удаление заказа (админ)', async () => {
    assert.equal((await request(app).delete(`/api/orders/${order.id}`).set(auth('admin'))).status, 204);
  });
});

describe('Админ-панель: сотрудники', () => {
  test('создание мастера и вход под ним', async () => {
    const res = await request(app).post('/api/users').set(auth('admin')).send({ email: 'new@optik.local', password: 'Secret123', fullName: 'Новый Мастер', role: 'master' });
    assert.equal(res.status, 201);
    const login = await request(app).post('/api/auth/login').send({ email: 'NEW@optik.local', password: 'Secret123' });
    assert.equal(login.status, 200);
  });
  test('слабый пароль отклоняется', async () => {
    const res = await request(app).post('/api/users').set(auth('admin')).send({ email: 'x@optik.local', password: '123', fullName: 'Икс', role: 'master' });
    assert.equal(res.status, 400);
  });
  test('дубликат email → 409', async () => {
    const res = await request(app).post('/api/users').set(auth('admin')).send({ email: 'new@optik.local', password: 'Secret123', fullName: 'Дубль', role: 'master' });
    assert.equal(res.status, 409);
  });
  test('нельзя заблокировать последнего админа', async () => {
    const res = await request(app).put('/api/users/1').set(auth('admin')).send({ role: 'manager' });
    assert.equal(res.status, 400);
  });
  test('заблокированный пользователь не может войти', async () => {
    const u = (await request(app).get('/api/users?search=Новый').set(auth('admin'))).body[0];
    await request(app).put(`/api/users/${u.id}`).set(auth('admin')).send({ isActive: false });
    const login = await request(app).post('/api/auth/login').send({ email: 'new@optik.local', password: 'Secret123' });
    assert.equal(login.status, 403);
  });
});

describe('Сторонние API', () => {
  test('курсы ЦБ', async () => {
    const res = await request(app).get('/api/rates').set(auth('master'));
    assert.equal(res.body.rates.USD, 80);
    assert.equal(res.body.date, '2026-12-02');
  });
  test('DaData: поиск организации по ИНН', async () => {
    const res = await request(app).get('/api/dadata/party/7707083893').set(auth('manager'));
    assert.equal(res.status, 200);
    assert.equal(res.body.kpp, '773601001');
  });
  test('DaData: организация не найдена → 404', async () => {
    assert.equal((await request(app).get('/api/dadata/party/7712345671').set(auth('manager'))).status, 404);
  });
  test('DaData: подсказки адреса', async () => {
    const res = await request(app).get('/api/dadata/suggest/address').query({ q: 'Москва Тверская' }).set(auth('manager'));
    assert.equal(res.body[0].postalCode, '125009');
  });
  test('DaData недоступна мастеру', async () => {
    assert.equal((await request(app).get('/api/dadata/party/7707083893').set(auth('master'))).status, 403);
  });
});

describe('Безопасность', () => {
  test('заголовки helmet', async () => {
    const res = await request(app).get('/api/health');
    assert.ok(res.headers['content-security-policy']);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });
  test('некорректный JSON → 400', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    assert.equal(res.status, 400);
  });
});

describe('Регистрация сотрудника', () => {
  const body = { email: 'Novikova@Optik.local', password: 'Novikova2026', fullName: 'Новикова Ирина Сергеевна', phone: '8 926 000 11 22' };
  test('заявка создаёт неактивную учётную запись мастера', async () => {
    const res = await request(app).post('/api/auth/register').send(body);
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'master');
    assert.equal(res.body.user.is_active, 0);
    assert.equal(res.body.user.email, 'novikova@optik.local');
    assert.equal(res.body.user.phone, '+79260001122');
    assert.equal(res.body.user.password_hash, undefined);
  });
  test('до подтверждения войти нельзя (403)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: body.email, password: body.password });
    assert.equal(res.status, 403);
    assert.match(res.body.error, /подтверждения администратором/);
  });
  test('повторная регистрация с тем же email → 409', async () => {
    assert.equal((await request(app).post('/api/auth/register').send(body)).status, 409);
  });
  test('слабый пароль и пустое ФИО → 400 с полями', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'x@optik.local', password: '123', fullName: '' });
    assert.equal(res.status, 400);
    const fields = res.body.details.map((d) => d.field);
    assert.ok(fields.includes('password') && fields.includes('fullName'));
  });
  test('нельзя назначить себе роль администратора при регистрации', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'hacker@optik.local', password: 'Hacker2026', fullName: 'Хакер', role: 'admin' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'master');
  });
  test('после подтверждения админом вход работает', async () => {
    const u = (await request(app).get('/api/users?search=Новикова').set(auth('admin'))).body[0];
    await request(app).put(`/api/users/${u.id}`).set(auth('admin')).send({ isActive: true });
    const res = await request(app).post('/api/auth/login').send({ email: body.email, password: body.password });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, 'master');
  });
});
