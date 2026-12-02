// Репозиторий заказов: заказы, позиции, рецепты, история статусов
const { getDb } = require('../db');

const TOTAL = '(SELECT COALESCE(SUM(i.quantity * i.unit_price), 0) FROM order_items i WHERE i.order_id = o.id)';

const SELECT = `SELECT o.*, ${TOTAL} AS total,
    c.name AS client_name, c.phone AS client_phone, c.type AS client_type,
    m.full_name AS master_name, mg.full_name AS manager_name,
    s.code AS status, s.name AS status_name, s.is_final,
    CASE WHEN s.is_final = 0 AND o.due_date < date('now', 'localtime') THEN 1 ELSE 0 END AS is_overdue
  FROM orders o
  JOIN clients c ON c.id = o.client_id
  JOIN order_statuses s ON s.id = o.status_id
  LEFT JOIN users m ON m.id = o.master_id
  LEFT JOIN users mg ON mg.id = o.manager_id`;

const SORTS = {
  created_desc: 'o.created_at DESC, o.id DESC',
  created_asc: 'o.created_at ASC, o.id ASC',
  due_asc: 'o.due_date ASC, o.id ASC',
  due_desc: 'o.due_date DESC, o.id DESC',
};

const PRESCRIPTION_COLS = ['od_sph', 'od_cyl', 'od_axis', 'os_sph', 'os_cyl', 'os_axis', 'pd', 'note'];

