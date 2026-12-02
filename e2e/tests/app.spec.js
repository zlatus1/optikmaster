// E2E-сценарии пользователей в реальном браузере. Попутно сохраняют скриншоты для отчёта (папка screenshots в корне проекта).
const path = require('node:path');
const fs = require('node:fs');
const { test, expect } = require('@playwright/test');

const SHOTS = path.join(__dirname, '..', '..', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const shot = (page, name, opts = {}) => page.screenshot({ path: path.join(SHOTS, `${name}.png`), ...opts });
const PASSWORD = 'Optik2026';

async function login(page, email, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL('/');
}
// Выбор позиции из выпадающего прайса по части названия
async function addFromPrice(select, text) {
  const value = await select.locator('option', { hasText: text }).first().getAttribute('value');
  await select.selectOption(value);
}
async function logout(page) {
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page).toHaveURL(/\/login/);
}

test.describe.configure({ mode: 'serial' });

let createdOrder; // { number, phone }

test('Гость: вход с неверным паролем отклоняется, закрытые страницы недоступны', async ({ page }) => {
  await page.goto('/orders');
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await shot(page, '01-login');
  await page.getByLabel('Email').fill('admin@optik.local');
  await page.getByLabel('Пароль').fill('wrong-password');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('alert')).toHaveText('Неверный email или пароль');
});

test('Администратор: сводка с показателями и курсами ЦБ', async ({ page }) => {
  await login(page, 'admin@optik.local');
  await expect(page.getByRole('heading', { name: /Добрый день/ })).toBeVisible();
  await expect(page.getByText('Выручка по выданным заказам')).toBeVisible();
  await expect(page.locator('.rates')).toContainText('USD');
  await shot(page, '02-dashboard-admin');
});

