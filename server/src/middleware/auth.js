// JWT-аутентификация и проверка ролей
const jwt = require('jsonwebtoken');
const config = require('../config');
const { AppError } = require('../utils/errors');
const usersRepo = require('../repositories/usersRepository');

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new AppError(401, 'Требуется авторизация'));
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = usersRepo.findById(payload.sub);
    if (!user || !user.is_active) return next(new AppError(401, 'Пользователь заблокирован или удалён'));
    req.user = user;
    next();
  } catch {
    next(new AppError(401, 'Недействительный или просроченный токен'));
  }
}

// authorize('admin', 'manager') — доступ только для перечисленных ролей
const authorize = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role) ? next() : next(new AppError(403, 'Недостаточно прав'));

module.exports = { signToken, authenticate, authorize };
