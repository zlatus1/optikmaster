// Конфигурация приложения из переменных окружения (.env)
const path = require('node:path');
const fs = require('node:fs');

// Простейший загрузчик .env без внешних зависимостей
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const isTest = process.env.NODE_ENV === 'test';

module.exports = {
  port: Number(process.env.PORT || 3000),
  // На сервере за nginx: HOST=127.0.0.1, чтобы порт приложения не был доступен из интернета напрямую
  host: process.env.HOST || '0.0.0.0',
  isTest,
  isProd: process.env.NODE_ENV === 'production',
  dbPath: isTest ? ':memory:' : (process.env.DB_PATH || path.join(__dirname, '..', 'data', 'optik.db')),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  dadataApiKey: process.env.DADATA_API_KEY || '',
  dadataUrl: process.env.DADATA_URL || 'https://suggestions.dadata.ru/suggestions/api/4_1/rs',
  cbrUrl: process.env.CBR_URL || 'https://www.cbr.ru/scripts/XML_daily.asp',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};
