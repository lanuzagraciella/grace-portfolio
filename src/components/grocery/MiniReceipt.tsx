"use client";

import { AnimatePresence, motion } from "motion/react";
import { formatMoney } from "@/lib/pricing";
import { useCart } from "../cart/CartContext";
import { CloseIcon } from "../ui/Icons";
import { CheckoutButton } from "../cart/CheckoutButton";

/** The little running receipt under the basket. Every number comes from priceBasket(). */
export function MiniReceipt() {
  const { priced, remove, ready } = useCart();
  const m = (c: number) => formatMoney(c, priced.currency);

  return (
    <div className="relative mx-auto w-full max-w-[360px] font-mono text-[13px] text-cocoa">
      <div className="rounded-t-md bg-paper px-5 pt-5 pb-4 shadow-[0_14px_30px_-18px_rgb(101_70_53/.6)]">
        <p className="text-center text-[11px] font-semibold uppercase tracking-[0.25em]">your basket</p>
        <p className="mb-3 text-center text-[11px] text-cocoa-soft">— running receipt —</p>
        <ul aria-live="polite" className="space-y-1.5 border-y border-dashed border-cocoa-soft/70 py-3">
          <AnimatePresence initial={false}>
            {ready && priced.lines.map((l) => (
              <motion.li key={l.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }} className="group flex items-start gap-2">
                <span className="flex-1">{l.name}{l.qty > 1 ? ` ×${l.qty}` : ""}</span>
                <span className="tabular-nums">{m(l.lineCents)}</span>
                <button onClick={() => remove(l.id)} className="-mr-1 rounded p-0.5 text-cocoa-soft hover:bg-blush hover:text-cocoa" aria-label={`Remove ${l.name}`}>
                  <CloseIcon width={14} height={14} strokeWidth={2.5} />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
          {(!ready || priced.lines.length === 0) && <li className="text-center text-cocoa-soft">nothing yet…</li>}
        </ul>
        <dl className="mt-3 space-y-1">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{m(priced.subtotalCents)}</dd></div>
          {priced.discounts.length === 0 ? (
            <div className="flex justify-between text-cocoa-soft"><dt>Discount</dt><dd className="tabular-nums">{m(0)}</dd></div>
          ) : priced.discounts.map((d) => (
            <div key={d.id} className="flex justify-between text-terracotta-ink"><dt>{d.label}</dt><dd className="tabular-nums">-{m(d.amountCents)}</dd></div>
          ))}
          <div className="flex justify-between border-t border-cocoa pt-2 text-base font-semibold">
            <dt>Total</dt>
            <motion.dd key={priced.totalCents} initial={{ scale: 1.25, color: "#b65d3d" }} animate={{ scale: 1, color: "#654635" }} className="tabular-nums">{m(priced.totalCents)}</motion.dd>
          </div>
        </dl>
        {priced.discounts.length === 0 && priced.lines.some((l) => l.kind === "sticker") && (
          <p className="mt-2 text-center text-[11px] text-olive-deep">tip: 5+ stickers = 10% off</p>
        )}
        <div className="mt-4"><CheckoutButton /></div>
      </div>
      {/* torn edge */}
      <div aria-hidden className="h-3 w-full" style={{ background: "linear-gradient(-45deg, transparent 6px, var(--color-paper) 0) 0 0/12px 12px repeat-x, linear-gradient(45deg, transparent 6px, var(--color-paper) 0) 0 0/12px 12px repeat-x" }} />
    </div>
  );
}
