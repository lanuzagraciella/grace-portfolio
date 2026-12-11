// Related-product recommendation tests. Run from store/: npm test
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("../server");
const { related } = require("../products");

let server, base, db;
before(async () => {
  server = createServer({ dbFile: ":memory:", unpaidOrders: true });
  db = server.locals.db;
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((r) => { server.close(r); server.closeAllConnections(); }));

const get = async (path) => {
  const res = await fetch(base + path);
  return { status: res.status, body: await res.json() };
};
const categoryOf = (id) => db.prepare("SELECT category FROM products WHERE product_id = ?").get(id).category;

test("returns 2 products from the same category, never the product itself", async () => {
  for (const { product_id } of db.prepare("SELECT product_id FROM products").all()) {
    const { status, body } = await get(`/api/products/${product_id}/related`);
    assert.equal(status, 200);
    const siblings = db.prepare("SELECT COUNT(*) AS n FROM products WHERE category = ? AND product_id != ?").get(categoryOf(product_id), product_id).n;
    assert.equal(body.products.length, Math.min(2, siblings), product_id);
    for (const p of body.products) {
      assert.notEqual(p.product_id, product_id);
      assert.equal(p.category, categoryOf(product_id));
      assert.deepEqual(Object.keys(p).sort(), ["category", "description", "image", "price", "product_id", "stock_count", "title"]);
    }
  }
});

test("in-stock products come before sold-out ones, and live price and stock are returned", async () => {
  // ATL-0001 is Floral. Sell out one sibling and reprice another: the sold-out one drops to the end.
  const siblings = db.prepare("SELECT product_id FROM products WHERE category = 'Floral' AND product_id != 'ATL-0001' ORDER BY product_id").all().map((r) => r.product_id);
  db.prepare("UPDATE products SET stock_count = 0 WHERE product_id = ?").run(siblings[0]);
  db.prepare("UPDATE products SET price_cents = 9950 WHERE product_id = ?").run(siblings[1]);
  const { body } = await get("/api/products/ATL-0001/related?limit=4");
  assert.equal(body.products.length, siblings.length);
  assert.equal(body.products.at(-1).product_id, siblings[0]);
  assert.equal(body.products.find((p) => p.product_id === siblings[1]).price, 99.5);
});

test("best sellers rank first among in-stock products", async () => {
  const first = related(db, "ATL-0010", 1)[0].product_id;
  const other = db.prepare("SELECT product_id FROM products WHERE category = ? AND product_id NOT IN ('ATL-0010', ?) AND stock_count > 0 ORDER BY product_id").get(categoryOf("ATL-0010"), first).product_id;
  // Place a real order for the other sibling through the API.
  const signup = await fetch(base + "/api/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Rec Test", email: "rec@example.com", password: "rec password 1" }) });
  const cookie = signup.headers.get("set-cookie").split(";")[0];
  const order = await fetch(base + "/api/orders", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ items: [{ product_id: other, qty: 2 }], shippingMethod: "standard",
      shipTo: { email: "rec@example.com", firstName: "R", lastName: "T", address1: "1 St", city: "Austin", postalCode: "78701", country: "US" } })
  });
  assert.equal(order.status, 201);
  assert.equal(related(db, "ATL-0010", 1)[0].product_id, other);
});

test("limit is clamped, unknown products 404, and odd input is rejected", async () => {
  assert.equal((await get("/api/products/ATL-0001/related?limit=999")).body.products.length, 3); // Floral has 4 products
  assert.equal((await get("/api/products/ATL-0001/related?limit=0")).body.products.length, 2);
  assert.equal((await get("/api/products/ATL-0001/related?limit=abc")).body.products.length, 2);
  assert.equal((await get("/api/products/ATL-9999/related")).status, 404);
  // SQL-looking ids never reach the query: the route only accepts letters, digits and hyphens.
  assert.equal((await fetch(base + "/api/products/" + encodeURIComponent("x' OR '1'='1") + "/related")).status, 404);
  assert.equal(related(db, "x' OR '1'='1", 2), null);
});
