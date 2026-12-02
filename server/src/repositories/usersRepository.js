// Репозиторий пользователей (сотрудников мастерской)
const { getDb } = require('../db');

const SELECT = `SELECT u.id, u.email, u.full_name, u.phone, u.is_active, u.created_at,
    r.code AS role, r.name AS role_name
  FROM users u JOIN roles r ON r.id = u.role_id`;

const FIELD_MAP = {
  email: 'email', fullName: 'full_name', phone: 'phone', roleId: 'role_id',
  isActive: 'is_active', passwordHash: 'password_hash',
};

module.exports = {
  findById: (id) => getDb().prepare(`${SELECT} WHERE u.id = ?`).get(id),

  findByEmailWithHash: (email) => getDb().prepare(
    `SELECT u.*, r.code AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.email = ?`,
  ).get(email),

  getHash: (id) => getDb().prepare('SELECT password_hash FROM users WHERE id = ?').get(id)?.password_hash,

  list({ role, search } = {}) {
    const where = [];
    const params = [];
    if (role) { where.push('r.code = ?'); params.push(role); }
    if (search) {
      const s = `%${search.toLowerCase()}%`;
      where.push('(ulower(u.full_name) LIKE ? OR ulower(u.email) LIKE ?)');
      params.push(s, s);
    }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return getDb().prepare(`${SELECT} ${w} ORDER BY u.full_name`).all(...params);
  },

  roleId: (code) => getDb().prepare('SELECT id FROM roles WHERE code = ?').get(code)?.id,

  create({ email, passwordHash, fullName, phone, roleId }) {
    const r = getDb().prepare(
      'INSERT INTO users (email, password_hash, full_name, phone, role_id) VALUES (?, ?, ?, ?, ?)',
    ).run(email, passwordHash, fullName, phone ?? null, roleId);
    return Number(r.lastInsertRowid);
  },

  update(id, fields) {
    const sets = [];
    const params = [];
    for (const [key, col] of Object.entries(FIELD_MAP)) {
      if (fields[key] === undefined) continue;
      sets.push(`${col} = ?`);
      params.push(typeof fields[key] === 'boolean' ? Number(fields[key]) : fields[key]);
    }
    if (sets.length) getDb().prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...params, id);
  },

  remove: (id) => getDb().prepare('DELETE FROM users WHERE id = ?').run(id).changes,

  countActiveAdmins: () => getDb().prepare(
    `SELECT COUNT(*) AS n FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'admin' AND u.is_active = 1`,
  ).get().n,
};
