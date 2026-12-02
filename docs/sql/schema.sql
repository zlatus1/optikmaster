-- ===== 001_init.sql =====
-- Миграция 001: начальная схема БД мастерской «ОптикМастер»
-- Нормализовано до 3НФ: роли, статусы и категории услуг вынесены в справочники.

CREATE TABLE roles (
  id          INTEGER PRIMARY KEY,
  code        TEXT    NOT NULL UNIQUE,            -- admin | manager | master
  name        TEXT    NOT NULL
);

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  full_name     TEXT    NOT NULL CHECK (length(full_name) BETWEEN 2 AND 120),
  phone         TEXT,
  role_id       INTEGER NOT NULL REFERENCES roles(id),
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_users_role ON users(role_id);

CREATE TABLE clients (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  type          TEXT    NOT NULL DEFAULT 'person' CHECK (type IN ('person', 'company')),
  name          TEXT    NOT NULL CHECK (length(name) BETWEEN 2 AND 300),
  phone         TEXT    NOT NULL,
  email         TEXT,
  inn           TEXT    UNIQUE CHECK (inn IS NULL OR length(inn) IN (10, 12)),
  kpp           TEXT,
  ogrn          TEXT,
  address       TEXT,
  comment       TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_clients_phone ON clients(phone);
CREATE INDEX idx_clients_name  ON clients(name);

CREATE TABLE service_categories (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  name  TEXT    NOT NULL UNIQUE
);

-- Прайс-лист. Цена закупки может быть в валюте (USD, CNY, EUR) —
-- цена в рублях рассчитывается по курсу ЦБ РФ с наценкой.
CREATE TABLE services (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id    INTEGER NOT NULL REFERENCES service_categories(id),
  name           TEXT    NOT NULL CHECK (length(name) BETWEEN 2 AND 200),
  description    TEXT,
  base_price     REAL    NOT NULL CHECK (base_price >= 0),
  currency       TEXT    NOT NULL DEFAULT 'RUB' CHECK (currency IN ('RUB', 'USD', 'EUR', 'CNY')),
  markup_percent REAL    NOT NULL DEFAULT 0 CHECK (markup_percent >= 0),
  duration_days  INTEGER NOT NULL DEFAULT 1 CHECK (duration_days >= 0),
  is_active      INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_services_category ON services(category_id);

CREATE TABLE order_statuses (
  id          INTEGER PRIMARY KEY,
  code        TEXT    NOT NULL UNIQUE,
  name        TEXT    NOT NULL,
  sort_order  INTEGER NOT NULL,
  is_final    INTEGER NOT NULL DEFAULT 0 CHECK (is_final IN (0, 1))
);

CREATE TABLE orders (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  number       TEXT    NOT NULL UNIQUE,                  -- ОМ-000123
  type         TEXT    NOT NULL CHECK (type IN ('repair', 'manufacture')),
  client_id    INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  master_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  manager_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status_id    INTEGER NOT NULL REFERENCES order_statuses(id),
  description  TEXT    NOT NULL,
  due_date     TEXT    NOT NULL,                          -- YYYY-MM-DD
  prepayment   REAL    NOT NULL DEFAULT 0 CHECK (prepayment >= 0),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);
CREATE INDEX idx_orders_client  ON orders(client_id);
CREATE INDEX idx_orders_master  ON orders(master_id);
CREATE INDEX idx_orders_status  ON orders(status_id);
CREATE INDEX idx_orders_due     ON orders(due_date);

-- Рецепт на изготовление очков (1:1 с заказом типа manufacture)
CREATE TABLE prescriptions (
  order_id  INTEGER PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  od_sph    REAL, od_cyl REAL, od_axis INTEGER CHECK (od_axis IS NULL OR od_axis BETWEEN 0 AND 180),
  os_sph    REAL, os_cyl REAL, os_axis INTEGER CHECK (os_axis IS NULL OR os_axis BETWEEN 0 AND 180),
  pd        REAL CHECK (pd IS NULL OR pd BETWEEN 40 AND 80),
  note      TEXT
);

-- Позиции заказа. Цена фиксируется (снимок) на момент добавления.
CREATE TABLE order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  service_id  INTEGER REFERENCES services(id) ON DELETE SET NULL,
  name        TEXT    NOT NULL,
  quantity    INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price  REAL    NOT NULL CHECK (unit_price >= 0)
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

CREATE TABLE order_status_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status_id   INTEGER NOT NULL REFERENCES order_statuses(id),
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  comment     TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_history_order ON order_status_history(order_id);

-- Кэш курсов валют ЦБ РФ
CREATE TABLE currency_rates (
  code        TEXT    NOT NULL,
  rate        REAL    NOT NULL CHECK (rate > 0),          -- рублей за 1 единицу
  rate_date   TEXT    NOT NULL,
  fetched_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (code, rate_date)
);

INSERT INTO roles (id, code, name) VALUES
  (1, 'admin',   'Администратор'),
  (2, 'manager', 'Приёмщик'),
  (3, 'master',  'Мастер');

INSERT INTO order_statuses (id, code, name, sort_order, is_final) VALUES
  (1, 'new',         'Принят',            1, 0),
  (2, 'diagnostics', 'Диагностика',       2, 0),
  (3, 'waiting',     'Ожидает материалы', 3, 0),
  (4, 'in_work',     'В работе',          4, 0),
  (5, 'ready',       'Готов к выдаче',    5, 0),
  (6, 'issued',      'Выдан',             6, 1),
  (7, 'cancelled',   'Отменён',           7, 1);
