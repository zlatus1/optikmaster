// Подключение к SQLite (встроенный модуль node:sqlite) и система миграций
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');

let db;

function migrate(database) {
  database.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const applied = new Set(database.prepare('SELECT name FROM schema_migrations').all().map((r) => r.name));
  const dir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    transaction(database, () => {
      database.exec(sql);
      database.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(file);
    });
    if (!config.isTest) console.log(`[db] применена миграция ${file}`);
  }
}

function transaction(database, fn) {
  database.exec('BEGIN');
  try {
    const result = fn();
    database.exec('COMMIT');
    return result;
  } catch (err) {
    database.exec('ROLLBACK');
    throw err;
  }
}

function getDb() {
  if (!db) {
    if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
    db = new DatabaseSync(config.dbPath);
    db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    // Регистронезависимый поиск по кириллице (встроенный lower() SQLite работает только с ASCII)
    db.function('ulower', { deterministic: true }, (s) => (s == null ? null : String(s).toLowerCase()));
    migrate(db);
  }
  return db;
}

module.exports = { getDb, tx: (fn) => transaction(getDb(), fn), migrate };
