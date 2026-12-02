// Сервис пользователей: аутентификация, профиль, администрирование сотрудников
const bcrypt = require('bcryptjs');
const repo = require('../repositories/usersRepository');
const { signToken } = require('../middleware/auth');
const { AppError, notFound } = require('../utils/errors');

const BCRYPT_ROUNDS = 10;
// Хеш-«пустышка», чтобы время ответа не выдавало существование email
const DUMMY_HASH = bcrypt.hashSync('timing-protection', BCRYPT_ROUNDS);

const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);

async function login(email, password) {
  const user = repo.findByEmailWithHash(email);
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'Неверный email или пароль');
  if (!user.is_active) throw new AppError(403, 'Учётная запись не активна: дождитесь подтверждения администратором или обратитесь к нему');
  return { token: signToken(user), user: repo.findById(user.id) };
}

async function changePassword(userId, currentPassword, newPassword) {
  const ok = await bcrypt.compare(currentPassword, repo.getHash(userId));
  if (!ok) throw new AppError(400, 'Текущий пароль указан неверно');
  repo.update(userId, { passwordHash: await hashPassword(newPassword) });
}

// Регистрация: роль «мастер», доступ закрыт до подтверждения администратором
async function register(data) {
  const id = repo.create({
    email: data.email, passwordHash: await hashPassword(data.password),
    fullName: data.fullName, phone: data.phone, roleId: repo.roleId('master'),
  });
  repo.update(id, { isActive: false });
  return repo.findById(id);
}

async function create(data) {
  const id = repo.create({
    email: data.email, passwordHash: await hashPassword(data.password),
    fullName: data.fullName, phone: data.phone, roleId: repo.roleId(data.role),
  });
  return repo.findById(id);
}

async function update(id, data, actor) {
  const user = repo.findById(id);
  if (!user) throw notFound('Пользователь');
  const demotesAdmin = user.role === 'admin' && ((data.role && data.role !== 'admin') || data.isActive === false);
  if (demotesAdmin && repo.countActiveAdmins() <= 1) throw new AppError(400, 'Нельзя лишить прав последнего администратора');
  if (actor.id === id && data.isActive === false) throw new AppError(400, 'Нельзя заблокировать самого себя');
  repo.update(id, {
    email: data.email, fullName: data.fullName, phone: data.phone, isActive: data.isActive,
    roleId: data.role ? repo.roleId(data.role) : undefined,
    passwordHash: data.password ? await hashPassword(data.password) : undefined,
  });
  return repo.findById(id);
}

function remove(id, actor) {
  if (actor.id === id) throw new AppError(400, 'Нельзя удалить самого себя');
  const user = repo.findById(id);
  if (!user) throw notFound('Пользователь');
  if (user.role === 'admin' && repo.countActiveAdmins() <= 1) throw new AppError(400, 'Нельзя удалить последнего администратора');
  repo.remove(id);
}

module.exports = { login, register, changePassword, create, update, remove, hashPassword, list: repo.list, findById: repo.findById };
