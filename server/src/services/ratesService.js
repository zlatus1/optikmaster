// Интеграция с API ЦБ РФ: ежедневные курсы валют (XML_daily.asp)
// Курсы кэшируются в таблице currency_rates; при недоступности ЦБ используется последний кэш.
const config = require('../config');
const { getDb } = require('../db');
const { AppError } = require('../utils/errors');

const CURRENCIES = ['USD', 'EUR', 'CNY'];
let fetchImpl = (...args) => fetch(...args); // подменяется в тестах

// Разбор XML ответа ЦБ: <ValCurs Date="dd.mm.yyyy"><Valute>...<CharCode>USD</CharCode><Nominal>1</Nominal><Value>78,12</Value>
function parseCbrXml(xml) {
  const dateMatch = xml.match(/<ValCurs[^>]*Date="(\d{2})\.(\d{2})\.(\d{4})"/);
  if (!dateMatch) throw new Error('Некорректный ответ ЦБ: нет даты');
  const date = `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
  const rates = {};
  for (const [, block] of xml.matchAll(/<Valute[^>]*>([\s\S]*?)<\/Valute>/g)) {
    const code = block.match(/<CharCode>(\w+)<\/CharCode>/)?.[1];
    const nominal = Number(block.match(/<Nominal>(\d+)<\/Nominal>/)?.[1]);
    const value = Number(block.match(/<Value>([\d,]+)<\/Value>/)?.[1]?.replace(',', '.'));
    if (code && nominal && value) rates[code] = Math.round((value / nominal) * 10000) / 10000;
  }
  return { date, rates };
}

function cached() {
  const rows = getDb().prepare(
    `SELECT code, rate, rate_date, fetched_at FROM currency_rates
     WHERE rate_date = (SELECT MAX(rate_date) FROM currency_rates)`,
  ).all();
  if (!rows.length) return null;
  return {
    date: rows[0].rate_date,
    fetchedAt: rows[0].fetched_at,
    rates: Object.fromEntries(rows.map((r) => [r.code, r.rate])),
  };
}

async function fetchFromCbr() {
  const res = await fetchImpl(config.cbrUrl, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`ЦБ ответил ${res.status}`);
  const xml = new TextDecoder('windows-1251').decode(await res.arrayBuffer());
  const { date, rates } = parseCbrXml(xml);
  const ins = getDb().prepare(
    `INSERT INTO currency_rates (code, rate, rate_date) VALUES (?, ?, ?)
     ON CONFLICT(code, rate_date) DO UPDATE SET rate = excluded.rate, fetched_at = datetime('now')`,
  );
  for (const code of CURRENCIES) if (rates[code]) ins.run(code, rates[code], date);
}

// Возвращает актуальные курсы: из кэша, если он обновлялся последний час, иначе — запрос к ЦБ
async function getRates({ force = false } = {}) {
  const cache = cached();
  const fresh = cache && Date.now() - Date.parse(`${cache.fetchedAt}Z`) < 60 * 60 * 1000;
  if (!force && fresh) return { ...cache, source: 'cache' };
  try {
    await fetchFromCbr();
    return { ...cached(), source: 'cbr' };
  } catch (err) {
    if (cache) return { ...cache, source: 'cache', warning: `Не удалось обновить курсы: ${err.message}` };
    throw new AppError(503, 'Курсы ЦБ РФ временно недоступны');
  }
}

// Безопасный вариант для расчёта цен: при недоступности возвращает пустой набор курсов
async function getRatesSafe() {
  try { return (await getRates()).rates; } catch { return {}; }
}

module.exports = {
  CURRENCIES, parseCbrXml, getRates, getRatesSafe,
  _setFetch: (fn) => { fetchImpl = fn; },
};
