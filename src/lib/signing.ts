import { createHmac, timingSafeEqual } from "node:crypto";

const DAY = 24 * 60 * 60 * 1000;

function secret() {
  const s = process.env.DOWNLOAD_SIGNING_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("DOWNLOAD_SIGNING_SECRET must be set (16+ chars) in production");
  }
  return "dev-only-insecure-download-secret";
}

const mac = (payload: string, key: string) => createHmac("sha256", key).update(payload).digest("base64url");

/** Signs a download for one item of one order, valid for `ttlMs`. */
export function signDownload(ref: string, item: string, ttlMs = DAY, now = Date.now(), key = secret()) {
  const exp = now + ttlMs;
  return { ref, item, exp, sig: mac(`${ref}.${item}.${exp}`, key) };
}

export function verifyDownload(
  q: { ref: string; item: string; exp: number; sig: string },
  now = Date.now(),
  key = secret(),
): boolean {
  if (!q.ref || !q.item || !q.sig || !Number.isFinite(q.exp) || q.exp < now) return false;
  const expected = Buffer.from(mac(`${q.ref}.${q.item}.${q.exp}`, key));
  const given = Buffer.from(q.sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
