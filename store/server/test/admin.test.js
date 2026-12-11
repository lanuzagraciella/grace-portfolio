// Admin dashboard API tests. Run from store/: npm test
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const { createServer } = require("../server");

let server, base, db;
after(() => new Promise((r) => { server.close(r); server.closeAllConnections(); }));

function client() {
  let cookie = "";
  return async function call(method, path, body) {
    const res = await fetch(base + path, {
      method, redirect: "manual",
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text && (res.headers.get("content-type") || "").includes("json") ? JSON.parse(text) : text };
  };
}
const promote = (email) => db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
const SHIP = { email: "c@example.com", firstName: "C", lastName: "D", address1: "1 St", city: "Austin", postalCode: "78701", country: "US" };
const product = async (id) => (await fetch(base + "/api/products").then((r) => r.json())).products.find((p) => p.product_id === id);

let boss, shopper, shopperOrder;
before(async () => {
  server = createServer({ dbFile: ":memory:", unpaidOrders: true });
  db = server.locals.db;
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;

  boss = client(); shopper = client();
  // Trying to sign up as an admin does nothing: role is never read from the request.
  await boss("POST", "/api/auth/signup", { name: "Boss", email: "boss@example.com", password: "boss password", role: "admin" });
  assert.equal((await boss("GET", "/api/auth/me")).body.user.role, "customer");
  promote("boss@example.com");
  await shopper("POST", "/api/auth/signup", { name: "Shopper", email: "shop@example.com", password: "shop password" });
  shopperOrder = (await shopper("POST", "/api/orders", { items: [{ product_id: "ATL-0001", qty: 2 }], shipTo: SHIP, shippingMethod: "express" })).body.order;
});

test("only admins get in: guests 401, customers 403, admin page hidden", async () => {
  const guest = client();
  for (const path of ["/api/admin/summary", "/api/admin/orders", "/api/admin/products"]) {
    assert.equal((await guest("GET", path)).status, 401, path);
    assert.equal((await shopper("GET", path)).status, 403, path);
    assert.equal((await boss("GET", path)).status, 200, path);
  }
  assert.equal((await shopper("PATCH", "/api/admin/products/ATL-0001", { price: 1 })).status, 403);
  assert.equal((await shopper("PATCH", "/api/admin/orders/" + shopperOrder.id, { status: "delivered" })).status, 403);
  const page = await guest("GET", "/admin.html");
  assert.equal(page.status, 302);
  assert.match(page.headers.get("location"), /login\.html\?next=admin\.html/);
  assert.equal((await shopper("GET", "/admin.html")).status, 404);
  assert.equal((await boss("GET", "/admin.html")).status, 200);
});

test("demoting an admin takes effect on the very next request", async () => {
  const temp = client();
  await temp("POST", "/api/auth/signup", { name: "Temp", email: "temp@example.com", password: "temp password" });
  promote("temp@example.com");
  assert.equal((await temp("GET", "/api/admin/summary")).status, 200);
  db.prepare("UPDATE users SET role = 'customer' WHERE email = 'temp@example.com'").run();
  assert.equal((await temp("GET", "/api/admin/summary")).status, 403);
});

test("placing an order takes items out of stock", async () => {
  assert.equal((await product("ATL-0001")).stock_count, 6 - 2);
});

test("price and stock edits reach the storefront feed immediately", async () => {
  const r = await boss("PATCH", "/api/admin/products/ATL-0002", { price: 99.5, stock_count: 20 });
  assert.equal(r.status, 200);
  const p = await product("ATL-0002");
  assert.equal(p.price, 99.5);
  assert.equal(p.stock_count, 20);
  // ...and new orders are charged the new price
  const o = (await shopper("POST", "/api/orders", { items: [{ product_id: "ATL-0002", qty: 1 }], shipTo: SHIP, shippingMethod: "standard" })).body.order;
  assert.equal(o.subtotal, 99.5);
  const audit = db.prepare("SELECT * FROM admin_audit WHERE target = 'ATL-0002'").get();
  assert.equal(JSON.parse(audit.detail).to.price, 99.5);
});

test("stock 0 makes a product out of stock everywhere", async () => {
  assert.equal((await boss("PATCH", "/api/admin/products/ATL-0006", { stock_count: 0 })).status, 200);
  assert.equal((await product("ATL-0006")).stock_count, 0);
  const buy = await shopper("POST", "/api/orders", { items: [{ product_id: "ATL-0006", qty: 1 }], shipTo: SHIP, shippingMethod: "standard" });
  assert.equal(buy.status, 409);
  const summary = (await boss("GET", "/api/admin/summary")).body;
  assert.ok(summary.low_stock.some((p) => p.product_id === "ATL-0006" && p.stock_count === 0));
});

test("product edits are validated", async () => {
  for (const body of [{ price: -1 }, { price: 1.234 }, { price: "abc" }, { price: true }, { stock_count: 1.5 }, { stock_count: -3 }, { stock_count: "5" }, {}]) {
    assert.equal((await boss("PATCH", "/api/admin/products/ATL-0003", body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await boss("PATCH", "/api/admin/products/NOPE", { price: 5 })).status, 404);
});

test("order status moves between processing, shipped and delivered", async () => {
  const listed = (await boss("GET", "/api/admin/orders")).body.orders.find((o) => o.id === shopperOrder.id);
  assert.equal(listed.status, "processing");
  assert.equal(listed.customer.email, "shop@example.com");
  for (const status of ["shipped", "delivered", "processing", "delivered"]) {
    assert.equal((await boss("PATCH", "/api/admin/orders/" + shopperOrder.id, { status })).status, 200);
  }
  assert.equal((await boss("PATCH", "/api/admin/orders/" + shopperOrder.id, { status: "refunded" })).status, 400);
  assert.equal((await boss("PATCH", "/api/admin/orders/00000000-0000-4000-8000-000000000000", { status: "shipped" })).status, 404);
  // The customer sees the change in their own history
  const mine = (await shopper("GET", "/api/orders/" + shopperOrder.id)).body.order;
  assert.equal(mine.status, "delivered");
  assert.equal((await boss("GET", "/api/admin/orders?status=delivered")).body.orders.every((o) => o.status === "delivered"), true);
});

test("summary metrics add up", async () => {
  const s = (await boss("GET", "/api/admin/summary")).body;
  const all = (await boss("GET", "/api/admin/orders")).body.orders;
  assert.equal(s.order_count, all.length);
  assert.equal(s.revenue, Math.round(all.reduce((n, o) => n + o.total, 0) * 100) / 100);
  assert.equal(Object.values(s.orders_by_status).reduce((a, b) => a + b, 0), all.length);
});

test("open storefront pages get product changes pushed live", async () => {
  const received = new Promise((resolve, reject) => {
    const req = http.get(base + "/api/products/events", (res) => {
      assert.equal(res.headers["content-type"], "text/event-stream; charset=utf-8");
      let buf = "";
      res.on("data", (chunk) => {
        buf += chunk;
        const m = buf.match(/event: products\ndata: (.*)\n\n/);
        if (m) { req.destroy(); resolve(JSON.parse(m[1])); }
      });
    });
    req.on("error", (e) => { if (e.code !== "ECONNRESET") reject(e); });
    setTimeout(() => reject(new Error("no event within 2s")), 2000);
  });
  await new Promise((r) => setTimeout(r, 100)); // let the stream connect
  await boss("PATCH", "/api/admin/products/ATL-0011", { price: 31 });
  const [p] = await received;
  assert.equal(p.product_id, "ATL-0011");
  assert.equal(p.price, 31);
});
