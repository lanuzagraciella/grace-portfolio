"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { formatMoney } from "@/lib/pricing";
import { site } from "@/content/site";
import type { OrderData } from "./types";

export type PrintPhase = "enter" | "printing" | "cut" | "done";

/**
 * Receipt printer modelled on the "receipt print" reference: a dark rounded
 * printer bar with a paper slot, and a white thermal receipt that feeds down
 * out of it, then is cut & torn. Only rendered for server-verified paid
 * orders; a replay reprints the same order and never charges again.
 */
export function ReceiptPrinter({
  order, barcodeSvg, barcodeText, reprint, onPhase,
}: {
  order: OrderData; barcodeSvg: string; barcodeText: string; reprint: boolean; onPhase: (p: PrintPhase) => void;
}) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<PrintPhase>(reduce ? "done" : "enter");

  useEffect(() => onPhase(phase), [phase, onPhase]);
  useEffect(() => {
    if (reduce) return setPhase("done");
    if (phase === "enter") { const t = setTimeout(() => setPhase("printing"), 700); return () => clearTimeout(t); }
    if (phase === "cut") { const t = setTimeout(() => setPhase("done"), 650); return () => clearTimeout(t); }
  }, [phase, reduce]);

  const printing = phase === "printing";

  return (
    <div className="relative mx-auto w-full max-w-[400px]" aria-busy={phase !== "done"}>
      <p className="sr-only" aria-live="polite">{phase === "done" ? `Receipt for order ${order.number} printed.` : "Printing your receipt…"}</p>

      {/* ---------- printer bar ---------- */}
      <motion.div
        className="no-print relative z-20 px-1"
        initial={reduce ? false : { opacity: 0, y: -24 }}
        animate={{ opacity: 1, y: 0, x: printing ? [0, -0.6, 0.6, 0] : 0 }}
        transition={printing ? { x: { duration: 0.14, repeat: Infinity }, default: { duration: 0.45 } } : { duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="relative h-[68px] rounded-[22px] bg-gradient-to-b from-[#3a4256] via-[#1f2533] to-[#121620] shadow-[0_18px_26px_-12px_rgb(15_18_28/.55),inset_0_1px_0_rgb(255_255_255/.18)]">
          {/* glossy highlight */}
          <div className="absolute left-1/2 top-[7px] h-[3px] w-[62%] -translate-x-1/2 rounded-full bg-gradient-to-r from-transparent via-white/60 to-transparent" />
          {/* status light */}
          <span
            className="absolute right-5 top-[14px] h-[7px] w-[7px] rounded-full"
            style={{
              background: phase === "enter" ? "#f2c14e" : "#5bd47e",
              boxShadow: `0 0 8px 2px ${phase === "enter" ? "#f2c14e" : "#5bd47e"}`,
              animation: printing || phase === "enter" ? "blink .45s steps(2) infinite" : undefined,
            }}
          />
          {/* slot */}
          <div className="absolute inset-x-0 bottom-[12px] h-[2px] bg-white/25" />
          <div className="absolute inset-x-[6px] bottom-[6px] h-[6px] rounded-b-[18px] bg-[#0b0e14]" />
          <div className="absolute bottom-[10px] left-[14%] h-[6px] w-[3px] rounded bg-white/30" />
          <div className="absolute bottom-[10px] right-[14%] h-[6px] w-[3px] rounded bg-white/30" />
        </div>
      </motion.div>

      {/* ---------- paper, fed out of the slot ---------- */}
      <div className="relative mx-auto -mt-[10px] w-[82%] overflow-hidden pb-8 print:mt-0 print:w-full print:overflow-visible">
        <div aria-hidden className="no-print pointer-events-none absolute inset-x-0 top-0 z-10 h-4 bg-gradient-to-b from-black/25 to-transparent" />
        <motion.div
          initial={reduce ? false : { y: "-101%" }}
          animate={
            phase === "enter" ? { y: "-101%" }
              : phase === "printing" ? { y: "0%" }
                : { y: reduce ? 0 : [0, 10, 6], rotate: reduce ? 0 : [0, 0.8, 0] }
          }
          transition={phase === "printing" ? { duration: 3.8, ease: [0.45, 0.05, 0.4, 1] } : { duration: 0.55, ease: "easeOut" }}
          onAnimationComplete={() => phase === "printing" && setPhase("cut")}
        >
          <ReceiptPaper order={order} barcodeSvg={barcodeSvg} barcodeText={barcodeText} reprint={reprint} />
        </motion.div>
      </div>
    </div>
  );
}

function ordinalDate(iso: string) {
  const d = new Date(iso);
  const n = d.getDate();
  const suf = n % 10 === 1 && n !== 11 ? "ST" : n % 10 === 2 && n !== 12 ? "ND" : n % 10 === 3 && n !== 13 ? "RD" : "TH";
  return `${n}${suf} ${d.toLocaleString("en-US", { month: "long" }).toUpperCase()} ${d.getFullYear()}`;
}

function ReceiptPaper({ order, barcodeSvg, barcodeText, reprint }: { order: OrderData; barcodeSvg: string; barcodeText: string; reprint: boolean }) {
  const m = (c: number) => formatMoney(c, order.currency);
  const Row = ({ l, r, className = "" }: { l: React.ReactNode; r: React.ReactNode; className?: string }) => (
    <div className={`flex items-baseline justify-between gap-3 ${className}`}><span>{l}</span><span className="shrink-0 tabular-nums">{r}</span></div>
  );
  const card = order.paymentSummary;

  return (
    <div className="relative font-mono text-[12px] tracking-[0.02em] text-[#1f2430]">
      <div className="bg-white px-[22px] pb-4 pt-5 shadow-[0_22px_40px_-22px_rgb(15_18_28/.45)]">
        {/* header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[15px] font-semibold uppercase tracking-[0.12em] text-terracotta">{site.name}</p>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#5b6070]">Digital goodies receipt</p>
          </div>
          <ShopMark />
        </div>
        {(reprint || order.test) && (
          <p className="mt-2 text-[10px] uppercase tracking-[0.14em] text-[#8a8f9c]">
            {order.test ? "Test order · no money moved" : ""}{order.test && reprint ? " · " : ""}{reprint ? "Reprint · not a new charge" : ""}
          </p>
        )}

        {/* client strip */}
        <div className="mt-3 flex items-center justify-between rounded-[3px] bg-[#f1f2f4] px-3 py-1.5 text-[11px] font-semibold uppercase">
          <span>Order: {order.number}</span>
          <span className="normal-case">{card ? `${card.method} •••• ${card.last4 ?? ""}` : "Paid"}</span>
        </div>

        {/* big total */}
        <p className="mt-3 text-[30px] font-semibold leading-none tracking-tight">{m(order.totalCents)}</p>
        <p className="mt-2 text-[10.5px] uppercase tracking-[0.14em] text-[#5b6070]">{ordinalDate(order.paidAt ?? order.createdAt)} | Order paid</p>

        <div className="my-3 border-t border-dashed border-[#c9ccd3]" />
        <div className="space-y-2">
          {order.lines.map((l) => (
            <Row key={l.id} l={`${l.qty}X ${l.name}`} r={m(l.lineCents)} />
          ))}
        </div>
        <div className="my-3 border-t border-dashed border-[#c9ccd3]" />

        <div className="space-y-1.5 text-[#3b404d]">
          <Row l="Subtotal" r={m(order.subtotalCents)} />
          {order.discounts.length === 0
            ? <Row l="Discount" r={m(0)} />
            : order.discounts.map((d) => <Row key={d.id} l="Discount (Promo)" r={`-${m(d.amountCents)}`} className="[&>span:last-child]:text-[#d9483b]" />)}
          <Row l="Payment status" r="CONFIRMED" />
        </div>

        <div className="my-3 border-t border-[#1f2430]/70" />
        <Row l={<b className="text-[13px] tracking-[0.1em]">GRAND TOTAL</b>} r={<b className="text-[13px]">{m(order.totalCents)}</b>} />

        <p className="mx-auto mt-4 max-w-[90%] text-center text-[11px] uppercase leading-relaxed tracking-[0.16em]">
          Thank you for shopping with {site.shortName}! Your digital goodies are ready.
        </p>

        <div className="mx-auto mt-4 h-[52px] w-[88%] [&_svg]:h-full [&_svg]:w-full" role="img" aria-label={`Barcode for order reference ${barcodeText}`}
          dangerouslySetInnerHTML={{ __html: barcodeSvg.replace("<svg", '<svg preserveAspectRatio="none"') }} />
        <p className="mt-1 text-center text-[10px] tracking-[0.25em] text-[#5b6070]">{barcodeText}</p>
      </div>
      {/* torn edge */}
      <div aria-hidden className="h-[9px] w-full" style={{ background: "linear-gradient(135deg, #fff 50%, transparent 50%) 0 0/10px 10px repeat-x, linear-gradient(225deg, #fff 50%, transparent 50%) 0 0/10px 10px repeat-x" }} />
    </div>
  );
}

/** Small brand mark in the receipt corner (stands in for a logo file). */
function ShopMark() {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0" aria-hidden>
      <defs>
        <linearGradient id="mk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d98056" /><stop offset="1" stopColor="#9a4a2e" /></linearGradient>
      </defs>
      <path d="M7 15h26l-3 17a3 3 0 0 1-3 2.5H13A3 3 0 0 1 10 32z" fill="url(#mk)" />
      <path d="M13 15l5-8M27 15l-5-8" stroke="#9a4a2e" strokeWidth="3" strokeLinecap="round" />
      <path d="M15 20v9M20 20v9M25 20v9" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".8" />
    </svg>
  );
}
