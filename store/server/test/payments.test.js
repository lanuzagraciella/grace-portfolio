// Payment tests: orders are written only by a signed webhook after payment.
// Covers demo mode (no keys) and Stripe mode against a local fake of the Stripe API.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const { createServer } = require("../server");
const payments = require("../payments");

const SHIP = { email: "pay@example.com", firstName: "Pia", lastName: "Ray", address1: "9 Rue St", city: "Austin", postalCode: "78701", country: "US" };
const servers = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function start(opts) {
  const server = createServer({ dbFile: ":memory:", ...opts });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  servers.push(server);
  return { server, base: `http://127.0.0.1:${server.address().port}`, db: server.locals.db };
}
function client(base) {
  let cookie = "";
  return async function call(method, path, body, headers = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    return { status: res.status, body: text && (res.headers.get("content-type") || "").includes("json") ? JSON.parse(text) : text, headers: res.headers };
  };
}
async function customer(base, email) {
  const c = client(base);
  assert.equal((await c("POST", "/api/auth/signup", { name: "Pia Ray", email, password: "a long password" })).status, 201);
  return c;
}
const stockOf = (db, id) => db.prepare("SELECT stock_count FROM products WHERE product_id = ?").get(id).stock_count;
const checkoutBody = (items, extra = {}) => ({ items, shipTo: SHIP, shippingMethod: "standard", ...extra });
function addPromo(db, code, percent) {
  db.prepare("INSERT INTO discounts (id, code, kind, percent_off, active, created_at) VALUES (?, ?, 'percent', ?, 1, ?)")
    .run(crypto.randomUUID(), code, percent, new Date().toISOString());
}
async function waitFor(fn, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out");
    await sleep(25);
  }
}
async function postEvent(base, secret, event, { t } = {}) {
  const raw = JSON.stringify(event);
  return fetch(base + "/api/stripe/webhook", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8", "Stripe-Signature": payments.signPayload(Buffer.from(raw), secret, t) },
    body: raw
  });
}
const completed = (session, extra = {}) => ({
  id: "evt_" + crypto.randomBytes(6).toString("hex"), object: "event", type: "checkout.session.completed",
  data: { object: { object: "checkout.session", payment_status: "paid", status: "complete", currency: "usd", ...session, ...extra } }
});

// ---- A fake Stripe API: records requests and answers like Stripe would -------------------------
const stripeCalls = [];
let fakeStripe, fakeBase, sessionCount = 0, shortChange = 0;
const coupons = new Map();
function parseForm(s) { return Object.fromEntries(new URLSearchParams(s)); }

before(async () => {
  fakeStripe = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const form = parseForm(raw);
      stripeCalls.push({ method: req.method, path: req.url, form, headers: req.headers });
      const send = (o) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      if (req.url === "/v1/coupons") { const id = "co_" + coupons.size; coupons.set(id, Number(form.amount_off)); return send({ id, object: "coupon" }); }
      if (req.url === "/v1/checkout/sessions") {
        let total = 0;
        for (let i = 0; form[`line_items[${i}][quantity]`]; i++) total += form[`line_items[${i}][quantity]`] * form[`line_items[${i}][price_data][unit_amount]`];
        total += Number(form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"] || 0);
        if (form["discounts[0][coupon]"]) total -= coupons.get(form["discounts[0][coupon]"]);
        const id = "cs_test_" + ++sessionCount;
        return send({ id, object: "checkout.session", client_secret: id + "_secret_abc", amount_total: total - shortChange, currency: "usd" });
      }
      if (/^\/v1\/checkout\/sessions\/.+\/expire$/.test(req.url)) return send({ object: "checkout.session", status: "expired" });
      if (req.url === "/v1/refunds") return send({ id: "re_1", object: "refund", status: "succeeded" });
      res.writeHead(404, { "Content-Type": "application/json" }); res.end(JSON.stringify({ error: { message: "No such route" } }));
    });
  });
  await new Promise((r) => fakeStripe.listen(0, "127.0.0.1", r));
  fakeBase = `http://127.0.0.1:${fakeStripe.address().port}`;
});
after(async () => {
  for (const s of servers) { s.closeAllConnections(); await new Promise((r) => s.close(r)); }
  await new Promise((r) => fakeStripe.close(r));
});

