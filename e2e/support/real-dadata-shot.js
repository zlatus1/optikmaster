// Скриншот заполнения реквизитов через настоящий API DaData (для пояснительной записки).
// Нужен запущенный сервер на :3000 с DADATA_API_KEY в server/.env. Клиент не сохраняется.
const path = require('node:path');
const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' });
  await page.goto('http://localhost:3000/login');
  await page.getByLabel('Email').fill('manager@optik.local');
  await page.getByLabel('Пароль').fill('Optik2026');
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL('http://localhost:3000/');
  await page.goto('http://localhost:3000/clients');
  await page.getByRole('button', { name: 'Добавить клиента' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Организация' }).click();
  await dialog.getByLabel('ИНН').fill(process.argv[2] || '7707083893');
  await dialog.getByRole('button', { name: 'Заполнить по ИНН' }).click();
  await dialog.getByText(/Реквизиты заполнены из ЕГРЮЛ/).waitFor({ timeout: 15000 });
  await dialog.getByLabel('Телефон').fill('+74951234567');
  await page.waitForTimeout(300);
  const out = path.join(__dirname, '..', '..', 'docs', 'screenshots', '06-client-dadata-real.png');
  await page.screenshot({ path: out });
  console.log('screenshot:', out);
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
