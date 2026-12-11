// Store server: serves the storefront and a small JSON API for accounts, payments and orders.
// Run from store/:  npm start   (or: node server/server.js)
//
// Environment:
//   PORT=3000            HOST=127.0.0.1
//   DB_FILE=server/var/atelier.db
//   SECURE_COOKIES=1     set when served over HTTPS (adds the Secure flag to the session cookie)
//   PUBLIC_URL=https://shop.example.com   where customers reach the site (Stripe's return URL);
//                        defaults to RENDER_EXTERNAL_URL on Render, else the address the request came in on
//   ADMIN_EMAIL, ADMIN_PASSWORD (optional ADMIN_NAME)
//                        make sure this admin account exists at startup (for hosts with no shell)
//   STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET
//                        Stripe test keys. Without them, checkout runs in demo payment mode.
const http = require("http");
const fs = require("fs");
const path = require("path");
const db_ = require("./db");
const auth = require("./auth");
const orders = require("./orders");
const admin = require("./admin");
const products = require("./products");
const discounts = require("./discounts");
const payments = require("./payments");

const ROOT = path.resolve(__dirname, "..");
const MAX_BODY = 32 * 1024;
const MAX_WEBHOOK_BODY = 512 * 1024; // Stripe events are larger than our own requests

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".ico": "image/x-icon", ".woff2": "font/woff2"
};
// Never served, whatever the extension: server code, the database, build tools.
const PRIVATE_DIRS = new Set(["server", "tools", "node_modules"]);

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Content-Security-Policy": [
    "default-src 'self'",
    // Stripe.js and the Payment Element (sources from Stripe's CSP guide). Card details are
    // typed into Stripe's own iframes, so this page's scripts never see them.
    "script-src 'self' https://js.stripe.com https://*.js.stripe.com",
    "frame-src https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // inline style attributes set CSS variables
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data: https://*.stripe.com",
    "connect-src 'self' https://api.stripe.com https://fonts.googleapis.com",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'"
  ].join("; ")
};