// ---- Configuration ------------------------------------------------------------------------------
test("config: no keys means demo mode; partial or live keys are refused", () => {
  const empty = { STRIPE_SECRET_KEY: "", STRIPE_PUBLISHABLE_KEY: "", STRIPE_WEBHOOK_SECRET: "" };
  const demo = payments.loadConfig({}, empty);
  assert.equal(demo.mode, "demo");
  assert.match(demo.webhookSecret, /^whsec_demo_/);
  assert.throws(() => payments.loadConfig({}, { STRIPE_SECRET_KEY: "sk_test_1" }), /STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET/);
  assert.throws(() => payments.loadConfig({}, { STRIPE_SECRET_KEY: "sk_live_1", STRIPE_PUBLISHABLE_KEY: "pk_live_1", STRIPE_WEBHOOK_SECRET: "whsec_1" }), /Live Stripe keys/);
  assert.equal(payments.loadConfig({}, { STRIPE_SECRET_KEY: "sk_test_1", STRIPE_PUBLISHABLE_KEY: "pk_test_1", STRIPE_WEBHOOK_SECRET: "whsec_1" }).mode, "stripe");
});

test("signatures: valid, tampered, wrong secret, stale and malformed headers", () => {
  const raw = Buffer.from('{"a":1}');
  const good = payments.signPayload(raw, "whsec_x");
  assert.equal(payments.verifySignature(raw, good, "whsec_x"), true);
  assert.equal(payments.verifySignature(raw, good + ",v0=deadbeef,secret=whsec_debug", "whsec_x"), true); // extra entries ignored
  assert.equal(payments.verifySignature(Buffer.from('{"a":2}'), good, "whsec_x"), false);
  assert.equal(payments.verifySignature(raw, good, "whsec_y"), false);
  const stale = payments.signPayload(raw, "whsec_x", Math.floor(Date.now() / 1000) - 600);
  assert.equal(payments.verifySignature(raw, stale, "whsec_x"), false);
  for (const h of [undefined, "", "t=1", "v1=abc", "t=abc,v1=" + "0".repeat(64)]) assert.equal(payments.verifySignature(raw, h, "whsec_x"), false);
});

test("form encoding matches Stripe's nested parameter style", () => {
  const out = payments.encodeForm({ a: 1, line_items: [{ price_data: { unit_amount: 500 } }], skip: undefined }).join("&");
  assert.equal(decodeURIComponent(out), "a=1&line_items[0][price_data][unit_amount]=500");
});

