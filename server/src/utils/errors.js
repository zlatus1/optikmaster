// Прикладная ошибка с HTTP-статусом
class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
const notFound = (what = 'Запись') => new AppError(404, `${what} не найден(а)`);
module.exports = { AppError, notFound };
