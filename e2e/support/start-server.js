// Запуск тестового окружения для E2E: отдельная БД с seed-данными, заглушка DaData, сервер приложения.
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync, spawn } = require('node:child_process');
const mock = require('./mock-dadata');

const root = path.join(__dirname, '..', '..');
const dbDir = path.join(__dirname, '..', '.tmp');
fs.mkdirSync(dbDir, { recursive: true });

const env = {
  ...process.env,
  NODE_ENV: 'development',
  PORT: '3100',
  DB_PATH: path.join(dbDir, 'e2e.db'),
  DADATA_API_KEY: 'e2e-test-key',
  DADATA_URL: 'http://127.0.0.1:3199',
  JWT_SECRET: 'e2e-secret',
};

execFileSync(process.execPath, [path.join(root, 'server', 'src', 'seed.js'), '--reset'], { env, stdio: 'inherit' });
mock.start(3199).then(() => {
  const app = spawn(process.execPath, [path.join(root, 'server', 'src', 'index.js')], { env, stdio: 'inherit' });
  const stop = () => { app.kill(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  app.on('exit', (code) => process.exit(code ?? 0));
});