// ---- Demo mode -----------------------------------------------------------------------------------
test("demo: no order until the webhook confirms payment; declines create nothing", async () => {
  const { base, db } = await start({ payments: { demoWebhookDelayMs: 0 } });
  const c = await customer(base, "demo1@example.com");
  addPromo(db, "SAVE10", 10);

  assert.deepEqual((await c("GET", "/api/payments/config")).body, { provider: "demo", publishable_key: null });
  assert.equal((await c("POST", "/api/orders", checkoutBody([{ product_id: "ATL-0002", qty: 1 }]))).status, 410, "no unpaid orders");
  assert.equal((await client(base)("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0002", qty: 1 }]))).status, 401);

  const stock = stockOf(db, "ATL-0002");
  const r = await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0002", qty: 2 }], { discountCode: "save10" }));
  assert.equal(r.status, 201);
  const s = r.body.session;
  assert.equal(s.provider, "demo");
  assert.match(s.id, /^cs_demo_/);
  assert.equal(s.amount_total, 92 * 2 * 0.9 + 0); // $184 subtotal → free standard shipping
  assert.equal((await c("GET", "/api/orders")).body.orders.length, 0, "nothing written yet");
  assert.equal(stockOf(db, "ATL-0002"), stock, "stock untouched before payment");

  // Another customer can't see or pay this session
  const other = await customer(base, "demo2@example.com");
  assert.equal((await other("GET", `/api/checkout/sessions/${s.id}`)).status, 404);
  assert.equal((await other("POST", `/api/checkout/sessions/${s.id}/demo-confirm`, { outcome: "success" })).status, 404);

  const declined = await c("POST", `/api/checkout/sessions/${s.id}/demo-confirm`, { outcome: "decline" });
  assert.equal(declined.status, 402);
  assert.match(declined.body.error, /declined/);
  await sleep(50);
  assert.equal((await c("GET", "/api/orders")).body.orders.length, 0);

  assert.equal((await c("POST", `/api/checkout/sessions/${s.id}/demo-confirm`, { outcome: "success" })).status, 202);
  const paid = await waitFor(async () => { const x = (await c("GET", `/api/checkout/sessions/${s.id}`)).body.session; return x.status === "paid" && x; });
  assert.equal(paid.order.total, 165.6);
  assert.deepEqual(paid.order.discount, { code: "SAVE10", amount: 18.4 });
  assert.equal(paid.order.payment.provider, "demo");
  assert.equal(paid.order.payment.reference, s.id);
  assert.equal(stockOf(db, "ATL-0002"), stock - 2);
  const list = (await c("GET", "/api/orders")).body.orders;
  assert.equal(list.length, 1);
  assert.equal(list[0].id, paid.order.id);
  assert.equal((await other("GET", "/api/orders")).body.orders.length, 0, "linked to the payer only");
  // Can't pay twice
  assert.equal((await c("POST", `/api/checkout/sessions/${s.id}/demo-confirm`, { outcome: "success" })).status, 409);
});