function createServer({
  dbFile = process.env.DB_FILE || path.join(__dirname, "var", "atelier.db"),
  secureCookies = process.env.SECURE_COOKIES === "1",
  publicUrl = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || "", // Render sets RENDER_EXTERNAL_URL
  payments: paymentOptions = {},
  unpaidOrders = false // test suite only: lets POST /api/orders create an order without payment
} = {}) {
  const pay = payments.loadConfig(paymentOptions);
  const db = db_.open(dbFile);

  // ---- Live product updates (Server-Sent Events) ---------------------------------
  // Storefront pages keep one connection open; whenever price or stock changes, every open
  // page gets the new values at once.
  const streams = new Set();
  function broadcastProducts(ids) {
    const list = [...new Set(ids)].map((id) => admin.getProduct(db, id)).filter(Boolean).map(publicProduct);
    if (!list.length) return;
    const msg = `event: products\ndata: ${JSON.stringify(list)}\n\n`;
    for (const r of streams) r.write(msg);
  }
  const heartbeat = setInterval(() => { for (const r of streams) r.write(": keep-alive\n\n"); }, 25000);
  heartbeat.unref();

  const server = http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname.startsWith("/api/")) return await api(req, res, url);
      // The admin page itself is only served to admins (its data needs the admin API as well).
      if (url.pathname === "/admin.html") {
        const user = auth.userFromSession(db, readCookie(req, auth.SESSION_COOKIE));
        if (!user) { res.writeHead(302, { Location: "/login.html?next=admin.html", "Cache-Control": "no-store" }).end(); return; }
        if (user.role !== "admin") return notFound(res);
        res.setHeader("Cache-Control", "no-store");
      }
      return serveStatic(req, res, url);
    } catch (err) {
      if (err.status === 413) { if (!res.headersSent) json(res, 413, { error: "Request too large." }); return; }
      console.error(err);
      if (!res.headersSent) json(res, 500, { error: "Something went wrong." });
      else res.end();
    }
  });

  // ---- API ---------------------------------------------------------------------
  async function api(req, res, url) {
    res.setHeader("Cache-Control", "no-store");
    const route = req.method + " " + url.pathname;

    // ---- Stripe webhook. Authenticated by its signature, not by a cookie, so it comes before
    // the CSRF and session checks. Orders are only ever written here, after a confirmed payment.
    if (route === "POST /api/stripe/webhook") {
      const raw = await readRaw(req, MAX_WEBHOOK_BODY);
      if (!payments.verifySignature(raw, req.headers["stripe-signature"], pay.webhookSecret)) {
        return json(res, 400, { error: "Invalid signature." });
      }
      let event;
      try { event = JSON.parse(raw.toString("utf8")); } catch (e) { return json(res, 400, { error: "Invalid payload." }); }
      const outcome = await payments.handleEvent(db, pay, event, broadcastProducts);
      if (outcome.result && outcome.result !== "duplicate") console.log("stripe webhook:", event.type, event.data.object.id, outcome.result);
      return json(res, 200, { received: true });
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      // CSRF: state-changing requests must be JSON (which a cross-site HTML form can't send)
      // and, when the browser says where they came from, come from this site.
      if (!/^application\/json\b/.test(req.headers["content-type"] || "")) return json(res, 415, { error: "Expected JSON." });
      const origin = req.headers.origin;
      if (origin && origin !== "null") {
        let host;
        try { host = new URL(origin).host; } catch (e) { host = null; }
        if (host !== req.headers.host) return json(res, 403, { error: "Cross-site request refused." });
      }
    }

    const token = readCookie(req, auth.SESSION_COOKIE);
    const user = auth.userFromSession(db, token);
    const ip = req.socket.remoteAddress || "";

    if (route === "GET /api/auth/me") return json(res, 200, { user: publicUser(user) });

    // Which payment UI the checkout page should load. The publishable key is public by design.
    if (route === "GET /api/payments/config") {
      return json(res, 200, { provider: pay.mode, publishable_key: pay.mode === "stripe" ? pay.publishableKey : null });
    }

    // ---- Checkout: payment sessions for the signed-in customer ------------------------
    if (url.pathname === "/api/checkout/sessions" || url.pathname.startsWith("/api/checkout/sessions/")) {
      if (!user) return json(res, 401, { error: "Sign in to continue." });
      try {
        if (route === "POST /api/checkout/sessions") {
          if (auth.rateLimited("checkout:" + user.id, 60)) return json(res, 429, { error: "Too many attempts. Try again in a few minutes." });
          const origin = publicUrl.replace(/\/+$/, "") || (secureCookies ? "https://" : "http://") + req.headers.host;
          return json(res, 201, { session: await payments.startCheckout(db, pay, user, await readJson(req), origin) });
        }
        const m = url.pathname.match(/^\/api\/checkout\/sessions\/(cs_[A-Za-z0-9_]{1,250})(\/demo-confirm)?$/);
        if (m && req.method === "GET" && !m[2]) {
          const s = payments.sessionStatus(db, user, m[1]);
          return s ? json(res, 200, { session: s }) : json(res, 404, { error: "Payment session not found." });
        }
        if (m && req.method === "POST" && m[2]) {
          const body = (await readJson(req)) || {};
          return json(res, 202, payments.demoConfirm(db, pay, user, m[1], body.outcome, server.address().port));
        }
      } catch (err) {
        if (err instanceof orders.OrderError || err instanceof payments.PaymentError) return json(res, err.status, { error: err.message, fields: err.details });
        throw err;
      }
      return json(res, 404, { error: "Not found." });
    }

    // ---- Public product data: the storefront reads live price and stock from here ----
    if (route === "GET /api/products") return json(res, 200, { products: admin.listProducts(db).map(publicProduct) });
    // Related products: same category, excluding the product itself. One SQL query, no outside service.
    const relatedMatch = req.method === "GET" && /^\/api\/products\/([A-Za-z0-9-]{1,32})\/related$/.exec(url.pathname);
    if (relatedMatch) {
      const list = products.related(db, relatedMatch[1], url.searchParams.get("limit"));
      if (!list) return json(res, 404, { error: "Product not found." });
      return json(res, 200, { product_id: relatedMatch[1], products: list.map(publicProduct) });
    }
    if (route === "GET /api/products/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      res.write("retry: 5000\n\n");
      streams.add(res);
      req.on("close", () => streams.delete(res));
      return;
    }

    // ---- Promo codes: anyone with a bag can check a code. Rate limited to slow guessing. ----
    if (route === "POST /api/discounts/validate") {
      const body = (await readJson(req)) || {};
      if (auth.rateLimited("promo:" + ip, 30)) return json(res, 429, { error: "Too many attempts. Try again in a few minutes." });
      try {
        return json(res, 200, { discount: discounts.publicRule(discounts.lookup(db, body.code, user && user.id)) });
      } catch (err) {
        if (err instanceof discounts.DiscountError) return json(res, err.status, { error: err.message, reason: err.reason });
        throw err;
      }
    }

    // ---- Admin API: signed-in AND role = admin, checked on every request ---------------
    if (url.pathname.startsWith("/api/admin/")) {
      if (!user) return json(res, 401, { error: "Sign in to continue." });
      if (user.role !== "admin") return json(res, 403, { error: "You don't have access to the admin dashboard." });
      try {
        return await adminApi(req, res, url, user);
      } catch (err) {
        if (err instanceof admin.AdminError) return json(res, err.status, { error: err.message, fields: err.fields });
        if (err instanceof discounts.DiscountError) return json(res, err.status, { error: err.message, fields: err.fields });
        throw err;
      }
    }

    if (route === "POST /api/auth/signup") {
      const body = await readJson(req);
      if (auth.rateLimited("signup:" + ip, 20)) return json(res, 429, { error: "Too many attempts. Try again in a few minutes." });
      const { errors, values } = auth.validateSignup(body || {});
      if (Object.keys(errors).length) return json(res, 400, { error: "Check the highlighted fields.", fields: errors });
      const created = auth.createUser(db, values);
      if (!created) return json(res, 409, { error: "An account with this email already exists. Try signing in.", fields: { email: "Already registered." } });
      return startSession(res, created, 201);
    }

    if (route === "POST /api/auth/login") {
      const body = (await readJson(req)) || {};
      if (auth.rateLimited("login:" + ip + ":" + auth.normalizeEmail(body.email))) {
        return json(res, 429, { error: "Too many attempts. Try again in a few minutes." });
      }
      const found = auth.authenticate(db, body.email, body.password);
      if (!found) return json(res, 401, { error: "That email and password don't match an account." });
      if (token) auth.destroySession(db, token); // never reuse a session across logins
      return startSession(res, found, 200);
    }

    if (route === "POST /api/auth/logout") {
      auth.destroySession(db, token);
      res.setHeader("Set-Cookie", auth.clearCookie(secureCookies));
      res.writeHead(204).end();
      return;
    }

    // Everything below needs a signed-in user, and only ever sees that user's data.
    if (url.pathname === "/api/orders" || url.pathname.startsWith("/api/orders/")) {
      if (!user) return json(res, 401, { error: "Sign in to continue." });

      if (route === "GET /api/orders") return json(res, 200, { orders: orders.listOrders(db, user.id) });

      if (route === "POST /api/orders") {
        // Orders come from confirmed payments (the webhook above), never straight from the browser.
        if (!unpaidOrders) return json(res, 410, { error: "Orders are placed through checkout once payment is confirmed." });
        const body = await readJson(req);
        try {
          const order = orders.createUnpaidOrder(db, user, body);
          broadcastProducts(order.items.map((i) => i.product_id)); // stock went down
          return json(res, 201, { order });
        } catch (err) {
          if (err instanceof orders.OrderError) return json(res, err.status, { error: err.message, fields: err.details });
          throw err;
        }
      }

      const m = url.pathname.match(/^\/api\/orders\/([0-9a-f-]{36})$/i);
      if (req.method === "GET" && m) {
        const order = orders.getOrder(db, user.id, m[1]);
        // 404, not 403, for someone else's order: don't confirm that it exists.
        return order ? json(res, 200, { order }) : json(res, 404, { error: "Order not found." });
      }
    }

    return json(res, 404, { error: "Not found." });
  }

  function startSession(res, user, status) {
    const s = auth.createSession(db, user.id);
    res.setHeader("Set-Cookie", auth.sessionCookie(s.token, s.expires, secureCookies));
    return json(res, status, { user: publicUser(user) });
  }

  async function adminApi(req, res, url, user) {
    const route = req.method + " " + url.pathname;
    if (route === "GET /api/admin/summary") return json(res, 200, admin.summary(db));
    if (route === "GET /api/admin/orders") return json(res, 200, { orders: admin.listOrders(db, { status: url.searchParams.get("status") }), statuses: orders.STATUSES });
    if (route === "GET /api/admin/products") return json(res, 200, { products: admin.listProducts(db), low_stock_threshold: admin.LOW_STOCK });

    let m = url.pathname.match(/^\/api\/admin\/orders\/([0-9a-f-]{36})$/i);
    if (req.method === "PATCH" && m) {
      const body = (await readJson(req)) || {};
      return json(res, 200, { order: admin.setOrderStatus(db, user, m[1], body.status) });
    }
    if (route === "GET /api/admin/discounts") return json(res, 200, { discounts: discounts.list(db) });
    if (route === "POST /api/admin/discounts") return json(res, 201, { discount: discounts.create(db, user, await readJson(req)) });
    m = url.pathname.match(/^\/api\/admin\/discounts\/([0-9a-f-]{36})$/i);
    if (req.method === "PATCH" && m) {
      const body = (await readJson(req)) || {};
      return json(res, 200, { discount: discounts.setActive(db, user, m[1], body.active) });
    }
    m = url.pathname.match(/^\/api\/admin\/products\/([A-Za-z0-9-]{1,32})$/);
    if (req.method === "PATCH" && m) {
      const product = admin.updateProduct(db, user, m[1], await readJson(req));
      broadcastProducts([product.product_id]);
      return json(res, 200, { product });
    }
    return json(res, 404, { error: "Not found." });
  }

  server.locals = { db, payments: pay }; // for tests and tooling
  server.paymentMode = pay.mode;
  server.on("close", () => {
    clearInterval(heartbeat);
    for (const r of streams) r.end();
    db.close();
  });
  return server;
}

