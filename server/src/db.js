import Database from 'better-sqlite3';
import { dbFile } from './storage.js';

export const db = new Database(dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS stores (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    slug        TEXT NOT NULL UNIQUE,
    category    TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    unit        TEXT NOT NULL DEFAULT '',
    floor       TEXT NOT NULL DEFAULT '',
    emoji       TEXT NOT NULL DEFAULT '🏬',
    color       TEXT NOT NULL DEFAULT '#ff6b35',
    image_url   TEXT,
    active      INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('customer', 'staff', 'admin')),
    store_id      INTEGER REFERENCES stores(id) ON DELETE SET NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id            INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    description         TEXT NOT NULL DEFAULT '',
    price               REAL NOT NULL CHECK (price >= 0),
    category            TEXT NOT NULL DEFAULT 'Geral',
    emoji               TEXT NOT NULL DEFAULT '🛍️',
    image_url           TEXT,
    stock               INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    preparation_minutes INTEGER NOT NULL DEFAULT 10,
    active              INTEGER NOT NULL DEFAULT 1,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS delivery_points (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    floor       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    emoji       TEXT NOT NULL DEFAULT '📍',
    active      INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS payment_methods (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    kind        TEXT NOT NULL DEFAULT 'other'
      CHECK (kind IN ('pix', 'credit', 'debit', 'cash', 'voucher', 'other')),
    description TEXT NOT NULL DEFAULT '',
    emoji       TEXT NOT NULL DEFAULT '💳',
    active      INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS store_payment_methods (
    store_id          INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    payment_method_id INTEGER NOT NULL REFERENCES payment_methods(id) ON DELETE CASCADE,
    PRIMARY KEY (store_id, payment_method_id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    code              TEXT NOT NULL UNIQUE,
    customer_id       INTEGER NOT NULL REFERENCES users(id),
    store_id          INTEGER NOT NULL REFERENCES stores(id),
    type              TEXT NOT NULL CHECK (type IN ('delivery', 'reservation')),
    status            TEXT NOT NULL DEFAULT 'pending',
    delivery_point_id INTEGER REFERENCES delivery_points(id),
    payment_method_id INTEGER REFERENCES payment_methods(id),
    payment_status    TEXT NOT NULL DEFAULT 'pending'
      CHECK (payment_status IN ('pending', 'paid', 'refunded', 'failed')),
    scheduled_for     TEXT,
    notes             TEXT NOT NULL DEFAULT '',
    total             REAL NOT NULL DEFAULT 0,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id  INTEGER NOT NULL REFERENCES products(id),
    product_name TEXT NOT NULL,
    quantity    INTEGER NOT NULL CHECK (quantity > 0),
    unit_price  REAL NOT NULL,
    notes       TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS order_events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status     TEXT NOT NULL,
    message    TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_products_store ON products(store_id);
  CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
  CREATE INDEX IF NOT EXISTS idx_orders_store ON orders(store_id);
  CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
`);

// Migrações leves para bancos criados antes das fotos e dos pagamentos
const migrations = [
  { table: 'stores', column: 'image_url', definition: 'TEXT' },
  { table: 'products', column: 'image_url', definition: 'TEXT' },
  { table: 'orders', column: 'payment_method_id', definition: 'INTEGER' },
  { table: 'orders', column: 'payment_status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
];

db.exec(`
  CREATE TABLE IF NOT EXISTS online_payments (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id          INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    provider          TEXT NOT NULL DEFAULT 'mercadopago',
    provider_payment_id TEXT,
    status            TEXT NOT NULL DEFAULT 'pending',
    status_detail      TEXT NOT NULL DEFAULT '',
    amount            REAL NOT NULL DEFAULT 0,
    kind              TEXT NOT NULL DEFAULT 'pix',
    qr_code           TEXT,
    qr_code_base64    TEXT,
    checkout_url      TEXT,
    idempotency_key   TEXT NOT NULL UNIQUE,
    refund_id         TEXT,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_online_payments_order ON online_payments(order_id, id);
  CREATE INDEX IF NOT EXISTS idx_online_payments_provider ON online_payments(provider_payment_id);
`);

for (const { table, column, definition } of migrations) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