function buildFilter(f) {
  const where = [];
  const params = [];
  if (f.search) {
    const s = `%${f.search.toLowerCase()}%`;
    where.push('(ulower(o.number) LIKE ? OR ulower(c.name) LIKE ? OR c.phone LIKE ? OR ulower(o.description) LIKE ?)');
    params.push(s, s, s, s);
  }
  if (f.status) { where.push('s.code = ?'); params.push(f.status); }
  if (f.type) { where.push('o.type = ?'); params.push(f.type); }
  if (f.masterId) { where.push('o.master_id = ?'); params.push(f.masterId); }
  if (f.clientId) { where.push('o.client_id = ?'); params.push(f.clientId); }
  if (f.overdue) where.push("s.is_final = 0 AND o.due_date < date('now', 'localtime')");
  if (f.active) where.push('s.is_final = 0');
  if (f.dateFrom) { where.push('date(o.created_at) >= ?'); params.push(f.dateFrom); }
  if (f.dateTo) { where.push('date(o.created_at) <= ?'); params.push(f.dateTo); }
  return { w: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

module.exports = {
  statuses: () => getDb().prepare('SELECT * FROM order_statuses ORDER BY sort_order').all(),
  statusByCode: (code) => getDb().prepare('SELECT * FROM order_statuses WHERE code = ?').get(code),

  list(filter, { limit, offset }) {
    const { w, params } = buildFilter(filter);
    const from = `FROM orders o JOIN clients c ON c.id = o.client_id JOIN order_statuses s ON s.id = o.status_id`;
    const total = getDb().prepare(`SELECT COUNT(*) AS n ${from} ${w}`).get(...params).n;
    const order = SORTS[filter.sort] || SORTS.created_desc;
    const items = getDb().prepare(`${SELECT} ${w} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, limit, offset);
    return { items, total };
  },

  findById: (id) => getDb().prepare(`${SELECT} WHERE o.id = ?`).get(id),
  findByNumber: (number) => getDb().prepare(`${SELECT} WHERE o.number = ?`).get(number),

  items: (orderId) => getDb().prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(orderId),
  prescription: (orderId) => getDb().prepare('SELECT * FROM prescriptions WHERE order_id = ?').get(orderId) || null,
  history: (orderId) => getDb().prepare(
    `SELECT h.id, h.comment, h.created_at, s.code AS status, s.name AS status_name, u.full_name AS user_name
     FROM order_status_history h JOIN order_statuses s ON s.id = h.status_id
     LEFT JOIN users u ON u.id = h.user_id WHERE h.order_id = ? ORDER BY h.created_at, h.id`,
  ).all(orderId),

  nextNumber() {
    const row = getDb().prepare("SELECT MAX(CAST(substr(number, 4) AS INTEGER)) AS n FROM orders").get();
    return `ОМ-${String((row.n || 0) + 1).padStart(6, '0')}`;
  },

  create(o) {
    const r = getDb().prepare(
      `INSERT INTO orders (number, type, client_id, master_id, manager_id, status_id, description, due_date, prepayment)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(o.number, o.type, o.clientId, o.masterId ?? null, o.managerId ?? null, o.statusId, o.description, o.dueDate, o.prepayment ?? 0);
    return Number(r.lastInsertRowid);
  },

  update(id, o) {
    getDb().prepare(
      `UPDATE orders SET type = ?, client_id = ?, master_id = ?, description = ?, due_date = ?, prepayment = ?,
       updated_at = datetime('now') WHERE id = ?`,
    ).run(o.type, o.clientId, o.masterId ?? null, o.description, o.dueDate, o.prepayment ?? 0, id);
  },

  setStatus(id, statusId, isFinal) {
    getDb().prepare(
      `UPDATE orders SET status_id = ?, updated_at = datetime('now'),
       completed_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END WHERE id = ?`,
    ).run(statusId, isFinal ? 1 : 0, id);
  },

  addHistory: (orderId, statusId, userId, comment) => getDb().prepare(
    'INSERT INTO order_status_history (order_id, status_id, user_id, comment) VALUES (?, ?, ?, ?)',
  ).run(orderId, statusId, userId ?? null, comment ?? null),

  replaceItems(orderId, items) {
    getDb().prepare('DELETE FROM order_items WHERE order_id = ?').run(orderId);
    const ins = getDb().prepare('INSERT INTO order_items (order_id, service_id, name, quantity, unit_price) VALUES (?, ?, ?, ?, ?)');
    for (const it of items) ins.run(orderId, it.serviceId ?? null, it.name, it.quantity, it.unitPrice);
  },

  savePrescription(orderId, p) {
    getDb().prepare('DELETE FROM prescriptions WHERE order_id = ?').run(orderId);
    if (!p) return;
    getDb().prepare(
      `INSERT INTO prescriptions (order_id, ${PRESCRIPTION_COLS.join(', ')}) VALUES (?, ${PRESCRIPTION_COLS.map(() => '?').join(', ')})`,
    ).run(orderId, ...PRESCRIPTION_COLS.map((c) => p[c] ?? null));
  },

  remove: (id) => getDb().prepare('DELETE FROM orders WHERE id = ?').run(id).changes,

  // --- Статистика для панели управления ---
  countByStatus: (masterId) => getDb().prepare(
    `SELECT s.code, s.name, COUNT(o.id) AS count FROM order_statuses s
     LEFT JOIN orders o ON o.status_id = s.id ${masterId ? 'AND o.master_id = ?' : ''}
     GROUP BY s.id ORDER BY s.sort_order`,
  ).all(...(masterId ? [masterId] : [])),

  overdueCount: (masterId) => getDb().prepare(
    `SELECT COUNT(*) AS n FROM orders o JOIN order_statuses s ON s.id = o.status_id
     WHERE s.is_final = 0 AND o.due_date < date('now', 'localtime') ${masterId ? 'AND o.master_id = ?' : ''}`,
  ).get(...(masterId ? [masterId] : [])).n,

  revenueByMonth: (months = 6) => getDb().prepare(
    `SELECT strftime('%Y-%m', o.completed_at) AS month, COUNT(*) AS orders, ROUND(SUM(${TOTAL}), 2) AS revenue
     FROM orders o JOIN order_statuses s ON s.id = o.status_id
     WHERE s.code = 'issued' AND o.completed_at >= date('now', 'start of month', ?)
     GROUP BY month ORDER BY month`,
  ).all(`-${months - 1} months`),

  mastersLoad: () => getDb().prepare(
    `SELECT u.id, u.full_name, COUNT(o.id) AS active_orders
     FROM users u JOIN roles r ON r.id = u.role_id AND r.code = 'master'
     LEFT JOIN orders o ON o.master_id = u.id AND o.status_id IN (SELECT id FROM order_statuses WHERE is_final = 0)
     WHERE u.is_active = 1 GROUP BY u.id ORDER BY active_orders DESC, u.full_name`,
  ).all(),
};
