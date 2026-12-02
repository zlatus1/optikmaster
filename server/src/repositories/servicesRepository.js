// Репозиторий прайс-листа (услуги, материалы) и категорий
const { getDb } = require('../db');

// Соответствие столбцов БД полям DTO
const COLS = {
  category_id: 'categoryId', name: 'name', description: 'description', base_price: 'basePrice',
  currency: 'currency', markup_percent: 'markupPercent', duration_days: 'durationDays', is_active: 'isActive',
};
const toDb = (v) => (typeof v === 'boolean' ? Number(v) : v ?? null);

const SELECT = `SELECT s.*, c.name AS category_name
  FROM services s JOIN service_categories c ON c.id = s.category_id`;

module.exports = {
  categories: () => getDb().prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id = c.id) AS services_count
     FROM service_categories c ORDER BY c.name`,
  ).all(),
  findCategory: (id) => getDb().prepare('SELECT * FROM service_categories WHERE id = ?').get(id),
  createCategory: (name) => Number(getDb().prepare('INSERT INTO service_categories (name) VALUES (?)').run(name).lastInsertRowid),
  updateCategory: (id, name) => getDb().prepare('UPDATE service_categories SET name = ? WHERE id = ?').run(name, id).changes,
  removeCategory: (id) => getDb().prepare('DELETE FROM service_categories WHERE id = ?').run(id).changes,

  findById: (id) => getDb().prepare(`${SELECT} WHERE s.id = ?`).get(id),

  list({ search, categoryId, active } = {}) {
    const where = [];
    const params = [];
    if (search) { where.push('ulower(s.name) LIKE ?'); params.push(`%${search.toLowerCase()}%`); }
    if (categoryId) { where.push('s.category_id = ?'); params.push(categoryId); }
    if (active !== undefined) { where.push('s.is_active = ?'); params.push(active ? 1 : 0); }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return getDb().prepare(`${SELECT} ${w} ORDER BY c.name, s.name`).all(...params);
  },

  create(data) {
    const cols = Object.keys(COLS);
    const r = getDb().prepare(
      `INSERT INTO services (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    ).run(...cols.map((c) => toDb(data[COLS[c]])));
    return Number(r.lastInsertRowid);
  },

  update(id, data) {
    const cols = Object.keys(COLS).filter((c) => data[COLS[c]] !== undefined);
    if (!cols.length) return;
    getDb().prepare(`UPDATE services SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
      .run(...cols.map((c) => toDb(data[COLS[c]])), id);
  },

  remove: (id) => getDb().prepare('DELETE FROM services WHERE id = ?').run(id).changes,
};