test("demo: a new checkout attempt supersedes the old one", async () => {
  const { base } = await start({ payments: { demoWebhookDelayMs: 0 } });
  const c = await customer(base, "demo3@example.com");
  const a = (await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0004", qty: 1 }]))).body.session;
  const b = (await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0004", qty: 2 }]))).body.session;
  assert.equal((await c("GET", `/api/checkout/sessions/${a.id}`)).body.session.status, "expired");
  assert.equal((await c("POST", `/api/checkout/sessions/${a.id}/demo-confirm`, { outcome: "success" })).status, 409);
  assert.equal((await c("GET", `/api/checkout/sessions/${b.id}`)).body.session.status, "open");
});

test("checkout session errors: invalid promo, sold out, bad address", async () => {
  const { base } = await start({ payments: { demoWebhookDelayMs: 0 } });
  const c = await customer(base, "demo4@example.com");
  const promo = await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0004", qty: 1 }], { discountCode: "NOPE" }));
  assert.equal(promo.status, 409);
  assert.ok(promo.body.fields.promo);
  assert.equal((await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0007", qty: 1 }]))).status, 409); // sold out
  assert.equal((await c("POST", "/api/checkout/sessions", { items: [{ product_id: "ATL-0004", qty: 1 }], shipTo: {}, shippingMethod: "standard" })).status, 400);
});

// ---- Webhook endpoint -----------------------------------------------------------------------------
test("webhook: rejects bad signatures and stale timestamps; duplicates create one order", async () => {
  const { base, db, server } = await start({ payments: { demoWebhookDelayMs: 60_000 } }); // we deliver events ourselves
  const secret = server.locals.payments.webhookSecret;
  const c = await customer(base, "hook@example.com");
  const s = (await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0004", qty: 1 }]))).body.session;
  const user = db.prepare("SELECT id FROM users WHERE email = 'hook@example.com'").get();
  const event = completed({ id: s.id, amount_total: Math.round(s.amount_total * 100), client_reference_id: user.id, payment_intent: "pi_1" });

  assert.equal((await postEvent(base, "whsec_wrong", event)).status, 400);
  assert.equal((await postEvent(base, secret, event, { t: Math.floor(Date.now() / 1000) - 3600 })).status, 400);
  const unsigned = await fetch(base + "/api/stripe/webhook", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event) });
  assert.equal(unsigned.status, 400);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM orders").get().n, 0);

  assert.equal((await postEvent(base, secret, event)).status, 200);
  assert.equal((await postEvent(base, secret, { ...event, id: "evt_again" })).status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM orders").get().n, 1);
  assert.equal(db.prepare("SELECT payment_intent FROM orders").get().payment_intent, "pi_1");

  // Unknown event types and unpaid sessions are acknowledged and ignored
  assert.equal((await postEvent(base, secret, { id: "evt_x", type: "customer.created", data: { object: { object: "customer" } } })).status, 200);
});

test("webhook: a paid session that doesn't match its quote creates no order", async () => {
  const { base, db, server } = await start({ payments: { demoWebhookDelayMs: 60_000 } });
  const secret = server.locals.payments.webhookSecret;
  const c = await customer(base, "mismatch@example.com");
  const s = (await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0004", qty: 1 }]))).body.session;
  const user = db.prepare("SELECT id FROM users WHERE email = 'mismatch@example.com'").get();
  await postEvent(base, secret, completed({ id: s.id, amount_total: 100, client_reference_id: user.id }));
  const status = (await c("GET", `/api/checkout/sessions/${s.id}`)).body.session;
  assert.equal(status.status, "failed");
  assert.equal(status.order, null);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM orders").get().n, 0);
});

// ---- Stripe mode (fake API) --------------------------------------------------------------------------
test("stripe: creates an elements Checkout Session priced by the server, with coupon and shipping", async () => {
  const { base, db } = await start({ payments: { secretKey: "sk_test_fake", publishableKey: "pk_test_fake", webhookSecret: "whsec_fake", apiBase: fakeBase } });
  addPromo(db, "WELCOME", 20);
  const c = await customer(base, "stripe1@example.com");
  assert.deepEqual((await c("GET", "/api/payments/config")).body, { provider: "stripe", publishable_key: "pk_test_fake" });

  stripeCalls.length = 0;
  const r = await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0004", qty: 1 }, { product_id: "ATL-0011", qty: 2 }], { discountCode: "welcome", shippingMethod: "express" }));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const s = r.body.session;
  assert.equal(s.provider, "stripe");
  assert.equal(s.publishable_key, "pk_test_fake");
  assert.match(s.client_secret, /_secret_/);
  // $58 + 2 × $28 = $114, 20% off = −$22.80, express $28 → $119.20
  assert.equal(s.amount_total, 119.2);

  const [coupon, session] = stripeCalls;
  assert.equal(coupon.path, "/v1/coupons");
  assert.equal(coupon.form.amount_off, "2280");
  assert.equal(coupon.form.duration, "once");
  assert.equal(session.path, "/v1/checkout/sessions");
  assert.equal(session.headers.authorization, "Bearer sk_test_fake");
  assert.equal(session.headers["stripe-version"], payments.STRIPE_API_VERSION);
  assert.ok(session.headers["idempotency-key"]);
  const f = session.form;
  assert.equal(f.ui_mode, "elements");
  assert.equal(f.mode, "payment");
  assert.equal(f["line_items[0][price_data][unit_amount]"], "5800");
  assert.equal(f["line_items[1][quantity]"], "2");
  assert.equal(f["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "2800");
  assert.equal(f["discounts[0][coupon]"], "co_0");
  assert.equal(f.customer_email, SHIP.email);
  assert.match(f.return_url, /^http:\/\/127\.0\.0\.1:\d+\/checkout\.html\?session_id=\{CHECKOUT_SESSION_ID\}#processing$/);
  assert.equal(f.client_reference_id, db.prepare("SELECT id FROM users WHERE email = 'stripe1@example.com'").get().id);

  // Paying through the webhook writes the order with the Stripe references
  const stock = stockOf(db, "ATL-0011");
  const res = await postEvent(base, "whsec_fake", completed({ id: s.id, amount_total: 11920, client_reference_id: f.client_reference_id, payment_intent: "pi_stripe_1" }));
  assert.equal(res.status, 200);
  const paid = (await c("GET", `/api/checkout/sessions/${s.id}`)).body.session;
  assert.equal(paid.status, "paid");
  assert.equal(paid.order.total, 119.2);
  assert.deepEqual(paid.order.payment, { provider: "stripe", reference: s.id, payment_intent: "pi_stripe_1" });
  assert.equal(stockOf(db, "ATL-0011"), stock - 2);
});

test("stripe: refuses to start if Stripe's total differs from the server's", async () => {
  const { base } = await start({ payments: { secretKey: "sk_test_fake", publishableKey: "pk_test_fake", webhookSecret: "whsec_fake", apiBase: fakeBase } });
  const c = await customer(base, "stripe2@example.com");
  shortChange = 1;
  try {
    const r = await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0004", qty: 1 }]));
    assert.equal(r.status, 502);
    assert.ok(stripeCalls.some((x) => /\/expire$/.test(x.path)), "the mismatched session is expired");
  } finally { shortChange = 0; }
});

test("stripe: paid but sold out in the meantime → no order, full refund", async () => {
  const { base, db } = await start({ payments: { secretKey: "sk_test_fake", publishableKey: "pk_test_fake", webhookSecret: "whsec_fake", apiBase: fakeBase } });
  const c = await customer(base, "stripe3@example.com");
  const s = (await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0009", qty: 2 }]))).body.session; // the last 2
  db.prepare("UPDATE products SET stock_count = 0 WHERE product_id = 'ATL-0009'").run();
  stripeCalls.length = 0;
  const user = db.prepare("SELECT id FROM users WHERE email = 'stripe3@example.com'").get();
  await postEvent(base, "whsec_fake", completed({ id: s.id, amount_total: Math.round(s.amount_total * 100), client_reference_id: user.id, payment_intent: "pi_refund_me" }));
  const st = (await c("GET", `/api/checkout/sessions/${s.id}`)).body.session;
  assert.equal(st.status, "failed");
  assert.match(st.failure, /refunded in full/);
  const refund = stripeCalls.find((x) => x.path === "/v1/refunds");
  assert.equal(refund.form.payment_intent, "pi_refund_me");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM orders").get().n, 0);
});

test("stripe: expired sessions are marked, and the Stripe sources are in the CSP", async () => {
  const { base, db } = await start({ payments: { secretKey: "sk_test_fake", publishableKey: "pk_test_fake", webhookSecret: "whsec_fake", apiBase: fakeBase } });
  const c = await customer(base, "stripe4@example.com");
  const s = (await c("POST", "/api/checkout/sessions", checkoutBody([{ product_id: "ATL-0004", qty: 1 }]))).body.session;
  await postEvent(base, "whsec_fake", { id: "evt_exp", type: "checkout.session.expired", data: { object: { id: s.id, object: "checkout.session" } } });
  assert.equal((await c("GET", `/api/checkout/sessions/${s.id}`)).body.session.status, "expired");
  const csp = (await fetch(base + "/checkout.html")).headers.get("content-security-policy");
  assert.match(csp, /script-src 'self' https:\/\/js\.stripe\.com/);
  assert.match(csp, /frame-src https:\/\/js\.stripe\.com/);
  assert.match(csp, /connect-src 'self' https:\/\/api\.stripe\.com/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM orders").get().n, 0);
});
