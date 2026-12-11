// Payments: Stripe Checkout Sessions (ui_mode "elements") with the Payment Element.
//
// Flow
//  1. Review step: the browser asks for a payment session (POST /api/checkout/sessions). The
//     server prices the bag (orders.quote), creates a Stripe Checkout Session for exactly that
//     amount, and stores the quote in checkout_sessions. No order exists yet.
//  2. The browser mounts Stripe's Payment Element and confirms the payment with Stripe.js.
//     Card details go from the browser straight to Stripe; they never reach this server.
//  3. Stripe calls the webhook (POST /api/stripe/webhook) with checkout.session.completed. The
//     server checks the signature, matches the session to the stored quote and the customer,
//     and only then writes the order (orders.placeOrder) and takes the items out of stock.
//  4. The browser polls GET /api/checkout/sessions/:id until the order appears.
//
// Modes
//  - "stripe": STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY and STRIPE_WEBHOOK_SECRET are set.
//  - "demo":   no keys. A stand-in for Stripe so the whole flow can be tried before keys exist:
//              the review step shows a clearly labelled test form, and on "payment" this server
//              sends itself a signed checkout.session.completed event through the same webhook
//              endpoint, so orders are still only written by the webhook.
const crypto = require("crypto");
const http = require("http");
const { transaction } = require("./db");
const orders = require("./orders");

const STRIPE_API_VERSION = "2026-11-18.endive";
const SIGNATURE_TOLERANCE_S = 300; // Stripe's libraries default to 5 minutes
const SESSION_TTL_S = 31 * 60;     // Stripe's minimum expires_at is 30 minutes from now
const MIN_CHARGE_CENTS = 50;       // Stripe's minimum for USD

class PaymentError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

// ---- Configuration -------------------------------------------------------------------
function loadConfig(overrides = {}, env = process.env) {
  const c = {
    secretKey: env.STRIPE_SECRET_KEY || "",
    publishableKey: env.STRIPE_PUBLISHABLE_KEY || "",
    webhookSecret: env.STRIPE_WEBHOOK_SECRET || "",
    apiBase: env.STRIPE_API_BASE || "https://api.stripe.com",
    allowLive: env.STRIPE_ALLOW_LIVE === "1",
    demoWebhookDelayMs: 1200,
    ...overrides
  };
  c.apiBase = c.apiBase.replace(/\/+$/, "");
  const anyKey = c.secretKey || c.publishableKey;
  if (!anyKey) {
    c.mode = "demo";
    // A fresh secret each run: demo events are signed and verified exactly like Stripe's.
    c.webhookSecret = "whsec_demo_" + crypto.randomBytes(24).toString("hex");
    return c;
  }
  c.mode = "stripe";
  const missing = ["secretKey", "publishableKey", "webhookSecret"].filter((k) => !c[k]);
  if (missing.length) {
    const names = { secretKey: "STRIPE_SECRET_KEY", publishableKey: "STRIPE_PUBLISHABLE_KEY", webhookSecret: "STRIPE_WEBHOOK_SECRET" };
    throw new Error("Stripe is partly configured. Also set: " + missing.map((k) => names[k]).join(", ") +
      ". For local testing, `stripe listen --forward-to localhost:3000/api/stripe/webhook` prints the webhook secret.");
  }
  const live = /^(sk|rk)_live_/.test(c.secretKey) || /^pk_live_/.test(c.publishableKey);
  if (live && !c.allowLive) throw new Error("Live Stripe keys are refused. Use test keys (sk_test_..., pk_test_...), or set STRIPE_ALLOW_LIVE=1 when you really mean to take payments.");
  return c;
}

// ---- Stripe API (form-encoded, no SDK) -------------------------------------------------
function encodeForm(value, prefix, out = []) {
  if (value === undefined || value === null) return out;
  if (Array.isArray(value)) value.forEach((v, i) => encodeForm(v, `${prefix}[${i}]`, out));
  else if (typeof value === "object") for (const k of Object.keys(value)) encodeForm(value[k], prefix ? `${prefix}[${k}]` : k, out);
  else out.push(encodeURIComponent(prefix) + "=" + encodeURIComponent(String(value)));
  return out;
}

