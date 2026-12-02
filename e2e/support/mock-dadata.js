// Заглушка API DaData для E2E-тестов: отвечает в формате suggestions.dadata.ru.
// Организация вымышленная, ИНН с корректной контрольной суммой.
const http = require('node:http');

const PARTY = {
  value: 'ООО «ЛИНЗА ПЛЮС»',
  data: {
    inn: '7701234560', kpp: '770101001', ogrn: '1157746000012', type: 'LEGAL',
    name: { full_with_opf: 'ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ «ЛИНЗА ПЛЮС»' },
    address: { value: 'г Москва, ул Большая Дмитровка, д 7', unrestricted_value: '125009, г Москва, ул Большая Дмитровка, д 7' },
    management: { post: 'ГЕНЕРАЛЬНЫЙ ДИРЕКТОР', name: 'Соколов Андрей Викторович' },
    state: { status: 'ACTIVE' },
  },
};
const ADDRESSES = [
  { value: 'г Москва, ул Тверская, д 7', unrestricted_value: '125009, г Москва, ул Тверская, д 7', data: { postal_code: '125009' } },
  { value: 'г Москва, ул Тверская, д 12', unrestricted_value: '125009, г Москва, ул Тверская, д 12', data: { postal_code: '125009' } },
];

function start(port) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.headers.authorization !== 'Token e2e-test-key') { res.writeHead(403).end(); return; }
      const { query } = JSON.parse(body || '{}');
      let suggestions = [];
      if (req.url.endsWith('/findById/party')) suggestions = query === PARTY.data.inn ? [PARTY] : [];
      else if (req.url.endsWith('/suggest/party')) suggestions = /лин/i.test(query) ? [PARTY] : [];
      else if (req.url.endsWith('/suggest/address')) suggestions = ADDRESSES;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ suggestions }));
    });
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

module.exports = { start, PARTY };
