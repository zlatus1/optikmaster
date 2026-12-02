// Юнит-тесты бизнес-логики (services/domain.js) и парсера ответа ЦБ РФ
process.env.NODE_ENV = 'test';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const d = require('../src/services/domain');
const { parseCbrXml } = require('../src/services/ratesService');
const { mapParty } = require('../src/services/dadataService');

describe('Переходы статусов заказа', () => {
  test('приёмщик может выдать готовый заказ', () => assert.equal(d.canTransition('ready', 'issued', 'manager'), true));
  test('мастер не может выдать заказ клиенту', () => assert.equal(d.canTransition('ready', 'issued', 'master'), false));
  test('мастер может перевести заказ в работу', () => assert.equal(d.canTransition('new', 'in_work', 'master'), true));
  test('мастер не может отменить заказ', () => assert.equal(d.canTransition('new', 'cancelled', 'master'), false));
  test('из финального статуса переходов нет', () => {
    assert.deepEqual(d.allowedTransitions('issued', 'admin'), []);
    assert.deepEqual(d.allowedTransitions('cancelled', 'admin'), []);
  });
  test('нельзя перескочить из «Принят» сразу в «Выдан»', () => assert.equal(d.canTransition('new', 'issued', 'admin'), false));
  test('список допустимых переходов фильтруется по роли', () => {
    assert.deepEqual(d.allowedTransitions('in_work', 'master'), ['waiting', 'ready']);
    assert.deepEqual(d.allowedTransitions('in_work', 'manager'), ['waiting', 'ready', 'cancelled']);
  });
});

describe('Расчёт цены по курсу ЦБ', () => {
  const rates = { USD: 80, CNY: 11 };
  test('рублёвая цена не пересчитывается', () => assert.equal(d.priceInRub(1500, 'RUB', 0, rates), 1500));
  test('валюта × курс × наценка', () => assert.equal(d.priceInRub(4, 'USD', 250, rates), 1120)); // 4*80*3.5
  test('округление до рубля', () => assert.equal(d.priceInRub(45.5, 'CNY', 0, rates), 501)); // 500.5 → 501
  test('нет курса — null', () => assert.equal(d.priceInRub(10, 'EUR', 0, rates), null));
});

describe('Итоги заказа', () => {
  test('сумма, предоплата и остаток', () => {
    assert.deepEqual(d.orderTotals([{ quantity: 2, unitPrice: 1000 }, { quantity: 1, unitPrice: 300 }], 1000),
      { total: 2300, prepayment: 1000, due: 1300 });
  });
  test('остаток не уходит в минус', () => assert.equal(d.orderTotals([{ quantity: 1, unitPrice: 100 }], 500).due, 0));
});

describe('Валидация данных', () => {
  test('нормализация телефона', () => {
    assert.equal(d.normalizePhone('8 (916) 123-45-67'), '+79161234567');
    assert.equal(d.normalizePhone('+7 916 123 45 67'), '+79161234567');
    assert.equal(d.normalizePhone('9161234567'), '+79161234567');
    assert.equal(d.normalizePhone('12345'), null);
  });
  test('контрольная сумма ИНН', () => {
    assert.equal(d.isValidInn('7707083893'), true); // ИНН юрлица (10 цифр)
    assert.equal(d.isValidInn('7707083894'), false);
    assert.equal(d.isValidInn('500100732259'), true); // ИНН физлица (12 цифр)
    assert.equal(d.isValidInn('12345'), false);
  });
  test('плановая дата = максимальный срок услуги', () => {
    assert.equal(d.suggestDueDate([2, 5, 1], new Date('2026-12-01T12:00:00Z')), '2026-12-06');
    assert.equal(d.suggestDueDate([], new Date('2026-12-01T12:00:00Z')), '2026-12-02');
  });
});

describe('Интеграции', () => {
  test('разбор XML ЦБ РФ с учётом номинала', () => {
    const xml = `<ValCurs Date="02.12.2026" name="Foreign Currency Market">
      <Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>83,0415</Value></Valute>
      <Valute ID="R01375"><CharCode>CNY</CharCode><Nominal>10</Nominal><Value>124,195</Value></Valute></ValCurs>`;
    assert.deepEqual(parseCbrXml(xml), { date: '2026-12-02', rates: { USD: 83.0415, CNY: 12.4195 } });
  });
  test('ответ DaData преобразуется в карточку клиента', () => {
    const card = mapParty({ value: 'ООО «Ромашка»', data: { inn: '7707083893', kpp: '773601001', ogrn: '1027700132195',
      address: { unrestricted_value: 'г Москва' }, state: { status: 'ACTIVE' }, type: 'LEGAL' } });
    assert.equal(card.inn, '7707083893');
    assert.equal(card.address, 'г Москва');
    assert.equal(card.status, 'ACTIVE');
  });
});
