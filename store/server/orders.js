// Orders. Two rules hold everywhere in this file:
//  1. Prices, shipping, discounts and totals are computed here from the database. The client
//     only sends product IDs, quantities, an address and an optional promo code, never amounts.
//  2. Every read is scoped by the signed-in user's id (WHERE user_id = ?). There is no
//     function that fetches an order by id alone.
//
// An order is made in two steps:
//  - quote(): checks the bag, address, shipping method and promo code and prices everything.
//    Nothing is written. Checkout stores the quote with the payment session (payments.js).
//  - placeOrder(): writes the order and takes the items out of stock, in one transaction.
//    Payments call it only after Stripe confirms the payment (the webhook), with the quote
//    the customer paid for.
const crypto = require("crypto");
const { transaction } = require("./db");
const { EMAIL_RE, normalizeEmail } = require("./auth");
const discounts = require("./discounts");

const FREE_SHIPPING_CENTS = 15000;
const SHIPPING = {
  standard: { label: "Standard", detail: "3–5 business days", cents: (sub) => (sub >= FREE_SHIPPING_CENTS ? 0 : 1200) },
  express: { label: "Express", detail: "1–2 business days", cents: () => 2800 }
};
const COUNTRIES = ["US", "CA", "GB", "AU", "AE", "PT", "JP"];
const NO_POSTAL_CODES = ["AE"];
const MAX_LINES = 50;
const STATUSES = ["processing", "shipped", "delivered"];

// Crockford base32: no I, L, O or U, so numbers are easy to read out over the phone.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function randomCode(len) {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] & 31];
  return out;
}
const newOrderNumber = () => "ATL-" + randomCode(8);
const newTrackingNumber = () => "AT" + randomCode(14);

function str(v, max) {
  const s = String(v == null ? "" : v).trim();
  return s.length > max ? null : s;
}

function validateShipTo(raw) {
  const errors = {};
  const src = raw && typeof raw === "object" ? raw : {};
  const v = {
    email: normalizeEmail(src.email),
    phone: str(src.phone, 40),
    firstName: str(src.firstName, 100),
    lastName: str(src.lastName, 100),
    address1: str(src.address1, 200),
    address2: str(src.address2, 200),
    city: str(src.city, 100),
    region: str(src.region, 100),
    postalCode: str(src.postalCode, 20),
    country: str(src.country, 2)
  };
  for (const k of Object.keys(v)) if (v[k] === null) errors[k] = "Too long.";
  if (!v.email || !EMAIL_RE.test(v.email) || v.email.length > 254) errors.email = "Enter a valid email address.";
  for (const k of ["firstName", "lastName", "address1", "city"]) if (!v[k]) errors[k] = "Required.";
  if (!COUNTRIES.includes(v.country)) errors.country = "We don't ship there yet.";
  if (!NO_POSTAL_CODES.includes(v.country) && !v.postalCode) errors.postalCode = "Required.";
  return { errors, values: v };
}

class OrderError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

// Validates and prices an order without writing anything. Throws OrderError.
function quote(db, user, body) {
  if (!user) throw new OrderError(401, "Sign in to place an order.");
  body = body && typeof body === "object" ? body : {};

  // Items: merge duplicates, check each against the products table and its stock.
  if (!Array.isArray(body.items) || !body.items.length) throw new OrderError(400, "Your bag is empty.");
  if (body.items.length > MAX_LINES) throw new OrderError(400, "Too many items.");
  const qtyById = new Map();
  for (const it of body.items) {
    const id = it && typeof it.product_id === "string" ? it.product_id : null;
    const qty = it && Number.isInteger(it.qty) ? it.qty : NaN;
    if (!id || !(qty > 0)) throw new OrderError(400, "Invalid item in bag.");
    qtyById.set(id, (qtyById.get(id) || 0) + qty);
  }

  const { errors, values: ship } = validateShipTo(body.shipTo);
  if (Object.keys(errors).length) throw new OrderError(400, "Check your shipping details.", errors);

  const method = SHIPPING[body.shippingMethod] ? body.shippingMethod : null;
  if (!method) throw new OrderError(400, "Choose a shipping method.");

  const getProduct = db.prepare("SELECT product_id, title, image, price_cents, stock_count FROM products WHERE product_id = ?");
  const lines = [];
  for (const [id, qty] of qtyById) {
    const p = getProduct.get(id);
    if (!p) throw new OrderError(400, "A product in your bag is no longer available.");
    if (qty > p.stock_count) {
      throw new OrderError(409, p.stock_count === 0 ? `${p.title} is sold out.` : `Only ${p.stock_count} of ${p.title} available.`);
    }
    lines.push({ product_id: id, title: p.title, image: p.image, unit_price_cents: p.price_cents, qty, line_total_cents: p.price_cents * qty });
  }
  const subtotal = lines.reduce((n, l) => n + l.line_total_cents, 0);
  // Free standard shipping is based on the product subtotal before any promo code.
  const shippingCents = SHIPPING[method].cents(subtotal);

  // Promo code: any problem stops checkout rather than charging more silently.
  let discount = { code: null, cents: 0 };
  if (body.discountCode != null && String(body.discountCode).trim() !== "") {
    try {
      discount = discounts.resolve(db, body.discountCode, subtotal, user.id);
    } catch (err) {
      if (!(err instanceof discounts.DiscountError)) throw err;
      throw new OrderError(409, err.message, { promo: err.message, promo_reason: err.reason });
    }
  }
  return {
    ship, method, lines,
    shipping: { label: SHIPPING[method].label, detail: SHIPPING[method].detail, cents: shippingCents },
    subtotal_cents: subtotal,
    discount: { code: discount.code, cents: discount.cents },
    total_cents: subtotal - discount.cents + shippingCents
  };
}

