// Admin-only data access. server.js calls these only after checking user.role === "admin".
// Unlike orders.js (which always scopes to one customer), these read across all customers:
// that is the point of the admin role, and the reason the role check comes first.
const { transaction } = require("./db");
const { shape, STATUSES } = require("./orders");

const LOW_STOCK = 3; // same threshold as the storefront's "Only N left" badge
const MAX_PRICE_CENTS = 10_000_000; // $100,000
const MAX_STOCK = 100_000;

class AdminError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; }
}

function productRow(p) {
  return {
    product_id: p.product_id, title: p.title, description: p.description, category: p.category, image: p.image,
    price: p.price_cents / 100, stock_count: p.stock_count, updated_at: p.updated_at || null
  };
}

function listProducts(db) {
  return db.prepare("SELECT * FROM products ORDER BY product_id").all().map(productRow);
}
function getProduct(db, id) {
  const p = db.prepare("SELECT * FROM products WHERE product_id = ?").get(String(id));
  return p ? productRow(p) : null;
}

function summary(db) {
  const totals = db.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_cents), 0) AS revenue,
    COALESCE(SUM(subtotal_cents), 0) AS product_revenue, COALESCE(SUM(discount_cents), 0) AS discounts FROM orders`).get();
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of db.prepare("SELECT status, COUNT(*) AS n FROM orders GROUP BY status").all()) byStatus[r.status] = r.n;
  const lowStock = db.prepare("SELECT * FROM products WHERE stock_count <= ? ORDER BY stock_count, title").all(LOW_STOCK).map(productRow);
  return {
    revenue: totals.revenue / 100,
    product_revenue: totals.product_revenue / 100,
    discount_total: totals.discounts / 100,
    order_count: totals.orders,
    average_order: totals.orders ? Math.round(totals.revenue / totals.orders) / 100 : 0,
    orders_by_status: byStatus,
    low_stock_threshold: LOW_STOCK,
    low_stock: lowStock,
    out_of_stock_count: lowStock.filter((p) => p.stock_count === 0).length
  };
}

function listOrders(db, { status } = {}) {
  const where = STATUSES.includes(status) ? "WHERE o.status = ?" : "";
  const rows = db.prepare(`
    SELECT o.*, u.name AS customer_name, u.email AS customer_email
    FROM orders o JOIN users u ON u.id = o.user_id
    ${where}
    ORDER BY o.created_at DESC LIMIT 500`).all(...(where ? [status] : []));
  const items = db.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY rowid");
  return rows.map((r) => ({
    ...shape(r, items.all(r.id)),
    customer: { name: r.customer_name, email: r.customer_email }
  }));
}

function audit(db, admin, action, target, detail) {
  db.prepare("INSERT INTO admin_audit (admin_id, action, target, detail, at) VALUES (?, ?, ?, ?, ?)")
    .run(admin.id, action, target, JSON.stringify(detail), new Date().toISOString());
}

function setOrderStatus(db, admin, orderId, status) {
  if (!STATUSES.includes(status)) throw new AdminError(400, "Status must be processing, shipped or delivered.");
  return transaction(db, () => {
    const row = db.prepare("SELECT id, status FROM orders WHERE id = ?").get(String(orderId));
    if (!row) throw new AdminError(404, "Order not found.");
    if (row.status !== status) {
      db.prepare("UPDATE orders SET status = ?, status_updated_at = ? WHERE id = ?").run(status, new Date().toISOString(), row.id);
      audit(db, admin, "order.status", row.id, { from: row.status, to: status });
    }
    return { id: row.id, status };
  });
}

// Accepts { price } in dollars and/or { stock_count }. Validates both before changing anything.
function updateProduct(db, admin, productId, body) {
  body = body && typeof body === "object" ? body : {};
  const fields = {};
  const changes = {};

  if ("price" in body) {
    const price = Number(body.price);
    const cents = Math.round(price * 100);
    if (typeof body.price === "boolean" || body.price === "" || body.price === null || !Number.isFinite(price) || price < 0) fields.price = "Enter a price of 0 or more.";
    else if (Math.abs(price * 100 - cents) > 1e-6) fields.price = "Use at most two decimal places.";
    else if (cents > MAX_PRICE_CENTS) fields.price = "Price is too high.";
    else changes.price_cents = cents;
  }
  if ("stock_count" in body) {
    const n = body.stock_count;
    if (!Number.isInteger(n) || n < 0) fields.stock_count = "Enter a whole number of 0 or more.";
    else if (n > MAX_STOCK) fields.stock_count = "Stock is too high.";
    else changes.stock_count = n;
  }
  if (Object.keys(fields).length) throw new AdminError(400, "Check the highlighted fields.", fields);
  if (!Object.keys(changes).length) throw new AdminError(400, "Nothing to update.");

  return transaction(db, () => {
    const before = db.prepare("SELECT * FROM products WHERE product_id = ?").get(String(productId));
    if (!before) throw new AdminError(404, "Product not found.");
    const next = { price_cents: before.price_cents, stock_count: before.stock_count, ...changes };
    db.prepare("UPDATE products SET price_cents = ?, stock_count = ?, updated_at = ? WHERE product_id = ?")
      .run(next.price_cents, next.stock_count, new Date().toISOString(), before.product_id);
    audit(db, admin, "product.update", before.product_id, {
      from: { price: before.price_cents / 100, stock_count: before.stock_count },
      to: { price: next.price_cents / 100, stock_count: next.stock_count }
    });
    return getProduct(db, before.product_id);
  });
}

module.exports = { AdminError, LOW_STOCK, listProducts, getProduct, summary, listOrders, setOrderStatus, updateProduct, productRow };
