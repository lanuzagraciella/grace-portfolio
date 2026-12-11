// Promo codes: lookup for shoppers, the discount maths used at checkout, and admin management.
// The server is the only place a discount is decided: the browser only ever sends a code.
const crypto = require("crypto");
const { transaction } = require("./db");

const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;
const MAX_CENTS = 100000 * 100;

class DiscountError extends Error {
  // reason: empty | unknown | inactive | minimum, for shoppers; fields for admin form errors.
  constructor(status, message, reason, fields) { super(message); this.status = status; this.reason = reason; this.fields = fields; }
}

const normalizeCode = (v) => String(v == null ? "" : v).trim().toUpperCase();

function money(cents) {
  return "$" + (cents % 100 === 0 ? (cents / 100).toLocaleString("en-US") : (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}
function label(row) {
  const off = row.kind === "percent" ? `${row.percent_off}% off` : `${money(row.amount_off_cents)} off`;
  return row.min_subtotal_cents ? `${off} orders of ${money(row.min_subtotal_cents)} or more` : off;
}

// What a shopper's browser needs to show the discount and recalculate it as the bag changes.
function publicRule(row) {
  return {
    code: row.code,
    kind: row.kind,
    percent_off: row.kind === "percent" ? row.percent_off : null,
    amount_off: row.kind === "fixed" ? row.amount_off_cents / 100 : null,
    min_subtotal: row.min_subtotal_cents / 100,
    label: label(row)
  };
}

// Discount on the product subtotal, in cents. Shipping is never discounted.
// Percentages round to the nearest cent; fixed amounts never exceed the subtotal.
function amountFor(row, subtotalCents) {
  if (subtotalCents < row.min_subtotal_cents) return 0;
  if (row.kind === "percent") return Math.round((subtotalCents * row.percent_off) / 100);
  return Math.min(row.amount_off_cents, subtotalCents);
}

// Finds an active code, or throws a DiscountError with a message a shopper can act on.
function lookup(db, rawCode) {
  const code = normalizeCode(rawCode);
  if (!code) throw new DiscountError(400, "Enter a promo code.", "empty");
  const row = code.length <= 32 ? db.prepare("SELECT * FROM discounts WHERE code = ?").get(code) : null;
  if (!row) throw new DiscountError(404, `“${code.slice(0, 32)}” isn't a valid promo code. Check the spelling and try again.`, "unknown");
  if (!row.active) throw new DiscountError(422, `“${row.code}” is no longer active.`, "inactive");
  return row;
}

// Used when an order is placed: the code must be active and the bag must meet its minimum.
function resolve(db, rawCode, subtotalCents) {
  const row = lookup(db, rawCode);
  const amount = amountFor(row, subtotalCents);
  if (!amount) {
    throw new DiscountError(422, `“${row.code}” applies to orders of ${money(row.min_subtotal_cents)} or more.`, "minimum");
  }
  return { code: row.code, cents: amount };
}

// ---- Admin -----------------------------------------------------------------------------
function adminRow(row) {
  return {
    id: row.id,
    ...publicRule(row),
    active: !!row.active,
    created_at: row.created_at,
    updated_at: row.updated_at || null,
    uses: row.uses || 0,
    total_discount: (row.total_discount_cents || 0) / 100
  };
}

function list(db) {
  return db.prepare(`
    SELECT d.*, COUNT(o.id) AS uses, COALESCE(SUM(o.discount_cents), 0) AS total_discount_cents
    FROM discounts d LEFT JOIN orders o ON o.discount_code = d.code COLLATE NOCASE
    GROUP BY d.id
    ORDER BY d.active DESC, d.created_at DESC`).all().map(adminRow);
}
function get(db, id) {
  return list(db).find((d) => d.id === id) || null;
}

// Dollars in, cents out. Returns null when the value isn't a usable amount.
function toCents(v) {
  if (typeof v === "boolean" || v === "" || v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  const cents = Math.round(n * 100);
  return Math.abs(n * 100 - cents) > 1e-6 ? null : cents;
}

function audit(db, admin, action, target, detail) {
  db.prepare("INSERT INTO admin_audit (admin_id, action, target, detail, at) VALUES (?, ?, ?, ?, ?)")
    .run(admin.id, action, target, JSON.stringify(detail), new Date().toISOString());
}

// body: { code, kind: "percent" | "fixed", value, min_subtotal?, active? }
// value is a whole percentage for percent codes, and dollars for fixed ones.
function create(db, admin, body) {
  body = body && typeof body === "object" ? body : {};
  const fields = {};
  const code = normalizeCode(body.code);
  if (!code) fields.code = "Enter a code.";
  else if (!CODE_RE.test(code)) fields.code = "Use 3–32 letters, numbers, hyphens or underscores, starting with a letter or number.";

  const kind = body.kind === "percent" || body.kind === "fixed" ? body.kind : null;
  if (!kind) fields.kind = "Choose percentage or fixed amount.";

  let percent = null, amountCents = null;
  if (kind === "percent") {
    const n = Number(body.value);
    if (body.value === "" || body.value == null || !Number.isInteger(n) || n < 1 || n > 100) fields.value = "Enter a whole percentage from 1 to 100.";
    else percent = n;
  } else if (kind === "fixed") {
    const c = toCents(body.value);
    if (c === null || c === 0) fields.value = "Enter an amount above 0, with at most two decimal places.";
    else if (c > MAX_CENTS) fields.value = "That amount is too high.";
    else amountCents = c;
  }

  let minCents = 0;
  if (body.min_subtotal !== undefined && body.min_subtotal !== "" && body.min_subtotal !== null) {
    const c = toCents(body.min_subtotal);
    if (c === null) fields.min_subtotal = "Enter 0 or more, with at most two decimal places.";
    else if (c > MAX_CENTS) fields.min_subtotal = "That amount is too high.";
    else minCents = c;
  }
  const active = body.active === undefined ? true : body.active === true;
  if (body.active !== undefined && typeof body.active !== "boolean") fields.active = "Active must be true or false.";

  if (Object.keys(fields).length) throw new DiscountError(400, "Check the highlighted fields.", null, fields);

  return transaction(db, () => {
    if (db.prepare("SELECT 1 FROM discounts WHERE code = ?").get(code)) {
      throw new DiscountError(409, "That code already exists.", null, { code: "That code already exists. Activate it from the list instead." });
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO discounts (id, code, kind, percent_off, amount_off_cents, min_subtotal_cents, active, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, code, kind, percent, amountCents, minCents, active ? 1 : 0, admin.id, now);
    audit(db, admin, "discount.create", id, { code, kind, percent_off: percent, amount_off_cents: amountCents, min_subtotal_cents: minCents, active });
    return get(db, id);
  });
}

function setActive(db, admin, id, active) {
  if (typeof active !== "boolean") throw new DiscountError(400, "Active must be true or false.");
  return transaction(db, () => {
    const row = db.prepare("SELECT * FROM discounts WHERE id = ?").get(String(id));
    if (!row) throw new DiscountError(404, "Promo code not found.");
    if (!!row.active !== active) {
      db.prepare("UPDATE discounts SET active = ?, updated_at = ? WHERE id = ?").run(active ? 1 : 0, new Date().toISOString(), row.id);
      audit(db, admin, active ? "discount.activate" : "discount.deactivate", row.id, { code: row.code });
    }
    return get(db, row.id);
  });
}

module.exports = { DiscountError, normalizeCode, publicRule, amountFor, lookup, resolve, list, create, setActive, CODE_RE };