async function stripe(cfg, method, path, params, idempotencyKey) {
  const body = params ? encodeForm(params).join("&") : undefined;
  let res, data;
  try {
    res = await fetch(cfg.apiBase + path, {
      method,
      headers: {
        Authorization: "Bearer " + cfg.secretKey,
        "Stripe-Version": STRIPE_API_VERSION,
        ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {})
      },
      body,
      signal: AbortSignal.timeout(20000)
    });
    data = await res.json().catch(() => ({}));
  } catch (err) {
    console.error("Stripe request failed:", method, path, err.message);
    throw new PaymentError(502, "We couldn't reach the payment service. Please try again in a moment.");
  }
  if (!res.ok) {
    const msg = data && data.error && data.error.message;
    console.error("Stripe error:", method, path, res.status, msg);
    throw new PaymentError(502, "The payment service couldn't start checkout. Please try again.", { stripe: msg });
  }
  return data;
}

// ---- Webhook signatures ------------------------------------------------------------------
// Stripe-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.rawBody">[,v1=...][,v0=...]
function signPayload(rawBody, secret, t = Math.floor(Date.now() / 1000)) {
  const sig = crypto.createHmac("sha256", secret).update(t + ".").update(rawBody).digest("hex");
  return `t=${t},v1=${sig}`;
}

function verifySignature(rawBody, header, secret, now = Date.now()) {
  if (!header || !secret) return false;
  let t = null;
  const v1 = [];
  for (const part of String(header).split(",")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === "t") t = v;
    else if (k === "v1") v1.push(v); // other schemes (v0) and debug entries are ignored
  }
  if (!t || !/^\d{1,12}$/.test(t) || !v1.length) return false;
  const expected = crypto.createHmac("sha256", secret).update(t + ".").update(rawBody).digest();
  const match = v1.some((s) => /^[0-9a-f]{64}$/i.test(s) && crypto.timingSafeEqual(Buffer.from(s, "hex"), expected));
  return match && Math.abs(now / 1000 - Number(t)) <= SIGNATURE_TOLERANCE_S;
}

// ---- Checkout sessions ---------------------------------------------------------------------
function rowFor(db, id) { return db.prepare("SELECT * FROM checkout_sessions WHERE id = ?").get(String(id)); }

function publicSession(db, row) {
  const order = row.order_id ? orders.getOrder(db, row.user_id, row.order_id) : null;
  return { id: row.id, provider: row.provider, status: row.status, amount_total: row.amount_total_cents / 100, failure: row.failure || null, order };
}

