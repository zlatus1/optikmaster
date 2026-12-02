// Репозиторий клиентов (физические лица и организации)
const { getDb } = require('../db');

const COLS = ['type', 'name', 'phone', 'email', 'inn', 'kpp', 'ogrn', 'address', 'comment'];
const ORDERS_COUNT = '(SELECT COUNT(*) FROM orders o WHERE o.client_id = c.id) AS orders_count';

module.exports = {
  findById: (id) => getDb().prepare(`SELECT c.*, ${ORDERS_COUNT} FROM clients c WHERE c.id = ?`).get(id),

  list({ search, type }, { limit, offset }) {
    const where = [];
    const params = [];
    if (search) {
      const s = `%${search.toLowerCase()}%`;
      where.push('(ulower(c.name) LIKE ? OR c.phone LIKE ? OR c.inn LIKE ? OR ulower(c.email) LIKE ?)');
      params.push(s, s, s, s);
    }
    if (type) { where.push('c.type = ?'); params.push(type); }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = getDb().prepare(`SELECT COUNT(*) AS n FROM clients c ${w}`).get(...params).n;
    const items = getDb().prepare(
      `SELECT c.*, ${ORDERS_COUNT} FROM clients c ${w} ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`,
    ).all(...params, limit, offset);
    return { items, total };
  },

  create(data) {
    const r = getDb().prepare(
      `INSERT INTO clients (${COLS.join(', ')}) VALUES (${COLS.map(() => '?').join(', ')})`,
    ).run(...COLS.map((c) => data[c] ?? null));
    return Number(r.lastInsertRowid);
  },

  update(id, data) {
    getDb().prepare(`UPDATE clients SET ${COLS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
      .run(...COLS.map((c) => data[c] ?? null), id);
  },

  remove: (id) => getDb().prepare('DELETE FROM clients WHERE id = ?').run(id).changes,
};
