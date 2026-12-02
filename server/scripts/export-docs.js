// Экспорт документации из исходников: SQL-схема, seed-данные в виде INSERT, Postman-коллекция из OpenAPI.
// Запуск: npm run docs (из папки server)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const YAML = require('yaml');

const root = path.join(__dirname, '..', '..');
const out = path.join(root, 'docs');
fs.mkdirSync(path.join(out, 'sql'), { recursive: true });

// 1. Схема БД — объединение файлов миграций
const migDir = path.join(__dirname, '..', 'src', 'migrations');
const schema = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()
  .map((f) => `-- ===== ${f} =====\n${fs.readFileSync(path.join(migDir, f), 'utf8')}`).join('\n');
fs.writeFileSync(path.join(out, 'sql', 'schema.sql'), schema);

// 2. Seed-данные: наполняем временную БД и выгружаем INSERT-ы
const tmpDb = path.join(os.tmpdir(), `optik-export-${Date.now()}.db`);
process.env.DB_PATH = tmpDb;
process.env.NODE_ENV = 'development';
const { seed } = require('../src/seed');
const { getDb } = require('../src/db');
const log = console.log; console.log = () => {};
seed();
console.log = log;
const db = getDb();
const lit = (v) => (v === null ? 'NULL' : typeof v === 'number' || typeof v === 'bigint' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const tables = ['users', 'clients', 'service_categories', 'services', 'orders', 'prescriptions', 'order_items', 'order_status_history'];
let seedSql = '-- Тестовые данные (seed). Пароль всех демо-пользователей: Optik2026 (хранится как bcrypt-хеш)\n'
  + '-- Справочники roles и order_statuses заполняются миграцией 001_init.sql\nPRAGMA foreign_keys = ON;\nBEGIN;\n';
for (const t of tables) {
  const rows = db.prepare(`SELECT * FROM ${t}`).all();
  if (!rows.length) continue;
  const cols = Object.keys(rows[0]);
  seedSql += `\n-- ${t}: ${rows.length} записей\n`;
  for (const r of rows) seedSql += `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map((c) => lit(r[c])).join(', ')});\n`;
}
seedSql += '\nCOMMIT;\n';
fs.writeFileSync(path.join(out, 'sql', 'seed.sql'), seedSql);
db.close();
for (const s of ['', '-wal', '-shm']) fs.rmSync(tmpDb + s, { force: true });

// 3. Postman-коллекция из OpenAPI: каждая операция — запрос, тело — пример из схемы
const spec = YAML.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi.yaml'), 'utf8'));
const resolve = (s) => (s && s.$ref ? s.$ref.split('/').slice(1).reduce((o, k) => o[k], spec) : s);
function example(schema, depth = 0) {
  schema = resolve(schema);
  if (!schema || depth > 4) return null;
  if (schema.example !== undefined) return schema.example;
  if (schema.allOf) return Object.assign({}, ...schema.allOf.map((s) => example(s, depth + 1)));
  if (schema.type === 'object' || schema.properties) {
    const o = {};
    for (const [k, v] of Object.entries(schema.properties || {})) o[k] = example(v, depth + 1);
    return o;
  }
  if (schema.type === 'array') return [example(schema.items, depth + 1)];
  if (schema.enum) return schema.enum[0];
  if (schema.default !== undefined) return schema.default;
  return { string: schema.format === 'date' ? '2026-12-10' : schema.format === 'email' ? 'user@optik.local' : 'строка', integer: 1, number: 100, boolean: true }[schema.type] ?? null;
}
const folders = {};
for (const [p, ops] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(ops)) {
    if (method === 'parameters') continue;
    const tag = op.tags?.[0] || 'Прочее';
    const isPublic = Array.isArray(op.security) && op.security.length === 0;
    const urlPath = p.replace(/\{(\w+)\}/g, ':$1');
    const body = op.requestBody && example(op.requestBody.content['application/json'].schema);
    (folders[tag] ||= []).push({
      name: op.summary,
      request: {
        method: method.toUpperCase(),
        header: body ? [{ key: 'Content-Type', value: 'application/json' }] : [],
        auth: isPublic ? { type: 'noauth' } : undefined,
        url: { raw: `{{baseUrl}}${urlPath}`, host: ['{{baseUrl}}'], path: urlPath.split('/').filter(Boolean),
          variable: [...urlPath.matchAll(/:(\w+)/g)].map(([, k]) => ({ key: k, value: k === 'inn' ? '7707083893' : '1' })) },
        body: body ? { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } : undefined,
        description: op.description,
      },
      // Вход сохраняет токен в переменную коллекции — остальные запросы используют его автоматически
      event: p === '/auth/login' ? [{ listen: 'test', script: { exec: ['const t = pm.response.json().token;', 'if (t) pm.collectionVariables.set("token", t);'] } }] : undefined,
    });
  }
}
const collection = {
  info: { name: 'ОптикМастер API', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json', description: spec.info.description },
  auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] },
  variable: [{ key: 'baseUrl', value: 'http://localhost:3000/api' }, { key: 'token', value: '' }],
  item: Object.entries(folders).map(([name, item]) => ({ name, item })),
};
fs.writeFileSync(path.join(out, 'postman_collection.json'), JSON.stringify(collection, null, 2));
fs.copyFileSync(path.join(__dirname, '..', 'openapi.yaml'), path.join(out, 'openapi.yaml'));

const count = Object.values(folders).reduce((n, f) => n + f.length, 0);
console.log(`docs: schema.sql, seed.sql, openapi.yaml, postman_collection.json (${count} запросов)`);