// Prices the bag and opens a payment session for exactly that amount.
async function startCheckout(db, cfg, user, body, origin) {
  const q = orders.quote(db, user, body); // throws OrderError
  if (q.total_cents < MIN_CHARGE_CENTS) throw new PaymentError(400, "The order total is below the minimum card payment of $0.50.");

  let id, clientSecret;
  if (cfg.mode === "stripe") {
    const key = crypto.randomUUID(); // one idempotency key per checkout attempt
    // A promo code becomes a one-off Stripe coupon for exactly the discount this server worked out.
    let coupon = null;
    if (q.discount.cents > 0) {
      coupon = await stripe(cfg, "POST", "/v1/coupons", {
        amount_off: q.discount.cents, currency: "usd", duration: "once", max_redemptions: 1,
        name: q.discount.code.slice(0, 40), metadata: { promo_code: q.discount.code }
      }, key + "-coupon");
    }
    const session = await stripe(cfg, "POST", "/v1/checkout/sessions", {
      ui_mode: "elements",
      mode: "payment",
      currency: "usd",
      customer_email: q.ship.email,
      client_reference_id: user.id,
      line_items: q.lines.map((l) => ({
        quantity: l.qty,
        price_data: { currency: "usd", unit_amount: l.unit_price_cents, product_data: { name: l.title, metadata: { product_id: l.product_id } } }
      })),
      shipping_options: [{
        shipping_rate_data: {
          type: "fixed_amount", display_name: `${q.shipping.label} shipping`,
          fixed_amount: { amount: q.shipping.cents, currency: "usd" }
        }
      }],
      discounts: coupon ? [{ coupon: coupon.id }] : undefined,
      return_url: origin + "/checkout.html?session_id={CHECKOUT_SESSION_ID}#processing",
      expires_at: Math.floor(Date.now() / 1000) + SESSION_TTL_S,
      metadata: { user_id: user.id, store: "halden" },
      payment_intent_data: { metadata: { user_id: user.id } }
    }, key + "-session");
    // Belt and braces: Stripe must be charging exactly what this server priced.
    if (session.amount_total !== q.total_cents) {
      console.error("Checkout total mismatch", session.id, session.amount_total, q.total_cents);
      await stripe(cfg, "POST", `/v1/checkout/sessions/${encodeURIComponent(session.id)}/expire`).catch(() => {});
      throw new PaymentError(502, "The payment total didn't match your order. Please try again.");
    }
    id = session.id;
    clientSecret = session.client_secret;
  } else {
    id = "cs_demo_" + crypto.randomBytes(18).toString("hex");
    clientSecret = id + "_secret_" + crypto.randomBytes(12).toString("hex");
  }

  const now = new Date().toISOString();
  transaction(db, () => {
    // Earlier unpaid attempts by this customer are superseded by this one.
    db.prepare("UPDATE checkout_sessions SET status = 'expired', updated_at = ? WHERE user_id = ? AND status = 'open'").run(now, user.id);
    db.prepare(`INSERT INTO checkout_sessions (id, user_id, provider, status, quote, amount_total_cents, created_at)
      VALUES (?, ?, ?, 'open', ?, ?, ?)`).run(id, user.id, cfg.mode, JSON.stringify(q), q.total_cents, now);
  });

  return {
    id, client_secret: clientSecret, provider: cfg.mode,
    publishable_key: cfg.mode === "stripe" ? cfg.publishableKey : null,
    amount_total: q.total_cents / 100,
    currency: "usd"
  };
}

// The customer's own view of a checkout attempt (404 for anyone else's).
function sessionStatus(db, user, id) {
  const row = rowFor(db, id);
  if (!row || row.user_id !== user.id) return null;
  return publicSession(db, row);
}

// ---- Webhook events ----------------------------------------------------------------------------
// Returns a short description of what happened, for logs and tests. Unknown events are ignored.
async function handleEvent(db, cfg, event, onStockChange) {
  const obj = event && event.data && event.data.object;
  if (!obj || obj.object !== "checkout.session") return { handled: false };
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      if (obj.payment_status !== "paid") return { handled: true, result: "awaiting_payment" };
      return fulfil(db, cfg, obj, onStockChange);
    case "checkout.session.async_payment_failed":
      return markOpenAs(db, obj.id, "failed", "Your payment didn't go through. You haven't been charged.");
    case "checkout.session.expired":
      return markOpenAs(db, obj.id, "expired", null);
    default:
      return { handled: false };
  }
}

function markOpenAs(db, id, status, failure) {
  const r = db.prepare("UPDATE checkout_sessions SET status = ?, failure = ?, updated_at = ? WHERE id = ? AND status = 'open'")
    .run(status, failure, new Date().toISOString(), String(id));
  return { handled: true, result: r.changes ? status : "unchanged" };
}