// Writes an order from a quote and takes the items out of stock. Runs inside the caller's
// transaction. `payment` records how it was paid: { provider, reference, payment_intent }.
function insertOrder(db, userId, q, payment) {
  const order = { id: crypto.randomUUID(), user_id: userId, status: "processing", created_at: new Date().toISOString() };
  const ship = q.ship;
  const insert = db.prepare(`
    INSERT INTO orders (id, user_id, order_number, tracking_number, status, email, phone,
      ship_first_name, ship_last_name, ship_address1, ship_address2, ship_city, ship_region,
      ship_postal_code, ship_country, shipping_method, shipping_cents, subtotal_cents, discount_code, discount_cents,
      total_cents, created_at, payment_provider, payment_reference, payment_intent)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  // Order and tracking numbers are random; retry in the (very unlikely) event of a collision.
  for (let attempt = 0; ; attempt++) {
    order.order_number = newOrderNumber();
    order.tracking_number = newTrackingNumber();
    try {
      insert.run(order.id, userId, order.order_number, order.tracking_number, order.status, ship.email, ship.phone || null,
        ship.firstName, ship.lastName, ship.address1, ship.address2 || null, ship.city, ship.region || null,
        ship.postalCode || null, ship.country, q.method, q.shipping.cents, q.subtotal_cents, q.discount.code, q.discount.cents,
        q.total_cents, order.created_at,
        payment ? payment.provider : null, payment ? payment.reference : null, payment ? payment.payment_intent || null : null);
      break;
    } catch (err) {
      if (!/UNIQUE/.test(err.message) || attempt >= 4 || /payment_reference/.test(err.message)) throw err;
    }
  }

  const insertItem = db.prepare(`INSERT INTO order_items (order_id, product_id, title, image, unit_price_cents, qty, line_total_cents)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const l of q.lines) insertItem.run(order.id, l.product_id, l.title, l.image, l.unit_price_cents, l.qty, l.line_total_cents);

  // Take the items out of stock. The WHERE clause re-checks stock inside the transaction,
  // so two customers can't both buy the last one.
  const take = db.prepare("UPDATE products SET stock_count = stock_count - ?, updated_at = ? WHERE product_id = ? AND stock_count >= ?");
  for (const l of q.lines) {
    if (take.run(l.qty, order.created_at, l.product_id, l.qty).changes !== 1) {
      throw new OrderError(409, `${l.title} just sold out.`);
    }
  }
  return getOrder(db, userId, order.id);
}

// Places an order from a quote the customer has already paid for.
function placeOrder(db, userId, q, payment) {
  return transaction(db, () => insertOrder(db, userId, q, payment));
}

// Quote and place in one step, with no payment. Only reachable when the server is started
// with unpaidOrders (the test suite); the storefront always goes through payments.
function createUnpaidOrder(db, user, body) {
  return transaction(db, () => insertOrder(db, user.id, quote(db, user, body), null));
}

function shape(row, items) {
  return {
    id: row.id,
    order_number: row.order_number,
    tracking_number: row.tracking_number,
    status: row.status,
    status_updated_at: row.status_updated_at || null,
    created_at: row.created_at,
    email: row.email,
    phone: row.phone,
    ship_to: {
      firstName: row.ship_first_name, lastName: row.ship_last_name,
      address1: row.ship_address1, address2: row.ship_address2,
      city: row.ship_city, region: row.ship_region, postalCode: row.ship_postal_code, country: row.ship_country
    },
    shipping: { method: row.shipping_method, label: SHIPPING[row.shipping_method].label, detail: SHIPPING[row.shipping_method].detail, price: row.shipping_cents / 100 },
    subtotal: row.subtotal_cents / 100,
    discount: row.discount_code ? { code: row.discount_code, amount: (row.discount_cents || 0) / 100 } : null,
    total: row.total_cents / 100,
    payment: row.payment_provider ? { provider: row.payment_provider, reference: row.payment_reference, payment_intent: row.payment_intent } : null,
    items: items.map((i) => ({
      product_id: i.product_id, title: i.title, image: i.image,
      unit_price: i.unit_price_cents / 100, qty: i.qty, line_total: i.line_total_cents / 100
    }))
  };
}

// Owner-scoped reads. user_id is always part of the WHERE clause.
function getOrder(db, userId, orderId) {
  const row = db.prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?").get(String(orderId), userId);
  if (!row) return null;
  const items = db.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY rowid").all(row.id);
  return shape(row, items);
}

function listOrders(db, userId) {
  const rows = db.prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 200").all(userId);
  if (!rows.length) return [];
  // Items are fetched only for this user's order ids, joined back through orders.user_id as a second guard.
  const items = db.prepare(`
    SELECT oi.* FROM order_items oi JOIN orders o ON o.id = oi.order_id
    WHERE o.user_id = ? ORDER BY oi.rowid`).all(userId);
  const byOrder = new Map(rows.map((r) => [r.id, []]));
  for (const i of items) if (byOrder.has(i.order_id)) byOrder.get(i.order_id).push(i);
  return rows.map((r) => shape(r, byOrder.get(r.id)));
}

module.exports = { quote, insertOrder, placeOrder, createUnpaidOrder, getOrder, listOrders, shape, OrderError, STATUSES, SHIPPING };
