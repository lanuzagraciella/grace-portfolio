"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { formatMoney } from "@/lib/pricing";
import { useCart } from "../cart/CartContext";
import { DownloadIcon, PrintIcon } from "../ui/Icons";
import { ReceiptPrinter, type PrintPhase } from "./ReceiptPrinter";
import type { OrderData } from "./types";

const POLL_MS = 1500;
const GIVE_UP_MS = 90_000;

export function OrderExperience({ refId, barcodeSvg, barcodeText, origin }: { refId: string; barcodeSvg: string; barcodeText: string; origin: string }) {
  const { clear } = useCart();
  const [order, setOrder] = useState<OrderData | null>(null);
  const [state, setState] = useState<"verifying" | "slow" | "paid" | "failed" | "error">("verifying");
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<PrintPhase>("enter");
  const [copied, setCopied] = useState(false);
  const printed = phase === "done";

  // Phase 1 — ask OUR server whether the payment was confirmed. Coming back
  // from a payment page proves nothing on its own.
  useEffect(() => {
    let stop = false;
    const started = Date.now();
    async function tick() {
      try {
        const r = await fetch(`/api/orders/${refId}`, { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const data: OrderData = await r.json();
        if (stop) return;
        setOrder(data);
        if (data.status === "paid") {
          setState("paid");
          try {
            if (localStorage.getItem("grace-pending-order") === refId) {
              clear();
              localStorage.removeItem("grace-pending-order");
            }
          } catch { /* ignore */ }
          return;
        }
        if (data.status === "failed") return setState("failed");
        if (Date.now() - started > GIVE_UP_MS) return setState("slow");
      } catch {
        if (Date.now() - started > GIVE_UP_MS) return setState("error");
      }
      if (!stop) setTimeout(tick, POLL_MS);
    }
    void tick();
    return () => { stop = true; };
  }, [refId, clear]);

  const onPhase = useCallback((p: PrintPhase) => setPhase(p), []);
  const replay = () => setRun((n) => n + 1);
  const copy = async () => {
    if (!order) return;
    const text = [
      `${order.number} — PAID`,
      ...order.lines.map((l) => `${l.qty}x ${l.name}  ${formatMoney(l.lineCents, order.currency)}`),
      `Total paid: ${formatMoney(order.totalCents, order.currency)}`,
      `${origin}/order/${order.ref}`,
    ].join("\n");
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* ignore */ }
  };

  return (
    <div className="min-h-[80vh] bg-[#fbfaf7] px-4 pb-16 pt-10" style={{ backgroundImage: "radial-gradient(60% 45% at 50% 30%, #ffffff 0%, transparent 70%)" }}>
      <AnimatePresence mode="wait">
        {(state === "verifying" || state === "slow") && (
          <motion.div key="verify" exit={{ opacity: 0, y: -10 }} className="card mx-auto mt-10 max-w-md p-8 text-center">
            <div className="mx-auto mb-5 flex justify-center gap-2" aria-hidden>
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="h-3.5 w-3.5 rounded-full bg-terracotta" animate={{ y: [0, -10, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />
              ))}
            </div>
            <h1 className="text-3xl">Confirming your payment…</h1>
            <p className="mt-2 text-cocoa-soft" role="status">
              {state === "slow"
                ? "This is taking longer than usual. You can safely refresh — your order is saved, and you won't be charged twice."
                : "Just checking in with the payment provider. This only takes a moment."}
            </p>
          </motion.div>
        )}

        {state === "failed" && (
          <motion.div key="failed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card mx-auto mt-10 max-w-md p-8 text-center">
            <h1 className="text-3xl">The payment didn&apos;t go through</h1>
            <p className="mt-2 text-cocoa-soft">No money was taken and your basket is still waiting for you.</p>
            <Link href="/checkout" className="btn btn-primary mt-6">Back to my basket</Link>
          </motion.div>
        )}

        {state === "error" && (
          <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card mx-auto mt-10 max-w-md p-8 text-center">
            <h1 className="text-3xl">I can&apos;t reach the till right now</h1>
            <p className="mt-2 text-cocoa-soft">Please refresh in a minute. If you paid, your order is safe and your goodies will be here.</p>
            <button onClick={() => location.reload()} className="btn btn-secondary mt-6">Refresh</button>
          </motion.div>
        )}

        {state === "paid" && order && (
          <motion.div key="paid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto flex max-w-2xl flex-col items-center">
            <ReceiptPrinter key={run} order={order} barcodeSvg={barcodeSvg} barcodeText={barcodeText} reprint={run > 0} onPhase={onPhase} />

            <div className="no-print -mt-2 text-center">
              <AnimatePresence mode="wait">
                <motion.div key={printed ? "done" : "printing"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
                  <h1 className="font-sans text-[28px] font-bold tracking-tight text-[#1f2430]">
                    {printed ? "Receipt Cut & Torn" : phase === "cut" ? "Cutting…" : "Printing your receipt…"}
                  </h1>
                  <p className="mt-1 text-[#6b7080]">{printed ? "Ready to print a fresh copy anytime." : "Payment confirmed — hang tight."}</p>
                </motion.div>
              </AnimatePresence>
              <div className="mt-5 flex justify-center gap-3">
                <button onClick={replay} disabled={!printed}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#e8dccd] bg-gradient-to-b from-[#fffaf3] to-[#f6ece0] px-8 py-3 font-semibold text-[#1f2430] shadow-[0_10px_24px_-12px_rgb(182_93_61/.45)] transition hover:-translate-y-0.5 disabled:cursor-default">
                  <PrintIcon width={20} height={20} /> {printed ? "Print again" : "Printing…"}
                </button>
                <button onClick={copy} className="inline-flex items-center gap-2 rounded-2xl border border-[#e4e5e9] bg-white px-6 py-3 font-semibold text-[#1f2430] transition hover:-translate-y-0.5">
                  <CopyIcon /> {copied ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {printed && (
                <motion.section className="no-print mt-12 w-full space-y-6" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.08 } } }}>
                  <motion.div variants={item} className="flex flex-wrap justify-center gap-3">
                    <a href="#downloads" className="btn btn-primary"><DownloadIcon width={18} height={18} /> Download My Goodies</a>
                    <a href="#order-details" className="btn btn-secondary">View My Order</a>
                    <a href={`/api/orders/${order.ref}/receipt`} className="btn btn-secondary">Save Receipt</a>
                    <button onClick={() => window.print()} className="btn btn-secondary">Print on paper</button>
                    <Link href="/grocery" className="btn btn-olive">Back to Shop</Link>
                  </motion.div>

                  <motion.div variants={item} id="downloads" className="card scroll-mt-6 p-6">
                    <h2 className="text-2xl">Your downloads</h2>
                    <p className="text-sm text-cocoa-soft">File links are private to you and refresh each time you open this page. Bookmark it to come back any time.</p>
                    <ul className="mt-4 divide-y-2 divide-dashed divide-cocoa/15">
                      {order.deliverables.map((d) => <DeliverableRow key={d.itemId} d={d} origin={origin} />)}
                    </ul>
                  </motion.div>

                  <motion.div variants={item} id="order-details" className="card scroll-mt-6 p-6 font-mono text-sm">
                    <h2 className="mb-3 font-display text-2xl">Order details</h2>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                      <dt>Order</dt><dd>{order.number}</dd>
                      <dt>Placed</dt><dd>{new Date(order.createdAt).toLocaleString()}</dd>
                      <dt>Status</dt><dd>Paid{order.test ? " (test mode)" : ""}</dd>
                      <dt>Total</dt><dd>{formatMoney(order.totalCents, order.currency)}</dd>
                    </dl>
                  </motion.div>
                </motion.section>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const CopyIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </svg>
);

const item = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } };

function DeliverableRow({ d, origin }: { d: OrderData["deliverables"][number]; origin: string }) {
  const [copied, setCopied] = useState(false);
  const url = d.href.startsWith("/") && d.kind === "link" ? origin + d.href : d.href;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-display font-semibold text-terracotta-ink">{d.name}</p>
        {d.kind === "link" && <p className="truncate font-mono text-xs text-cocoa-soft">{url}</p>}
        {d.instructions && <p className="text-xs text-cocoa-soft">{d.instructions}</p>}
      </div>
      {d.kind === "file" ? (
        <a href={d.href} download className="btn btn-sm btn-primary"><DownloadIcon width={16} height={16} /> Download</a>
      ) : (
        <div className="flex gap-2">
          <button className="btn btn-sm btn-secondary" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>
            {copied ? "Copied!" : "Copy link"}
          </button>
          <a href={url} target="_blank" rel="noopener" className="btn btn-sm btn-primary">{d.label}</a>
        </div>
      )}
    </li>
  );
}