async function fulfil(db, cfg, obj, onStockChange) {
  const row = rowFor(db, obj.id);
  if (!row) return { handled: true, result: "unknown_session" };
  if (row.order_id) return { handled: true, result: "duplicate", order_id: row.order_id }; // Stripe can deliver twice

  // The paid session must be the one this server priced, for the customer it was priced for.
  const problems = [];
  if (obj.amount_total !== row.amount_total_cents) problems.push("amount");
  if (String(obj.currency).toLowerCase() !== "usd") problems.push("currency");
  if (obj.client_reference_id !== row.user_id) problems.push("customer");
  if (problems.length) {
    console.error("Paid session does not match its quote:", obj.id, problems.join(", "));
    db.prepare("UPDATE checkout_sessions SET status = 'failed', failure = ?, updated_at = ? WHERE id = ?")
      .run("We couldn't match your payment to your order. Contact us and we'll sort it out.", new Date().toISOString(), row.id);
    return { handled: true, result: "mismatch", problems };
  }

  const q = JSON.parse(row.quote);
  const paymentIntent = typeof obj.payment_intent === "string" ? obj.payment_intent : obj.payment_intent && obj.payment_intent.id;
  try {
    const order = transaction(db, () => {
      // Re-read inside the transaction so two deliveries of the same event can't both write.
      const fresh = rowFor(db, row.id);
      if (fresh.order_id) return null;
      const placed = orders.insertOrder(db, row.user_id, q, { provider: row.provider, reference: row.id, payment_intent: paymentIntent || null });
      db.prepare("UPDATE checkout_sessions SET status = 'paid', order_id = ?, failure = NULL, updated_at = ? WHERE id = ?")
        .run(placed.id, new Date().toISOString(), row.id);
      return placed;
    });
    if (!order) return { handled: true, result: "duplicate" };
    if (onStockChange) onStockChange(order.items.map((i) => i.product_id));
    return { handled: true, result: "order_created", order_id: order.id };
  } catch (err) {
    if (!(err instanceof orders.OrderError)) throw err;
    // Paid, but something sold out in the meantime: refund in full rather than keep money for
    // an order we can't fill.
    let refunded = false;
    if (row.provider === "stripe" && paymentIntent) {
      try {
        await stripe(cfg, "POST", "/v1/refunds", { payment_intent: paymentIntent, reason: "requested_by_customer", metadata: { checkout_session: row.id } }, "refund-" + row.id);
        refunded = true;
      } catch (e) { console.error("Refund failed for", row.id, e.message); }
    } else if (row.provider === "demo") refunded = true;
    db.prepare("UPDATE checkout_sessions SET status = 'failed', failure = ?, updated_at = ? WHERE id = ?").run(
      err.message + (refunded ? " Your payment has been refunded in full." : " We'll refund your payment in full."),
      new Date().toISOString(), row.id);
    return { handled: true, result: "refunded", reason: err.message };
  }
}

// ---- Demo mode: a stand-in for Stripe ------------------------------------------------------------
// The browser never sends card details here; it only says which test card outcome was chosen.
function demoConfirm(db, cfg, user, id, outcome, port) {
  if (cfg.mode !== "demo") throw new PaymentError(404, "Not found.");
  const row = rowFor(db, id);
  if (!row || row.user_id !== user.id) throw new PaymentError(404, "Payment session not found.");
  if (row.status !== "open") throw new PaymentError(409, row.status === "paid" ? "This order is already paid." : "This payment session has ended. Please review your order again.");
  if (outcome === "decline") throw new PaymentError(402, "Your card was declined. Try another card.", { code: "card_declined" });
  if (outcome !== "success") throw new PaymentError(400, "Choose a test card.");

  const event = {
    id: "evt_demo_" + crypto.randomBytes(12).toString("hex"),
    object: "event",
    api_version: STRIPE_API_VERSION,
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    type: "checkout.session.completed",
    data: {
      object: {
        id: row.id, object: "checkout.session", mode: "payment", status: "complete", payment_status: "paid",
        amount_total: row.amount_total_cents, currency: "usd", client_reference_id: row.user_id,
        payment_intent: "pi_demo_" + crypto.randomBytes(12).toString("hex"), metadata: { user_id: row.user_id, store: "halden" }
      }
    }
  };
  // Delivered over HTTP to this server's own webhook endpoint, after a short delay, as Stripe would.
  const raw = Buffer.from(JSON.stringify(event));
  setTimeout(() => {
    const req = http.request({ host: "127.0.0.1", port, path: "/api/stripe/webhook", method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Length": raw.length, "Stripe-Signature": signPayload(raw, cfg.webhookSecret) } },
    (res) => { res.resume(); if (res.statusCode !== 200) console.error("Demo webhook delivery got", res.statusCode); });
    req.on("error", (e) => console.error("Demo webhook delivery failed:", e.message));
    req.end(raw);
  }, cfg.demoWebhookDelayMs).unref();
  return { ok: true, status: "processing" };
}

module.exports = {
  STRIPE_API_VERSION, PaymentError, loadConfig, encodeForm, signPayload, verifySignature,
  startCheckout, sessionStatus, handleEvent, demoConfirm
};
