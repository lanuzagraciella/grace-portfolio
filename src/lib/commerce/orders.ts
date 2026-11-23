import "server-only";
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { PricedBasket, PricedLine } from "../pricing";
import { tokenCreateOrder, tokenGetOrder, tokenSetStatus } from "./tokenOrders";

export type OrderStatus = "pending" | "paid" | "failed";

export interface Order {
  ref: string; // unguessable, used in URLs
  number: number; // human-friendly, shown as #000001
  status: OrderStatus;
  provider: string;
  providerRef?: string;
  createdAt: string;
  paidAt?: string;
  failedAt?: string;
  fulfilledAt?: string;
  email?: string;
  /** Only ever a brand + last 4 from the provider. Never a full card. */
  paymentSummary?: { method: string; last4?: string };
  lines: PricedLine[];
  subtotalCents: number;
  discounts: PricedBasket["discounts"];
  discountCents: number;
  totalCents: number;
  currency: string;
}

/* ---------------------------------------------------------------------
   Development store: one JSON file in .data/. It is deliberately simple
   and is NOT for production (serverless file systems are read-only or
   ephemeral). When a real provider is chosen, orders come from that
   provider or a database behind this same set of functions.
---------------------------------------------------------------------- */
const DIR = path.join(process.cwd(), ".data");
const FILE = path.join(DIR, "orders.json");
let queue: Promise<unknown> = Promise.resolve();

async function readAll(): Promise<Order[]> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as Order[];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}
async function writeAll(orders: Order[]) {
  await fs.mkdir(DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(orders, null, 2));
  await fs.rename(tmp, FILE);
}
/** Serialises read-modify-write so concurrent requests can't clobber each other. */
function mutate<T>(fn: (orders: Order[]) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const orders = await readAll();
    const out = await fn(orders);
    await writeAll(orders);
    return out;
  });
  queue = run.catch(() => undefined);
  return run;
}

function fileCreateOrder(basket: PricedBasket, provider: string): Promise<Order> {
  return mutate((orders) => {
    const order: Order = {
      ref: randomBytes(18).toString("base64url"),
      number: orders.reduce((m, o) => Math.max(m, o.number), 0) + 1,
      status: "pending",
      provider,
      createdAt: new Date().toISOString(),
      lines: basket.lines,
      subtotalCents: basket.subtotalCents,
      discounts: basket.discounts,
      discountCents: basket.discountCents,
      totalCents: basket.totalCents,
      currency: basket.currency,
    };
    orders.push(order);
    return order;
  });
}

async function fileGetOrder(ref: string): Promise<Order | undefined> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(ref)) return undefined;
  return (await readAll()).find((o) => o.ref === ref);
}

/**
 * Called only from a trusted server path (provider webhook / provider API
 * verification). Idempotent: a second "paid" event for the same order is
 * a no-op, so fulfilment can never run twice.
 */
function fileMarkPaid(
  ref: string,
  info: { providerRef?: string; amountCents: number; currency: string; paymentSummary?: Order["paymentSummary"]; email?: string },
): Promise<{ order?: Order; changed: boolean; error?: string }> {
  return mutate((orders) => {
    const order = orders.find((o) => o.ref === ref);
    if (!order) return { changed: false, error: "not_found" };
    if (order.status === "paid") return { order, changed: false };
    if (info.amountCents !== order.totalCents || info.currency !== order.currency) {
      return { order, changed: false, error: "amount_mismatch" };
    }
    const now = new Date().toISOString();
    order.status = "paid";
    order.paidAt = now;
    order.fulfilledAt = now;
    order.providerRef = info.providerRef;
    order.paymentSummary = info.paymentSummary;
    order.email = info.email;
    return { order, changed: true };
  });
}

function fileMarkFailed(ref: string): Promise<Order | undefined> {
  return mutate((orders) => {
    const order = orders.find((o) => o.ref === ref);
    if (order && order.status === "pending") {
      order.status = "failed";
      order.failedAt = new Date().toISOString();
    }
    return order;
  });
}

/* ---------------------------------------------------------------------
   Store selection. Hosted previews (Vercel) can't share a local file
   between serverless functions, so they use signed self-contained test
   orders instead. Changing an order's status there returns a NEW ref.
---------------------------------------------------------------------- */
export const usesTokenOrders = () => Boolean(process.env.VERCEL);

export async function createOrder(basket: PricedBasket, provider: string): Promise<Order> {
  return usesTokenOrders() ? tokenCreateOrder(basket, provider) : fileCreateOrder(basket, provider);
}
export async function getOrder(ref: string): Promise<Order | undefined> {
  return usesTokenOrders() ? tokenGetOrder(ref) : fileGetOrder(ref);
}
export async function markPaid(...args: Parameters<typeof fileMarkPaid>): ReturnType<typeof fileMarkPaid> {
  if (!usesTokenOrders()) return fileMarkPaid(...args);
  const [ref, info] = args;
  const cur = tokenGetOrder(ref);
  if (!cur) return { changed: false, error: "not_found" };
  if (cur.status === "paid") return { order: cur, changed: false };
  if (info.amountCents !== cur.totalCents || info.currency !== cur.currency) return { order: cur, changed: false, error: "amount_mismatch" };
  return { order: tokenSetStatus(ref, "paid"), changed: true };
}
export async function markFailed(ref: string): Promise<Order | undefined> {
  return usesTokenOrders() ? tokenSetStatus(ref, "failed") : fileMarkFailed(ref);
}

export const orderNumber = (n: number) => `#${String(n).padStart(6, "0")}`;
