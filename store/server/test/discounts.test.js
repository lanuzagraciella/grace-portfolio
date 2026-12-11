// Promo code tests: validation for shoppers, discounts on orders, and admin management.
// Run from store/: npm test
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("../server");
const { amountFor } = require("../discounts");

let server, base, db;
after(() => new Promise((r) => { server.close(r); server.closeAllConnections(); }));

function client() {
  let cookie = "";
  return async function call(method, path, body) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
}
const SHIP = { email: "s@example.com", firstName: "S", lastName: "T", address1: "1 St", city: "Austin", postalCode: "78701", country: "US" };
// ATL-0001 Pale Iris is $185; ATL-0004 Pale Iris Travel Sprays are $58.
const order = (call, items, discountCode, shippingMethod = "standard") =>
  call("POST", "/api/orders", { items, shipTo: SHIP, shippingMethod, discountCode });

let boss, shopper, guest;
before(async () => {
  server = createServer({ dbFile: ":memory:", unpaidOrders: true });
  db = server.locals.db;
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  boss = client(); shopper = client(); guest = client();
  await boss("POST", "/api/auth/signup", { name: "Boss", email: "boss@example.com", password: "boss password" });
  db.prepare("UPDATE users SET role = 'admin' WHERE email = 'boss@example.com'").run();
  await shopper("POST", "/api/auth/signup", { name: "Shopper", email: "shop@example.com", password: "shop password" });
});

test("only admins can list, create or change promo codes", async () => {
  assert.equal((await guest("GET", "/api/admin/discounts")).status, 401);
  assert.equal((await shopper("GET", "/api/admin/discounts")).status, 403);
  assert.equal((await shopper("POST", "/api/admin/discounts", { code: "HACK", kind: "percent", value: 100 })).status, 403);
  assert.equal((await boss("GET", "/api/admin/discounts")).status, 200);
});

