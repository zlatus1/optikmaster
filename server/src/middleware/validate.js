// Валидация входных данных по схемам zod
const { AppError } = require('../utils/errors');

const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new AppError(400, 'Ошибка валидации данных', details));
  }
  if (source === 'query') req.validQuery = result.data; else req[source] = result.data;
  next();
};

module.exports = { validate };
