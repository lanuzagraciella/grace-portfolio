// Accounts and sessions.
// - Passwords: scrypt with a per-user random salt, compared in constant time.
// - Sessions: 32 random bytes in an HttpOnly, SameSite=Lax cookie; only its SHA-256 is stored.
const crypto = require("crypto");

const SESSION_COOKIE = "atl_session";
const SESSION_DAYS = 30;
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

function verifyPassword(password, stored) {
  const [alg, N, r, p, saltB64, keyB64] = String(stored).split("$");
  if (alg !== "scrypt") return false;
  const expected = Buffer.from(keyB64, "base64");
  const key = crypto.scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, { N: +N, r: +r, p: +p });
  return crypto.timingSafeEqual(key, expected);
}

// A fixed hash to check against when the email doesn't exist, so a login attempt takes
// the same time whether or not the account exists.
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString("hex"));

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

function normalizeEmail(email) { return String(email || "").trim().toLowerCase(); }

function validateSignup({ name, email, password }) {
  const errors = {};
  name = String(name || "").trim();
  email = normalizeEmail(email);
  password = String(password || "");
  if (!name) errors.name = "Enter your name.";
  else if (name.length > 100) errors.name = "Use 100 characters or fewer.";
  if (!email) errors.email = "Enter your email address.";
  else if (email.length > 254 || !EMAIL_RE.test(email)) errors.email = "Enter an email address like name@example.com.";
  if (password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters.`;
  else if (password.length > MAX_PASSWORD) errors.password = `Use ${MAX_PASSWORD} characters or fewer.`;
  return { errors, values: { name, email, password } };
}

function createUser(db, { name, email, password }) {
  // Every new account is a customer. The only way to become an admin is server/admin-cli.js.
  const user = { id: crypto.randomUUID(), email, name, role: "customer", created_at: new Date().toISOString() };
  try {
    db.prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(user.id, email, name, hashPassword(password), user.created_at);
  } catch (err) {
    if (/UNIQUE/.test(err.message)) return null;
    throw err;
  }
  return user;
}

function authenticate(db, email, password) {
  const row = db.prepare("SELECT id, email, name, role, password_hash, created_at FROM users WHERE email = ?").get(normalizeEmail(email));
  const ok = verifyPassword(String(password || ""), row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role, created_at: row.created_at };
}

function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 864e5);
  db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .run(sha256(token), userId, now.toISOString(), expires.toISOString());
  return { token, expires };
}

function userFromSession(db, token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.email, u.name, u.role, u.created_at, s.expires_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?`).get(sha256(token));
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
    return null;
  }
  // Role is read from the users table on every request, so promoting or demoting takes effect at once.
  return { id: row.id, email: row.email, name: row.name, role: row.role, created_at: row.created_at };
}

function destroySession(db, token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

function sessionCookie(token, expires, secure) {
  return [
    `${SESSION_COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax",
    `Expires=${expires.toUTCString()}`, secure ? "Secure" : null
  ].filter(Boolean).join("; ");
}
function clearCookie(secure) {
  return [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0", secure ? "Secure" : null].filter(Boolean).join("; ");
}

// Simple in-memory limiter for login and signup: 10 attempts per IP+email per 15 minutes.
const attempts = new Map();
function rateLimited(key, limit = 10, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.start > windowMs) { attempts.set(key, { start: now, count: 1 }); return false; }
  entry.count++;
  return entry.count > limit;
}

module.exports = {
  SESSION_COOKIE, EMAIL_RE, normalizeEmail, validateSignup, createUser, authenticate,
  createSession, userFromSession, destroySession, sessionCookie, clearCookie, rateLimited
};