test("admins create percentage and fixed codes; bad input gets field errors", async () => {
  const pct = await boss("POST", "/api/admin/discounts", { code: "spring20", kind: "percent", value: 20 });
  assert.equal(pct.status, 201);
  assert.equal(pct.body.discount.code, "SPRING20"); // stored upper-case
  assert.equal(pct.body.discount.active, true);
  assert.equal(pct.body.discount.label, "20% off");
  const fixed = await boss("POST", "/api/admin/discounts", { code: "TAKE25", kind: "fixed", value: 25, min_subtotal: 100 });
  assert.equal(fixed.status, 201);
  assert.equal(fixed.body.discount.label, "$25 off orders of $100 or more");
  const off = await boss("POST", "/api/admin/discounts", { code: "LATER10", kind: "percent", value: 10, active: false });
  assert.equal(off.body.discount.active, false);

  const dup = await boss("POST", "/api/admin/discounts", { code: "Spring20", kind: "fixed", value: 5 });
  assert.equal(dup.status, 409);
  assert.ok(dup.body.fields.code);

  const bad = [
    [{ code: "x", kind: "percent", value: 10 }, "code"],
    [{ code: "BAD CODE", kind: "percent", value: 10 }, "code"],
    [{ code: "OK1", kind: "bogus", value: 10 }, "kind"],
    [{ code: "OK1", kind: "percent", value: 0 }, "value"],
    [{ code: "OK1", kind: "percent", value: 101 }, "value"],
    [{ code: "OK1", kind: "percent", value: 12.5 }, "value"],
    [{ code: "OK1", kind: "fixed", value: 0 }, "value"],
    [{ code: "OK1", kind: "fixed", value: 10.001 }, "value"],
    [{ code: "OK1", kind: "fixed", value: -5 }, "value"],
    [{ code: "OK1", kind: "fixed", value: 5, min_subtotal: "lots" }, "min_subtotal"]
  ];
  for (const [body, field] of bad) {
    const r = await boss("POST", "/api/admin/discounts", body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.ok(r.body.fields[field], `${field} for ${JSON.stringify(body)}`);
  }
  // Rejected attempts leave nothing behind, and creations are audited.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM discounts").get().n, 3);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action = 'discount.create'").get().n, 3);
});

test("shoppers can check a code: valid, unknown, and deactivated each get a clear answer", async () => {
  const ok = await guest("POST", "/api/discounts/validate", { code: " spring20 " });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.discount, { code: "SPRING20", kind: "percent", percent_off: 20, amount_off: null, min_subtotal: 0, expires_at: null, label: "20% off" });

  const unknown = await guest("POST", "/api/discounts/validate", { code: "NOPE" });
  assert.equal(unknown.status, 404);
  assert.match(unknown.body.error, /isn't a valid promo code/);

  const inactive = await guest("POST", "/api/discounts/validate", { code: "later10" });
  assert.equal(inactive.status, 422);
  assert.equal(inactive.body.reason, "inactive");
  assert.equal(inactive.body.error, "“LATER10” is no longer active.");

  assert.equal((await guest("POST", "/api/discounts/validate", { code: "" })).status, 400);
  // Internal fields never leave the server.
  assert.equal(ok.body.discount.id, undefined);
  assert.equal(ok.body.discount.uses, undefined);
});

test("a percentage code is taken off the subtotal, not shipping, and saved on the order", async () => {
  // $58 tea cups, 20% off = $11.60; under $150 so standard shipping is $12.
  const r = await order(shopper, [{ product_id: "ATL-0004", qty: 1 }], "spring20");
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const o = r.body.order;
  assert.equal(o.subtotal, 58);
  assert.deepEqual(o.discount, { code: "SPRING20", amount: 11.6 });
  assert.equal(o.shipping.price, 12);
  assert.equal(o.total, 58 - 11.6 + 12);
  // And it comes back the same way in the customer's history.
  const again = await shopper("GET", "/api/orders/" + o.id);
  assert.deepEqual(again.body.order.discount, o.discount);
  assert.equal(again.body.order.total, o.total);
});

test("free shipping is judged on the subtotal before the discount", async () => {
  // $185 Pale Iris with 20% off is $148 of products, but standard shipping stays free.
  const r = await order(shopper, [{ product_id: "ATL-0001", qty: 1 }], "SPRING20");
  assert.equal(r.body.order.shipping.price, 0);
  assert.equal(r.body.order.total, 148);
});

test("fixed codes respect their minimum and never exceed the subtotal", async () => {
  const under = await order(shopper, [{ product_id: "ATL-0004", qty: 1 }], "TAKE25"); // $58 < $100
  assert.equal(under.status, 409);
  assert.match(under.body.error, /applies to orders of \$100 or more/);
  assert.equal(under.body.fields.promo_reason, "minimum");

  const over = await order(shopper, [{ product_id: "ATL-0004", qty: 2 }], "TAKE25"); // $116
  assert.equal(over.status, 201);
  assert.equal(over.body.order.discount.amount, 25);
  assert.equal(over.body.order.total, 116 - 25 + 12);

  assert.equal(amountFor({ kind: "fixed", amount_off_cents: 5000, min_subtotal_cents: 0 }, 3000), 3000);
  assert.equal(amountFor({ kind: "percent", percent_off: 15, min_subtotal_cents: 0 }, 3333), 500); // 499.95 rounds to 500
});

test("a deactivated code is refused at checkout with a clear error, and no order or stock change happens", async () => {
  const list = (await boss("GET", "/api/admin/discounts")).body.discounts;
  const spring = list.find((d) => d.code === "SPRING20");
  const stockBefore = db.prepare("SELECT stock_count FROM products WHERE product_id = 'ATL-0002'").get().stock_count;
  const ordersBefore = db.prepare("SELECT COUNT(*) AS n FROM orders").get().n;

  const res = await boss("PATCH", "/api/admin/discounts/" + spring.id, { active: false });
  assert.equal(res.status, 200);
  assert.equal(res.body.discount.active, false);

  const r = await order(shopper, [{ product_id: "ATL-0002", qty: 1 }], "SPRING20");
  assert.equal(r.status, 409);
  assert.equal(r.body.error, "“SPRING20” is no longer active.");
  assert.equal(r.body.fields.promo_reason, "inactive");
  assert.equal(db.prepare("SELECT stock_count FROM products WHERE product_id = 'ATL-0002'").get().stock_count, stockBefore);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM orders").get().n, ordersBefore);

  assert.equal((await guest("POST", "/api/discounts/validate", { code: "spring20" })).status, 422);

  // Turn it back on and it works again.
  await boss("PATCH", "/api/admin/discounts/" + spring.id, { active: true });
  assert.equal((await guest("POST", "/api/discounts/validate", { code: "spring20" })).status, 200);
  assert.equal((await boss("PATCH", "/api/admin/discounts/" + spring.id, { active: "yes" })).status, 400);
  assert.equal((await boss("PATCH", "/api/admin/discounts/00000000-0000-0000-0000-000000000000", { active: true })).status, 404);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action LIKE 'discount.%activate'").get().n, 2);
});

test("unknown codes block the order; no code means no discount", async () => {
  const bad = await order(shopper, [{ product_id: "ATL-0004", qty: 1 }], "MADEUP");
  assert.equal(bad.status, 409);
  assert.equal(bad.body.fields.promo_reason, "unknown");
  const none = await order(shopper, [{ product_id: "ATL-0004", qty: 1 }]);
  assert.equal(none.status, 201);
  assert.equal(none.body.order.discount, null);
  assert.equal(none.body.order.total, 70);
});

test("the client can't set the discount amount: only the code is read", async () => {
  const r = await shopper("POST", "/api/orders", {
    items: [{ product_id: "ATL-0004", qty: 1 }], shipTo: SHIP, shippingMethod: "standard",
    discountCode: "SPRING20", discount: 58, discount_cents: 5800, total: 0
  });
  assert.equal(r.body.order.discount.amount, 11.6);
  assert.equal(r.body.order.total, 58.4);
});

test("admin list counts uses and savings; summary reports discounts", async () => {
  const list = (await boss("GET", "/api/admin/discounts")).body.discounts;
  const spring = list.find((d) => d.code === "SPRING20");
  assert.equal(spring.uses, 3);
  assert.equal(spring.total_discount, 11.6 + 37 + 11.6);
  assert.equal(list.find((d) => d.code === "TAKE25").uses, 1);
  const s = (await boss("GET", "/api/admin/summary")).body;
  assert.equal(s.discount_total, 11.6 + 37 + 11.6 + 25);
  // Admin orders show the code too.
  const orders = (await boss("GET", "/api/admin/orders")).body.orders;
  assert.equal(orders.filter((o) => o.discount).length, 4);
});

test("expiry dates: validated on create, and an expired code is refused with a clear message", async () => {
  const past = await boss("POST", "/api/admin/discounts", { code: "OLD10", kind: "percent", value: 10, expires_at: "2020-01-01T00:00:00Z" });
  assert.equal(past.status, 400);
  assert.equal(past.body.fields.expires_at, "Choose a date in the future.");
  assert.equal((await boss("POST", "/api/admin/discounts", { code: "OLD10", kind: "percent", value: 10, expires_at: "soon" })).body.fields.expires_at, "Enter a valid date.");

  const soon = new Date(Date.now() + 86400000).toISOString();
  const r = await boss("POST", "/api/admin/discounts", { code: "WEEKEND15", kind: "percent", value: 15, expires_at: soon });
  assert.equal(r.status, 201);
  assert.equal(r.body.discount.expires_at, soon);
  assert.equal(r.body.discount.state, "active");
  const ok = await guest("POST", "/api/discounts/validate", { code: "weekend15" });
  assert.equal(ok.body.discount.expires_at, soon);

  // Time passes: move the expiry into the past.
  db.prepare("UPDATE discounts SET expires_at = ? WHERE code = 'WEEKEND15'").run(new Date(Date.now() - 1000).toISOString());
  const v = await guest("POST", "/api/discounts/validate", { code: "weekend15" });
  assert.equal(v.status, 422);
  assert.equal(v.body.reason, "expired");
  assert.equal(v.body.error, "“WEEKEND15” has expired.");
  const o = await order(shopper, [{ product_id: "ATL-0004", qty: 1 }], "WEEKEND15");
  assert.equal(o.status, 409);
  assert.equal(o.body.fields.promo_reason, "expired");
  const row = (await boss("GET", "/api/admin/discounts")).body.discounts.find((d) => d.code === "WEEKEND15");
  assert.equal(row.state, "expired");
  assert.equal(row.active, true); // still switched on, but past its date
});

test("total usage limit: the code stops once it has been used that many times", async () => {
  const r = await boss("POST", "/api/admin/discounts", { code: "FIRST2", kind: "fixed", value: 5, max_uses: 2 });
  assert.equal(r.status, 201);
  assert.equal(r.body.discount.max_uses, 2);
  const other = client();
  await other("POST", "/api/auth/signup", { name: "Other", email: "other@example.com", password: "other password" });

  assert.equal((await order(shopper, [{ product_id: "ATL-0004", qty: 1 }], "FIRST2")).status, 201);
  assert.equal((await order(other, [{ product_id: "ATL-0004", qty: 1 }], "FIRST2")).status, 201);
  const third = await order(other, [{ product_id: "ATL-0004", qty: 1 }], "FIRST2");
  assert.equal(third.status, 409);
  assert.equal(third.body.error, "“FIRST2” has reached its usage limit.");
  const v = await guest("POST", "/api/discounts/validate", { code: "first2" });
  assert.equal(v.status, 422);
  assert.equal(v.body.reason, "limit");
  const row = (await boss("GET", "/api/admin/discounts")).body.discounts.find((d) => d.code === "FIRST2");
  assert.equal(row.uses, 2);
  assert.equal(row.state, "used_up");
});

test("per-customer limit: each customer can use the code that many times", async () => {
  const r = await boss("POST", "/api/admin/discounts", { code: "WELCOME", kind: "percent", value: 10, max_uses_per_customer: 1 });
  assert.equal(r.status, 201);
  const newcomer = client();
  await newcomer("POST", "/api/auth/signup", { name: "New", email: "new@example.com", password: "new password 1" });

  assert.equal((await newcomer("POST", "/api/discounts/validate", { code: "welcome" })).status, 200);
  assert.equal((await order(newcomer, [{ product_id: "ATL-0004", qty: 1 }], "WELCOME")).status, 201);
  // Second time: refused at checkout, and the check also tells a signed-in customer up front.
  const again = await order(newcomer, [{ product_id: "ATL-0004", qty: 1 }], "WELCOME");
  assert.equal(again.status, 409);
  assert.equal(again.body.error, "You've already used “WELCOME”. It can be used once per customer.");
  assert.equal(again.body.fields.promo_reason, "customer_limit");
  assert.equal((await newcomer("POST", "/api/discounts/validate", { code: "welcome" })).status, 422);
  // Other customers are unaffected; a guest can't be checked until they sign in.
  assert.equal((await shopper("POST", "/api/discounts/validate", { code: "welcome" })).status, 200);
  assert.equal((await guest("POST", "/api/discounts/validate", { code: "welcome" })).status, 200);
  assert.equal((await order(shopper, [{ product_id: "ATL-0004", qty: 1 }], "WELCOME")).status, 201);
});

test("limit fields are validated", async () => {
  const cases = [
    [{ max_uses: 0 }, "max_uses"], [{ max_uses: 2.5 }, "max_uses"], [{ max_uses: "10" }, "max_uses"],
    [{ max_uses_per_customer: -1 }, "max_uses_per_customer"],
    [{ max_uses: 1, max_uses_per_customer: 2 }, "max_uses_per_customer"]
  ];
  for (const [extra, field] of cases) {
    const r = await boss("POST", "/api/admin/discounts", { code: "LIMITS1", kind: "percent", value: 5, ...extra });
    assert.equal(r.status, 400, JSON.stringify(extra));
    assert.ok(r.body.fields[field], JSON.stringify(extra));
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM discounts WHERE code = 'LIMITS1'").get().n, 0);
});

test("checking codes is rate limited", async () => {
  let last;
  for (let i = 0; i < 31; i++) last = await guest("POST", "/api/discounts/validate", { code: "GUESS" + i });
  assert.equal(last.status, 429);
});
