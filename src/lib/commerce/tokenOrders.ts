import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getProduct } from "../catalog";
import type { PricedBasket } from "../pricing";
import type { Order, OrderStatus } from "./orders";

/**
 * PREVIEW-ONLY order store. On serverless hosting each route can run on a
 * different machine, so the dev JSON file can't be shared. Here a test order
 * lives entirely inside its reference: a compact payload signed with
 * DOWNLOAD_SIGNING_SECRET, so it can't be forged or edited. Changing status
 * (pending → paid) mints a new reference. Real orders will live in the
 * payment provider / a database once one is chosen.
 */
interface Packed {
  v: 1;
  n: number; // order number
  s: OrderStatus;
  c: string; // createdAt (ms)
  p?: string; // paidAt (ms)
  pv: string; // provider
  l: [string, number, number][]; // id, qty, unitCents
  d: [string, string, number][]; // discount id, label, amount
  t: number; // total
  cur: string;
  k: string; // nonce, keeps refs unguessable
}

function key() {
  const s = process.env.DOWNLOAD_SIGNING_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("DOWNLOAD_SIGNING_SECRET must be set");
  return "dev-only-insecure-download-secret";
}
const mac = (body: string) => createHmac("sha256", key()).update(`order.${body}`).digest("base64url").slice(0, 32);

function pack(p: Packed) {
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `${body}.${mac(body)}`;
}
function unpack(ref: string): Packed | undefined {
  const [body, sig] = ref.split(".");
  if (!body || !sig || ref.length > 4000) return undefined;
  const a = Buffer.from(mac(body)), b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return undefined;
  try { return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Packed; } catch { return undefined; }
}

function toOrder(ref: string, p: Packed): Order {
  const lines = p.l.map(([id, qty, unitCents]) => {
    const prod = getProduct(id);
    return { id, name: prod?.name ?? id, qty, unitCents, lineCents: qty * unitCents, kind: prod?.kind ?? "sticker" };
  });
  const discounts = p.d.map(([id, label, amountCents]) => ({ id, label, amountCents }));
  const subtotalCents = lines.reduce((s, l) => s + l.lineCents, 0);
  return {
    ref, number: p.n, status: p.s, provider: p.pv,
    createdAt: new Date(Number(p.c)).toISOString(),
    paidAt: p.p ? new Date(Number(p.p)).toISOString() : undefined,
    fulfilledAt: p.p ? new Date(Number(p.p)).toISOString() : undefined,
    paymentSummary: p.s === "paid" ? { method: "Test card", last4: "4242" } : undefined,
    lines, subtotalCents, discounts,
    discountCents: discounts.reduce((s, d) => s + d.amountCents, 0),
    totalCents: p.t, currency: p.cur,
  };
}

export function tokenCreateOrder(basket: PricedBasket, provider: string): Order {
  const now = Date.now();
  const p: Packed = {
    v: 1, n: Number(String(Math.floor(now / 1000)).slice(-6)), s: "pending", c: String(now), pv: provider,
    l: basket.lines.map((l) => [l.id, l.qty, l.unitCents]),
    d: basket.discounts.map((d) => [d.id, d.label, d.amountCents]),
    t: basket.totalCents, cur: basket.currency, k: randomBytes(9).toString("base64url"),
  };
  return toOrder(pack(p), p);
}

export function tokenGetOrder(ref: string): Order | undefined {
  const p = unpack(ref);
  return p ? toOrder(ref, p) : undefined;
}

export function tokenSetStatus(ref: string, status: "paid" | "failed"): Order | undefined {
  const p = unpack(ref);
  if (!p) return undefined;
  if (p.s !== "pending") return toOrder(ref, p); // idempotent
  const next: Packed = { ...p, s: status, p: status === "paid" ? String(Date.now()) : undefined };
  return toOrder(pack(next), next);
}
