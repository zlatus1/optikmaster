// Централизованная обработка ошибок
const config = require('../config');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Некорректный JSON' });
  // Нарушение ограничений БД (UNIQUE, FOREIGN KEY, CHECK)
  if (err.code === 'ERR_SQLITE_ERROR' && /constraint/i.test(err.message)) {
    const msg = /UNIQUE/.test(err.message) ? 'Запись с такими данными уже существует'
      : /FOREIGN KEY/.test(err.message) ? 'Связанная запись не найдена или используется'
      : 'Данные нарушают ограничения БД';
    return res.status(409).json({ error: msg });
  }
  const status = err.status || 500;
  if (status >= 500 && !config.isTest) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Внутренняя ошибка сервера' : err.message, details: err.details });
}

module.exports = { errorHandler };
