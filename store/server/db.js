// SQLite database (Node's built-in node:sqlite, so there is nothing to install).
// Tables: products, users, sessions, orders, order_items, admin_audit, discounts, checkout_sessions.
// The database owns product price and stock. data/products.js only seeds products that
// don't exist yet, so changes made in the admin dashboard survive restarts.
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

function open(file) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;");
  migrate(db);
  seedProducts(db);
  return db;
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      product_id   TEXT    PRIMARY KEY,
      title        TEXT    NOT NULL,
      description  TEXT    NOT NULL,
      price_cents  INTEGER NOT NULL CHECK (price_cents >= 0),
      category     TEXT    NOT NULL,
      image        TEXT    NOT NULL,
      stock_count  INTEGER NOT NULL DEFAULT 0 CHECK (stock_count >= 0)
    );

    CREATE TABLE IF NOT EXISTS users (
      id             TEXT PRIMARY KEY,                 -- random UUID, never sequential
      email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name           TEXT NOT NULL,
      password_hash  TEXT NOT NULL,                    -- scrypt, see auth.js
      created_at     TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash  TEXT PRIMARY KEY,                    -- SHA-256 of the cookie value; the raw token is never stored
      user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at  TEXT NOT NULL,
      expires_at  TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS orders (
      id               TEXT PRIMARY KEY,               -- random UUID
      user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_number     TEXT NOT NULL UNIQUE,
      tracking_number  TEXT NOT NULL UNIQUE,
      status           TEXT NOT NULL,
      email            TEXT NOT NULL,
      phone            TEXT,
      ship_first_name  TEXT NOT NULL,
      ship_last_name   TEXT NOT NULL,
      ship_address1    TEXT NOT NULL,
      ship_address2    TEXT,
      ship_city        TEXT NOT NULL,
      ship_region      TEXT,
      ship_postal_code TEXT,
      ship_country     TEXT NOT NULL,
      shipping_method  TEXT NOT NULL,
      shipping_cents   INTEGER NOT NULL,
      subtotal_cents   INTEGER NOT NULL,
      total_cents      INTEGER NOT NULL,
      created_at       TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS admin_audit (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id  TEXT NOT NULL REFERENCES users(id),
      action    TEXT NOT NULL,                       -- e.g. product.update, order.status
      target    TEXT NOT NULL,
      detail    TEXT NOT NULL,                       -- JSON: before and after values
      at        TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      order_id         TEXT    NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id       TEXT    NOT NULL REFERENCES products(product_id),
      title            TEXT    NOT NULL,               -- snapshot at time of purchase
      image            TEXT    NOT NULL,
      unit_price_cents INTEGER NOT NULL,
      qty              INTEGER NOT NULL CHECK (qty > 0),
      line_total_cents INTEGER NOT NULL,
      PRIMARY KEY (order_id, product_id)
    );
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);

    -- Promo codes. kind = percent uses percent_off (1-100); kind = fixed uses amount_off_cents.
    CREATE TABLE IF NOT EXISTS discounts (
      id                 TEXT PRIMARY KEY,               -- random UUID
      code               TEXT NOT NULL UNIQUE COLLATE NOCASE,
      kind               TEXT NOT NULL CHECK (kind IN ('percent', 'fixed')),
      percent_off        INTEGER CHECK (percent_off BETWEEN 1 AND 100),
      amount_off_cents   INTEGER CHECK (amount_off_cents > 0),
      min_subtotal_cents INTEGER NOT NULL DEFAULT 0 CHECK (min_subtotal_cents >= 0),
      active             INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_by         TEXT REFERENCES users(id),
      created_at         TEXT NOT NULL,
      updated_at         TEXT,
      CHECK ((kind = 'percent' AND percent_off IS NOT NULL AND amount_off_cents IS NULL)
          OR (kind = 'fixed' AND amount_off_cents IS NOT NULL AND percent_off IS NULL))
    );
  `);

  // Columns added after the first release. SQLite has no ADD COLUMN IF NOT EXISTS.
  addColumn(db, "users", "role", "TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin'))");
  addColumn(db, "orders", "status_updated_at", "TEXT");
  addColumn(db, "products", "updated_at", "TEXT");
  addColumn(db, "orders", "discount_code", "TEXT");
  addColumn(db, "orders", "discount_cents", "INTEGER NOT NULL DEFAULT 0");
  // Promo code limits: all optional. expires_at is an ISO timestamp; the code stops working at that moment.
  addColumn(db, "discounts", "expires_at", "TEXT");
  addColumn(db, "discounts", "max_uses", "INTEGER CHECK (max_uses > 0)");
  addColumn(db, "discounts", "max_uses_per_customer", "INTEGER CHECK (max_uses_per_customer > 0)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_orders_discount ON orders(discount_code, user_id)");

  // Payments (Stripe). An order is only written once the payment is confirmed, so every order
  // made through checkout carries the provider and the Checkout Session it was paid with.
  addColumn(db, "orders", "payment_provider", "TEXT");      // 'stripe' or 'demo'
  addColumn(db, "orders", "payment_reference", "TEXT");     // Checkout Session id (cs_...)
  addColumn(db, "orders", "payment_intent", "TEXT");        // PaymentIntent id (pi_...)
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_payment_ref ON orders(payment_reference) WHERE payment_reference IS NOT NULL");
  db.exec(`
    -- One row per checkout attempt. Holds the priced quote until Stripe confirms payment.
    CREATE TABLE IF NOT EXISTS checkout_sessions (
      id                 TEXT PRIMARY KEY,              -- Stripe Checkout Session id (cs_...)
      user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider           TEXT NOT NULL CHECK (provider IN ('stripe', 'demo')),
      status             TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'expired', 'failed')),
      quote              TEXT NOT NULL,                 -- JSON from orders.quote()
      amount_total_cents INTEGER NOT NULL,
      order_id           TEXT REFERENCES orders(id),
      failure            TEXT,                          -- shown to the customer when status = failed
      created_at         TEXT NOT NULL,
      updated_at         TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_checkout_sessions_user ON checkout_sessions(user_id, created_at DESC);
  `);
  // Orders placed before status management existed start as Processing.
  db.exec("UPDATE orders SET status = 'processing' WHERE status = 'confirmed'");
}

function addColumn(db, table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

// Seeds products from data/products.js. New products are inserted with their price and stock.
// Existing products only take copy changes (title, description, category, image) from the file:
// price and stock belong to the database, where the admin dashboard edits them.
function seedProducts(db) {
  delete require.cache[require.resolve("../data/products.js")];
  const products = require("../data/products.js");
  const upsert = db.prepare(`
    INSERT INTO products (product_id, title, description, price_cents, category, image, stock_count)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(product_id) DO UPDATE SET
      title = excluded.title, description = excluded.description,
      category = excluded.category, image = excluded.image`);
  transaction(db, () => {
    for (const p of products) {
      upsert.run(p.product_id, p.title, p.description, Math.round(p.price * 100), p.category, p.image, p.stock_count);
    }
  });
}

function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

module.exports = { open, transaction };
