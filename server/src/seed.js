// Наполнение БД тестовыми данными: npm run seed  (флаг --reset очищает БД)
// Учётные записи для входа (пароль у всех демо-пользователей указан ниже):
//   admin@optik.local    — администратор
//   manager@optik.local  — приёмщик
//   master1@optik.local  — мастер (также master2, master3)
const fs = require('node:fs');
const config = require('./config');

if (process.argv.includes('--reset') && config.dbPath !== ':memory:') {
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(config.dbPath + suffix, { force: true });
}

const bcrypt = require('bcryptjs');
const { getDb, tx } = require('./db');
const { suggestDueDate } = require('./services/domain');

const DEMO_PASSWORD = 'Optik2026';

function seed(db = getDb()) {
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) {
    console.log('БД уже содержит данные. Для пересоздания: npm run seed -- --reset');
    return;
  }
  // Детерминированный генератор случайных чисел — одинаковые данные при каждом запуске
  let s = 42;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);

  tx(() => {
    // --- Сотрудники ---
    const insUser = db.prepare('INSERT INTO users (email, password_hash, full_name, phone, role_id) VALUES (?, ?, ?, ?, ?)');
    insUser.run('admin@optik.local', hash, 'Алябьева Злата Ильинична', '+79000000001', 1);
    insUser.run('manager@optik.local', hash, 'Смирнова Анна Сергеевна', '+79000000002', 2);
    const masters = [
      Number(insUser.run('master1@optik.local', hash, 'Кузнецов Игорь Павлович', '+79000000003', 3).lastInsertRowid),
      Number(insUser.run('master2@optik.local', hash, 'Орлова Мария Андреевна', '+79000000004', 3).lastInsertRowid),
      Number(insUser.run('master3@optik.local', hash, 'Петров Дмитрий Олегович', '+79000000005', 3).lastInsertRowid),
    ];

    // --- Категории и прайс-лист ---
    const insCat = db.prepare('INSERT INTO service_categories (name) VALUES (?)');
    const cat = {};
    for (const name of ['Ремонт оправ', 'Изготовление очков', 'Очковые линзы', 'Оправы', 'Аксессуары']) {
      cat[name] = Number(insCat.run(name).lastInsertRowid);
    }
    const insSvc = db.prepare(`INSERT INTO services (category_id, name, description, base_price, currency, markup_percent, duration_days)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const services = [
      [cat['Ремонт оправ'], 'Пайка металлической оправы', 'Лазерная пайка перемычки или дужки', 1500, 'RUB', 0, 2],
      [cat['Ремонт оправ'], 'Замена винта и регулировка', 'Замена винтов шарнира, подтяжка и посадка', 300, 'RUB', 0, 0],
      [cat['Ремонт оправ'], 'Замена носоупоров', 'Силиконовые носоупоры, пара', 400, 'RUB', 0, 0],
      [cat['Ремонт оправ'], 'Замена дужки', 'Подбор и установка дужки', 1200, 'RUB', 0, 3],
      [cat['Ремонт оправ'], 'Ремонт пластиковой оправы', 'Склейка/армирование пластика', 1800, 'RUB', 0, 3],
      [cat['Изготовление очков'], 'Вставка линз в оправу клиента', 'Обработка и вставка пары линз', 800, 'RUB', 0, 1],
      [cat['Изготовление очков'], 'Изготовление очков по рецепту', 'Обработка, вставка линз, финальная посадка', 1500, 'RUB', 0, 3],
      [cat['Изготовление очков'], 'Сверление под безободковую оправу', 'Сверловка линз и сборка', 1200, 'RUB', 0, 4],
      [cat['Очковые линзы'], 'Линза 1.56 AR (Китай)', 'Однофокальная, антибликовое покрытие, за шт.', 4, 'USD', 250, 5],
      [cat['Очковые линзы'], 'Линза 1.60 Blue Cut (Китай)', 'Защита от синего света, за шт.', 45, 'CNY', 300, 5],
      [cat['Очковые линзы'], 'Линза 1.67 фотохромная', 'Хамелеон, за шт.', 120, 'CNY', 250, 7],
      [cat['Очковые линзы'], 'Линза 1.74 сверхтонкая', 'Для высоких диоптрий, за шт.', 30, 'EUR', 120, 10],
      [cat['Оправы'], 'Оправа металлическая (эконом)', 'Китай, в ассортименте', 9, 'USD', 200, 0],
      [cat['Оправы'], 'Оправа ацетатная', 'Китай, в ассортименте', 95, 'CNY', 250, 0],
      [cat['Оправы'], 'Оправа титановая', 'Лёгкая гипоаллергенная', 35, 'USD', 150, 0],
      [cat['Аксессуары'], 'Футляр жёсткий', null, 350, 'RUB', 0, 0],
      [cat['Аксессуары'], 'Салфетка из микрофибры', null, 150, 'RUB', 0, 0],
      [cat['Аксессуары'], 'Ультразвуковая чистка очков', null, 200, 'RUB', 0, 0],
    ].map((row) => ({ id: Number(insSvc.run(...row).lastInsertRowid), name: row[1], price: row[3], currency: row[4], markup: row[5], days: row[6], cat: row[0] }));

    // --- Клиенты ---
    const insClient = db.prepare(`INSERT INTO clients (type, name, phone, email, inn, kpp, ogrn, address, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`);
    const people = ['Иванов Сергей Петрович', 'Соколова Елена Викторовна', 'Морозов Алексей Иванович', 'Волкова Ольга Николаевна',
      'Лебедев Николай Андреевич', 'Козлова Татьяна Юрьевна', 'Новиков Артём Сергеевич', 'Фёдорова Наталья Олеговна',
      'Михайлов Павел Дмитриевич', 'Егорова Ксения Александровна', 'Павлов Виктор Михайлович', 'Семёнова Дарья Игоревна',
      'Голубев Максим Евгеньевич', 'Виноградова Анастасия Павловна', 'Богданов Кирилл Романович', 'Воробьёва Софья Денисовна',
      'Захаров Илья Константинович', 'Белова Юлия Вадимовна', 'Тарасов Роман Валерьевич', 'Комарова Вера Степановна'];
    const clientIds = people.map((name, i) => Number(insClient.run('person', name, `+7916${String(1000000 + i * 37321).slice(0, 7)}`,
      i % 3 === 0 ? `client${i + 1}@mail.test` : null, null, null, null, null, i % 5 === 0 ? 'Постоянный клиент' : null,
      `-${200 - i * 9} days`).lastInsertRowid));
    // Организации (корпоративные заказы защитных и рабочих очков). ИНН вымышленные, с корректной контрольной суммой.
    const companies = [
      ['ООО «Северный Луч»', '7712345671', '771201001', '1027700000017', 'г. Москва, ул. Тверская, д. 10'],
      ['ООО «ТехноСвет»', '5001234561', '500101001', '1035000000014', 'Московская обл., г. Балашиха, ш. Энтузиастов, д. 5'],
      ['АО «Завод Прогресс»', '6612345676', '661201001', '1026600000019', 'г. Екатеринбург, пр-т Ленина, д. 50'],
    ];
    for (const [i, c] of companies.entries()) {
      clientIds.push(Number(insClient.run('company', c[0], `+7495${String(2000000 + i * 1111111).slice(0, 7)}`, `office${i + 1}@company.test`,
        c[1], c[2], c[3], c[4], 'Корпоративный договор', `-${150 - i * 20} days`).lastInsertRowid));
    }

    // --- Курсы на дату наполнения (используются только если ЦБ недоступен) ---
    const fallbackRates = { USD: 78.5, EUR: 91.2, CNY: 10.9 };
    const cached = db.prepare("SELECT code, rate FROM currency_rates WHERE rate_date = (SELECT MAX(rate_date) FROM currency_rates)").all();
    const rates = { ...fallbackRates, ...Object.fromEntries(cached.map((r) => [r.code, r.rate])) };
    const rub = (svc) => Math.round(svc.price * (svc.currency === 'RUB' ? 1 : rates[svc.currency]) * (1 + svc.markup / 100));

    // --- Заказы ---
    const insOrder = db.prepare(`INSERT INTO orders (number, type, client_id, master_id, manager_id, status_id, description, due_date,
      prepayment, created_at, updated_at, completed_at) VALUES (?, ?, ?, ?, 2, ?, ?, ?, ?, ?, ?, ?)`);
    const insItem = db.prepare('INSERT INTO order_items (order_id, service_id, name, quantity, unit_price) VALUES (?, ?, ?, ?, ?)');
    const insHist = db.prepare('INSERT INTO order_status_history (order_id, status_id, user_id, comment, created_at) VALUES (?, ?, ?, ?, ?)');
    const insRx = db.prepare('INSERT INTO prescriptions (order_id, od_sph, od_cyl, od_axis, os_sph, os_cyl, os_axis, pd) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    const repairs = ['Сломалась дужка у шарнира', 'Расшатались винты, оправа перекошена', 'Отломилась перемычка металлической оправы',
      'Треснула пластиковая оправа', 'Потерян носоупор, требуется замена', 'Выпала линза, ослаб винт ободка'];
    const makes = ['Изготовление очков для чтения', 'Очки для компьютера с защитой Blue Cut', 'Очки для дали по рецепту окулиста',
      'Фотохромные очки по рецепту', 'Замена линз в оправе клиента'];
    const byCat = (name) => services.filter((x) => x.cat === cat[name]);
    const fmt = (d) => d.toISOString().replace('T', ' ').slice(0, 19);
    const flows = [[1, 6], [1, 4, 5, 6], [1, 2, 4, 5, 6], [1, 3, 4, 5, 6], [1, 7], [1, 4], [1, 2], [1, 3], [1, 4, 5], [1]];

    for (let n = 1; n <= 48; n++) {
      const type = rnd() < 0.55 ? 'repair' : 'manufacture';
      // Завершённые заказы распределены по последним 6 месяцам, активные — по последним 12 дням
      const daysAgo = n < 34 ? 180 - n * 5 + Math.floor(rnd() * 3) : Math.floor((48 - n) * 0.8);
      const created = new Date(Date.now() - daysAgo * 86400000);
      created.setHours(10 + Math.floor(rnd() * 8), Math.floor(rnd() * 60), 0, 0);
      if (created.getTime() > Date.now() - 7200000) created.setTime(Date.now() - 7200000);
      // Старые заказы завершены, свежие — в работе
      const flow = n < 34 ? pick([flows[0], flows[1], flows[2], flows[3], flows[1], flows[4]]) : pick(flows.slice(5));
      const lines = type === 'repair'
        ? [pick(byCat('Ремонт оправ')), ...(rnd() < 0.4 ? [pick(byCat('Аксессуары'))] : [])]
        : [pick(byCat('Изготовление очков')), { ...pick(byCat('Очковые линзы')), qty: 2 }, ...(rnd() < 0.5 ? [pick(byCat('Оправы'))] : [])];
      const due = suggestDueDate(lines.map((l) => l.days), created);
      const status = flow[flow.length - 1];
      const final = status === 6 || status === 7;
      let t = created.getTime();
      const now = Date.now() - 3600000;
      const times = flow.map((_, i) => (i === 0 ? t : (t = Math.min(now, t + (0.3 + rnd() * 2) * 86400000))));
      const total = lines.reduce((sum, l) => sum + rub(l) * (l.qty || 1), 0);
      const prepay = type === 'manufacture' ? Math.round(total * 0.5 / 100) * 100 : 0;
      const orderId = Number(insOrder.run(`ОМ-${String(n).padStart(6, '0')}`, type, pick(clientIds), pick(masters), status,
        type === 'repair' ? pick(repairs) : pick(makes), due, prepay, fmt(created), fmt(new Date(times.at(-1))),
        final ? fmt(new Date(times.at(-1))) : null).lastInsertRowid);
      for (const l of lines) insItem.run(orderId, l.id, l.name, l.qty || 1, rub(l));
      if (type === 'manufacture') {
        const sph = () => Math.round((rnd() * 8 - 5) * 4) / 4;
        insRx.run(orderId, sph(), -0.5, 90, sph(), -0.75, 85, 60 + Math.floor(rnd() * 8));
      }
      flow.forEach((st, i) => insHist.run(orderId, st, i === 0 || st >= 6 ? 2 : masters[0], i === 0 ? 'Заказ принят' : null, fmt(new Date(times[i]))));
    }
  });
  console.log(`Тестовые данные добавлены. Вход: admin@optik.local / ${DEMO_PASSWORD}`);
}

if (require.main === module) seed();
module.exports = { seed, DEMO_PASSWORD };
