// API tests. Run from store/: npm test
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("../server");

let server, base;
before(async () => {
  server = createServer({ dbFile: ":memory:", unpaidOrders: true });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((r) => { server.close(r); server.closeAllConnections(); }));

// Minimal client that keeps its own cookie, like one browser.
function client() {
  let cookie = "";
  return async function call(method, path, body, headers = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0].endsWith("=") ? "" : set.split(";")[0];
    const text = await res.text();
    return { status: res.status, body: text && res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text, headers: res.headers, cookie: () => cookie };
  };
}

const SHIP = { email: "a@example.com", firstName: "Ada", lastName: "Lane", address1: "1 Main St", city: "Austin", postalCode: "78701", country: "US" };
const order = (items, extra = {}) => ({ items, shipTo: SHIP, shippingMethod: "standard", ...extra });

test("sign up, session cookie, me", async () => {
  const c = client();
  const r = await c("POST", "/api/auth/signup", { name: "Ada Lane", email: "Ada@Example.com", password: "correct horse" });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.email, "ada@example.com");
  assert.equal(r.body.user.password_hash, undefined);
  const setCookie = r.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  const me = await c("GET", "/api/auth/me");
  assert.equal(me.body.user.name, "Ada Lane");
});

test("signup validation and duplicate email", async () => {
  const c = client();
  const bad = await c("POST", "/api/auth/signup", { name: "", email: "nope", password: "short" });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ["email", "name", "password"]);
  const dup = await c("POST", "/api/auth/signup", { name: "X", email: "ADA@example.com", password: "another password" });
  assert.equal(dup.status, 409);
});

test("login: wrong password is refused with a generic message; right password works", async () => {
  const c = client();
  const wrong = await c("POST", "/api/auth/login", { email: "ada@example.com", password: "wrong password" });
  assert.equal(wrong.status, 401);
  const unknown = await c("POST", "/api/auth/login", { email: "nobody@example.com", password: "wrong password" });
  assert.equal(unknown.body.error, wrong.body.error);
  const ok = await c("POST", "/api/auth/login", { email: "ada@example.com", password: "correct horse" });
  assert.equal(ok.status, 200);
});

test("logout invalidates the session on the server", async () => {
  const c = client();
  await c("POST", "/api/auth/login", { email: "ada@example.com", password: "correct horse" });
  const cookie = (await c("GET", "/api/auth/me")).cookie(); // the cookie an attacker might have copied
  await c("POST", "/api/auth/logout", {});
  const replay = await fetch(base + "/api/auth/me", { headers: { Cookie: cookie } }).then((r) => r.json());
  assert.equal(replay.user, null);
});

test("orders need a signed-in user", async () => {
  const c = client();
  assert.equal((await c("POST", "/api/orders", order([{ product_id: "ATL-0001", qty: 1 }]))).status, 401);
  assert.equal((await c("GET", "/api/orders")).status, 401);
});

test("server computes prices; client-sent amounts are ignored", async () => {
  const c = client();
  await c("POST", "/api/auth/signup", { name: "Price Test", email: "price@example.com", password: "price test pw" });
  const r = await c("POST", "/api/orders", order(
    [{ product_id: "ATL-0006", qty: 2, price: 0.01 }, { product_id: "ATL-0011", qty: 1 }],
    { total: 1, subtotal: 1 }
  ));
  assert.equal(r.status, 201);
  assert.equal(r.body.order.subtotal, 48 * 2 + 28); // 124
  assert.equal(r.body.order.shipping.price, 12);     // under $150
  assert.equal(r.body.order.total, 136);
  assert.match(r.body.order.tracking_number, /^AT[0-9A-HJKMNP-TV-Z]{14}$/);
  assert.match(r.body.order.order_number, /^ATL-[0-9A-HJKMNP-TV-Z]{8}$/);
});

test("stock limits and sold-out items are enforced", async () => {
  const c = client();
  await c("POST", "/api/auth/signup", { name: "Stock Test", email: "stock@example.com", password: "stock test pw" });
  assert.equal((await c("POST", "/api/orders", order([{ product_id: "ATL-0009", qty: 3 }]))).status, 409); // 2 in stock
  assert.equal((await c("POST", "/api/orders", order([{ product_id: "ATL-0007", qty: 1 }]))).status, 409); // sold out
  assert.equal((await c("POST", "/api/orders", order([{ product_id: "NOPE", qty: 1 }]))).status, 400);
  const bad = await c("POST", "/api/orders", order([{ product_id: "ATL-0001", qty: 1 }], { shipTo: { ...SHIP, city: "" } }));
  assert.equal(bad.status, 400);
  assert.ok(bad.body.fields.city);
});

test("tenant isolation: customers only ever see their own orders", async () => {
  const alice = client(), bob = client();
  await alice("POST", "/api/auth/signup", { name: "Alice", email: "alice@example.com", password: "alice password" });
  await bob("POST", "/api/auth/signup", { name: "Bob", email: "bob@example.com", password: "bob password" });

  const a1 = (await alice("POST", "/api/orders", order([{ product_id: "ATL-0001", qty: 1 }]))).body.order;
  const a2 = (await alice("POST", "/api/orders", order([{ product_id: "ATL-0004", qty: 2 }]))).body.order;
  const b1 = (await bob("POST", "/api/orders", order([{ product_id: "ATL-0012", qty: 1 }]))).body.order;
  assert.notEqual(a1.tracking_number, a2.tracking_number);

  const aliceList = (await alice("GET", "/api/orders")).body.orders.map((o) => o.id).sort();
  const bobList = (await bob("GET", "/api/orders")).body.orders.map((o) => o.id);
  assert.deepEqual(aliceList, [a1.id, a2.id].sort());
  assert.deepEqual(bobList, [b1.id]);

  // Bob knows Alice's order id: he still gets a plain 404, same as for an id that doesn't exist.
  const peek = await bob("GET", "/api/orders/" + a1.id);
  assert.equal(peek.status, 404);
  const missing = await bob("GET", "/api/orders/00000000-0000-4000-8000-000000000000");
  assert.deepEqual(peek.body, missing.body);
  assert.equal((await alice("GET", "/api/orders/" + a1.id)).status, 200);

  // A user_id smuggled into the request body is ignored: the order belongs to the session's user.
  const sneaky = await bob("POST", "/api/orders", order([{ product_id: "ATL-0002", qty: 1 }], { user_id: "anything" }));
  assert.equal(sneaky.status, 201);
  assert.equal((await alice("GET", "/api/orders")).body.orders.length, 2);
});

test("CSRF: non-JSON and cross-site writes are refused", async () => {
  const c = client();
  const form = await c("POST", "/api/auth/login", "email=a&password=b", { "Content-Type": "application/x-www-form-urlencoded" });
  assert.equal(form.status, 415);
  const xsite = await c("POST", "/api/auth/login", { email: "a", password: "b" }, { Origin: "https://evil.example" });
  assert.equal(xsite.status, 403);
});

test("static: storefront served; server code, database and traversal are not", async () => {
  const ok = await fetch(base + "/index.html");
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("content-security-policy"), /default-src 'self'/);
  for (const p of ["/server/server.js", "/server/var/atelier.db", "/tools/build-sql.js", "/%2e%2e/%2e%2e/etc/passwd", "/..%2fserver%2fdb.js", "/data/schema.sql", "/.gitignore"]) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
});
