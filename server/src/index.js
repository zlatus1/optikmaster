// Точка входа сервера
const config = require('./config');
const { getDb } = require('./db');
const { createApp } = require('./app');

if (config.isProd && config.jwtSecret === 'dev-only-secret-change-me') {
  console.error('В production необходимо задать JWT_SECRET');
  process.exit(1);
}

getDb(); // подключение к БД и применение миграций
createApp().listen(config.port, config.host, () => {
  console.log(`ОптикМастер запущен: http://localhost:${config.port}`);
  console.log(`Документация API: http://localhost:${config.port}/api/docs`);
});