function publicUser(u) { return u ? { id: u.id, name: u.name, email: u.email, role: u.role, created_at: u.created_at } : null; }
function publicProduct(p) {
  return { product_id: p.product_id, title: p.title, description: p.description, price: p.price, category: p.category, image: p.image, stock_count: p.stock_count };
}

// ---- Static files ------------------------------------------------------------------
function serveStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { Allow: "GET, HEAD" }).end(); return; }
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch (e) { return notFound(res); }
  if (rel.endsWith("/")) rel += "index.html";
  const segments = rel.split("/").filter(Boolean);
  if (segments.some((s) => s.startsWith(".") || s.includes("\\")) || PRIVATE_DIRS.has(segments[0])) return notFound(res);
  const file = path.resolve(ROOT, ...segments);
  if (!file.startsWith(ROOT + path.sep)) return notFound(res);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return notFound(res);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound(res);
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": st.size,
      "Cache-Control": type.startsWith("text/html") ? "no-cache" : "public, max-age=300"
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
}
function notFound(res) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found"); }

// ---- Helpers ------------------------------------------------------------------------
function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}
function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > -1 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error("Body too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error("Body too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve(null);
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch (e) { resolve(null); }
    });
    req.on("error", reject);
  });
}

module.exports = { createServer };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || "127.0.0.1";
  const server = createServer();
  // Hosts without a shell (such as Render's free plan) can't run `npm run admin`. Setting
  // ADMIN_EMAIL and ADMIN_PASSWORD makes sure that account exists and is an admin at startup.
  // An existing account is promoted; its password is left as it is.
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const { errors, values } = auth.validateSignup({ name: process.env.ADMIN_NAME || "Store admin", email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
    if (Object.keys(errors).length) console.error("ADMIN_EMAIL / ADMIN_PASSWORD ignored:", Object.values(errors).join(" "));
    else {
      const db = server.locals.db;
      const created = auth.createUser(db, values);
      db.prepare("UPDATE users SET role = 'admin' WHERE email = ? COLLATE NOCASE").run(values.email);
      console.log(`Admin account ${created ? "created" : "ready"}: ${values.email}`);
    }
  }
  server.listen(port, host, () => {
    console.log(`Halden store running at http://${host === "0.0.0.0" ? "localhost" : host}:${port}`);
    console.log(server.paymentMode === "stripe"
      ? "Payments: Stripe (test mode). Webhook endpoint: POST /api/stripe/webhook"
      : "Payments: DEMO mode (no Stripe keys set). Checkout uses a stand-in for Stripe; no card is charged.");
  });
}
