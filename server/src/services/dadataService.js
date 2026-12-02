// Интеграция с API DaData (suggestions.dadata.ru):
//  - поиск организации/ИП по ИНН или ОГРН (findById/party);
//  - подсказки по названию организации (suggest/party);
//  - подсказки адресов (suggest/address).
// Ключ API хранится только на сервере (переменная окружения DADATA_API_KEY) и не передаётся в браузер.
const config = require('../config');
const { AppError } = require('../utils/errors');

const BASE = config.dadataUrl;
let fetchImpl = (...args) => fetch(...args);

async function call(path, body) {
  if (!config.dadataApiKey) throw new AppError(503, 'Интеграция с DaData не настроена: укажите DADATA_API_KEY');
  let res;
  try {
    res = await fetchImpl(`${BASE}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Token ${config.dadataApiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new AppError(502, 'Сервис DaData недоступен');
  }
  if (res.status === 401 || res.status === 403) throw new AppError(502, 'DaData отклонил ключ API');
  if (res.status === 429) throw new AppError(429, 'Превышен лимит запросов к DaData');
  if (!res.ok) throw new AppError(502, `Ошибка DaData (${res.status})`);
  return res.json();
}

// Приведение ответа DaData к формату карточки клиента
function mapParty(s) {
  const d = s.data || {};
  return {
    name: s.value,
    fullName: d.name?.full_with_opf || s.value,
    inn: d.inn || null,
    kpp: d.kpp || null,
    ogrn: d.ogrn || null,
    address: d.address?.unrestricted_value || d.address?.value || null,
    management: d.management ? `${d.management.post}: ${d.management.name}` : null,
    status: d.state?.status || null, // ACTIVE | LIQUIDATING | LIQUIDATED ...
    type: d.type || null, // LEGAL | INDIVIDUAL
    phone: d.phones?.[0]?.value || null,
    email: d.emails?.[0]?.value || null,
  };
}

async function findPartyByInn(inn) {
  const json = await call('findById/party', { query: inn, count: 1 });
  if (!json.suggestions?.length) throw new AppError(404, 'Организация с таким ИНН не найдена');
  return mapParty(json.suggestions[0]);
}

async function suggestParty(query) {
  const json = await call('suggest/party', { query, count: 7 });
  return (json.suggestions || []).map(mapParty);
}

async function suggestAddress(query) {
  const json = await call('suggest/address', { query, count: 7 });
  return (json.suggestions || []).map((s) => ({ value: s.value, fullValue: s.unrestricted_value, postalCode: s.data?.postal_code || null }));
}

module.exports = {
  findPartyByInn, suggestParty, suggestAddress, mapParty,
  isConfigured: () => Boolean(config.dadataApiKey),
  _setFetch: (fn) => { fetchImpl = fn; },
};