test('Приёмщик: валидация формы клиента и создание частного клиента', async ({ page }) => {
  await login(page, 'manager@optik.local');
  await page.getByRole('link', { name: 'Клиенты' }).click();
  await page.getByRole('button', { name: 'Добавить клиента' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('ФИО').fill('А');
  await dialog.getByLabel('Телефон').fill('123');
  await dialog.getByRole('button', { name: 'Добавить клиента' }).click();
  await expect(dialog.getByText('Телефон должен быть в формате +7XXXXXXXXXX')).toBeVisible();
  await shot(page, '05-client-validation');
  await dialog.getByLabel('ФИО').fill('Алексеева Марина Петровна');
  await dialog.getByLabel('Телефон').fill('8 (926) 555-44-33');
  await dialog.getByLabel('Адрес').fill('Москва Тверская');
  await dialog.getByRole('option').first().click();
  await expect(dialog.getByLabel('Адрес')).toHaveValue(/125009, г Москва, ул Тверская/);
  await dialog.getByRole('button', { name: 'Добавить клиента' }).click();
  await expect(page.getByText('Клиент добавлен')).toBeVisible();
  await page.getByLabel('Поиск клиентов').fill('алексеева');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody')).toContainText('+7 (926) 555-44-33');
});

test('Приёмщик: организация заполняется из DaData по ИНН', async ({ page }) => {
  await login(page, 'manager@optik.local');
  await page.goto('/clients');
  await page.getByRole('button', { name: 'Добавить клиента' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Организация' }).click();
  await dialog.getByLabel('ИНН').fill('7701234560');
  await dialog.getByRole('button', { name: 'Заполнить по ИНН' }).click();
  await expect(dialog.getByText(/Реквизиты заполнены из ЕГРЮЛ/)).toBeVisible();
  await expect(dialog.getByLabel('КПП')).toHaveValue('770101001');
  await expect(dialog.getByLabel('ОГРН')).toHaveValue('1157746000012');
  await dialog.getByLabel('Телефон').fill('+74951234567');
  await shot(page, '06-client-dadata');
  await dialog.getByRole('button', { name: 'Добавить клиента' }).click();
  await expect(page.getByText('Клиент добавлен')).toBeVisible();
  await page.getByRole('button', { name: 'Организации' }).click();
  await expect(page.locator('tbody')).toContainText('ООО «ЛИНЗА ПЛЮС»');
  await shot(page, '04-clients');
});

test('Приёмщик: приём заказа на изготовление с рецептом и ценами по курсу ЦБ', async ({ page }) => {
  await login(page, 'manager@optik.local');
  await page.getByRole('link', { name: 'Новый заказ' }).click();
  await page.getByRole('button', { name: 'Изготовление' }).click();
  await page.getByPlaceholder('Имя, телефон или ИНН').fill('Алексеева');
  await page.getByRole('option', { name: /Алексеева Марина/ }).click();
  await page.getByPlaceholder(/сломана дужка/).fill('Очки для работы за компьютером, защита от синего света');
  await page.getByRole('combobox', { name: 'Мастер' }).selectOption({ label: 'Кузнецов Игорь Павлович' });
  const priceSelect = page.getByRole('combobox', { name: 'Позиция из прайса' });
  await addFromPrice(priceSelect, 'Изготовление очков по рецепту');
  await addFromPrice(priceSelect, 'Линза 1.60 Blue Cut');
  await addFromPrice(priceSelect, 'Линза 1.60 Blue Cut');
  await expect(page.getByText(/по курсу ЦБ \+ 300%/)).toBeVisible();
  await page.getByLabel('od sph').fill('-1.5');
  await page.getByLabel('od cyl').fill('-0.5');
  await page.getByLabel('od axis').fill('90');
  await page.getByLabel('os sph').fill('-1.75');
  await page.getByLabel('Межзрачковое расстояние, мм').fill('63');
  await page.getByLabel('Предоплата, ₽').fill('2000');
  await page.setViewportSize({ width: 1440, height: 1100 });
  await shot(page, '07-order-form');
  await page.getByRole('button', { name: 'Принять заказ' }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  const number = (await page.locator('h1').textContent()).trim();
  expect(number).toMatch(/^ОМ-\d{6}$/);
  await expect(page.getByText('Принят', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.rx')).toContainText('-1.50');
  await expect(page.locator('.dl')).toContainText('Кузнецов Игорь Павлович');
  createdOrder = { number, phone: '+79265554433', url: page.url() };
  await page.waitForTimeout(400);
  await shot(page, '08-order-detail');
});

test('Приёмщик: поиск и фильтрация заказов, пагинация', async ({ page }) => {
  await login(page, 'manager@optik.local');
  await page.goto('/orders');
  await expect(page.locator('.pagination')).toContainText('Всего: 49');
  await page.getByLabel('Статус').selectOption({ label: 'Выдан' });
  await expect(page.locator('tbody tr').first()).toContainText('Выдан');
  await expect(page).toHaveURL(/status=issued/);
  await page.getByRole('button', { name: 'Сбросить' }).click();
  await page.getByLabel('Поиск').fill(createdOrder.number);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Сбросить' }).click();
  await page.locator('.pagination').getByRole('button', { name: '2', exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await page.getByRole('button', { name: 'Сбросить' }).click();
  await page.getByText('Только активные').click();
  await shot(page, '03-orders-list');
});

test('Мастер: видит только свои заказы и ведёт заказ до готовности, но не выдаёт', async ({ page }) => {
  await login(page, 'master1@optik.local');
  await expect(page.getByRole('link', { name: 'Клиенты' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Сотрудники' })).toHaveCount(0);
  await page.goto('/users');
  await expect(page).toHaveURL('/'); // защищённый маршрут недоступен
  await shot(page, '09-dashboard-master');
  await page.goto('/orders');
  await expect(page.locator('tbody tr').first()).toContainText('ОМ-');
  const masters = await page.locator('tbody tr td:nth-child(5)').allTextContents();
  expect(masters.length).toBeGreaterThan(0);
  expect(masters.every((m) => m.includes('Кузнецов'))).toBe(true);
  await page.goto(createdOrder.url);
  await expect(page.getByRole('button', { name: 'Отменить заказ' })).toHaveCount(0);
  await page.getByPlaceholder(/заказаны линзы/).fill('Линзы получены от поставщика');
  await page.getByRole('button', { name: 'Взять в работу' }).click();
  await expect(page.getByText('Статус изменён: В работе')).toBeVisible();
  await page.getByRole('button', { name: 'Готов к выдаче' }).click();
  await expect(page.getByText('Статус изменён: Готов к выдаче')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Выдать клиенту' })).toHaveCount(0);
  await expect(page.locator('.timeline')).toContainText('Линзы получены от поставщика');
  await shot(page, '10-order-status-master');
});

test('Гость: проверка статуса заказа по номеру и телефону', async ({ page }) => {
  await page.goto('/track');
  await page.getByLabel('Номер квитанции').fill(createdOrder.number);
  await page.getByLabel('Телефон').fill('8 926 555 44 33');
  await page.getByRole('button', { name: 'Показать статус' }).click();
  await expect(page.locator('.panel')).toContainText('Готов к выдаче');
  await shot(page, '11-track');
  await page.getByLabel('Телефон').fill('+79990000000');
  await page.getByRole('button', { name: 'Показать статус' }).click();
  await expect(page.getByRole('alert')).toContainText('Заказ не найден');
});

test('Приёмщик: выдача заказа завершает его', async ({ page }) => {
  await login(page, 'manager@optik.local');
  await page.goto(createdOrder.url);
  await page.getByRole('button', { name: 'Выдать клиенту' }).click();
  await expect(page.getByText('Заказ завершён, статус больше не меняется.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Изменить' })).toHaveCount(0);
});

test('Администратор: прайс в валюте, сотрудники, удаление клиента', async ({ page }) => {
  await login(page, 'admin@optik.local');
  // Прайс: позиция в юанях, предпросмотр цены по курсу ЦБ
  await page.getByRole('link', { name: 'Прайс-лист' }).click();
  await expect(page.getByText('Курсы ЦБ РФ')).toBeVisible();
  await shot(page, '12-prices');
  await page.getByRole('button', { name: 'Добавить позицию' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Название').fill('Линза 1.56 детская (Китай)');
  await dialog.getByLabel('Категория').selectOption({ label: 'Очковые линзы' });
  await dialog.getByLabel('Цена (закупочная для валюты)').fill('30');
  await dialog.getByLabel('Валюта').selectOption('CNY');
  await dialog.getByLabel('Наценка, %').fill('200');
  await expect(dialog.locator('.field', { hasText: 'Цена для клиента' })).not.toContainText('—');
  await shot(page, '13-price-form');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Позиция прайса сохранена')).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: 'Линза 1.56 детская (Китай)' })).toHaveCount(1);

  // Сотрудники: создание, блокировка, проверка входа
  await page.getByRole('link', { name: 'Сотрудники' }).click();
  await page.getByRole('button', { name: 'Добавить сотрудника' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('ФИО').fill('Волков Степан Ильич');
  await dialog.getByLabel('Email (логин)').fill('volkov@optik.local');
  await dialog.getByLabel('Пароль').fill('123');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(dialog.getByText('Пароль не короче 8 символов')).toBeVisible();
  await dialog.getByLabel('Пароль').fill('Volkov2026');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Сотрудник добавлен')).toBeVisible();
  const row = page.locator('tr', { hasText: 'Волков Степан Ильич' });
  await row.getByRole('button', { name: 'Заблокировать' }).click();
  await expect(row).toContainText('не активен');
  await shot(page, '14-users-admin');

  // Удаление клиента без заказов
  await page.goto('/clients');
  await page.getByLabel('Поиск клиентов').fill('ЛИНЗА ПЛЮС');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: /Удалить ООО/ }).click();
  await expect(page.getByText('Клиент удалён')).toBeVisible();
  await logout(page);

  const res = await page.request.post('/api/auth/login', { data: { email: 'volkov@optik.local', password: 'Volkov2026' } });
  expect(res.status()).toBe(403);
});

test('Регистрация: заявка сотрудника, подтверждение администратором, вход', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Нет учётной записи? Регистрация' }).click();
  await expect(page).toHaveURL('/register');
  await page.getByLabel('ФИО').fill('Новикова Ирина Сергеевна');
  await page.getByLabel('Email').fill('novikova@optik.local');
  await page.getByLabel('Телефон').fill('8 926 000 11 22');
  await page.locator('input[autocomplete="new-password"]').first().fill('123');
  await page.getByLabel('Повторите пароль').fill('123');
  await page.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(page.getByText('Пароль не короче 8 символов')).toBeVisible();
  await page.locator('input[autocomplete="new-password"]').first().fill('Novikova2026');
  await page.getByLabel('Повторите пароль').fill('Novikova2026');
  await shot(page, '20-register');
  await page.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(page.getByRole('heading', { name: 'Заявка отправлена' })).toBeVisible();
  await shot(page, '21-register-sent');

  // До подтверждения войти нельзя
  await page.getByRole('link', { name: 'Перейти ко входу' }).click();
  await page.getByLabel('Email').fill('novikova@optik.local');
  await page.getByLabel('Пароль').fill('Novikova2026');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('alert')).toContainText('дождитесь подтверждения администратором');

  // Администратор видит заявку (неактивные учётные записи — в начале списка) и активирует её
  await login(page, 'admin@optik.local');
  await page.getByRole('link', { name: 'Сотрудники' }).click();
  const row = page.locator('tbody tr', { hasText: 'Новикова Ирина Сергеевна' });
  await expect(row).toContainText('не активен');
  await shot(page, '22-register-approve');
  await row.getByRole('button', { name: 'Активировать' }).click();
  await expect(page.getByText('Учётная запись активирована')).toBeVisible();
  await logout(page);

  // После подтверждения вход работает, роль — мастер
  await login(page, 'novikova@optik.local', 'Novikova2026');
  await expect(page.locator('.sidebar-footer')).toContainText('Мастер');
});

test('Планшетная версия: сводка в две колонки', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, locale: 'ru-RU' });
  const page = await ctx.newPage();
  await page.goto('http://localhost:3100/login');
  await page.getByLabel('Email').fill('manager@optik.local');
  await page.getByLabel('Пароль').fill(PASSWORD);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('heading', { name: /Добрый день/ })).toBeVisible();
  await expect(page.locator('.sidebar')).toBeInViewport();
  await expect(page.getByText('Выручка по выданным заказам')).toBeVisible();
  await shot(page, '23-tablet-dashboard');
  await ctx.close();
});

test('Мобильная версия: меню, сводка и список заказов', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ru-RU' });
  const page = await ctx.newPage();
  await page.goto('http://localhost:3100/login');
  await shot(page, '15-mobile-login');
  await page.getByLabel('Email').fill('manager@optik.local');
  await page.getByLabel('Пароль').fill(PASSWORD);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('heading', { name: /Добрый день/ })).toBeVisible();
  await expect(page.locator('.sidebar')).not.toBeInViewport();
  await shot(page, '16-mobile-dashboard');
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  await expect(page.locator('.sidebar')).toBeInViewport();
  await page.waitForTimeout(400); // меню выезжает с анимацией 0,2 с
  await shot(page, '17-mobile-menu');
  await page.locator('.sidebar').getByRole('link', { name: 'Заказы' }).click();
  await expect(page.locator('.sidebar')).not.toBeInViewport();
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await shot(page, '18-mobile-orders');
  await ctx.close();
});

test('Документация API: Swagger UI доступен', async ({ page }) => {
  await page.goto('/api/docs/');
  await expect(page.getByText('ОптикМастер API').first()).toBeVisible();
  await expect(page.locator('.opblock-tag').first()).toBeVisible();
  await shot(page, '19-swagger');
});
