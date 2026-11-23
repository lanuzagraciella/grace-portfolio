"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/pricing";
import { useCart } from "../cart/CartContext";
import { MiniReceipt } from "./MiniReceipt";

/**
 * Compact running total pinned to the bottom of the basket panel. It expands
 * into the full running receipt so the basket can fill the side panel.
 */
export function BasketTicket() {
  const { priced, ready } = useCart();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const count = ready ? priced.itemCount : 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, [open]);

  return (
    <div ref={ref} className="relative mx-auto w-full max-w-[380px]">
      <AnimatePresence>
        {open && (
          <motion.div
            id="basket-receipt"
            className="absolute inset-x-0 bottom-full z-50 mb-3 max-h-[70dvh] overflow-y-auto"
            initial={{ opacity: 0, y: 20, scaleY: 0.9 }} animate={{ opacity: 1, y: 0, scaleY: 1 }} exit={{ opacity: 0, y: 20 }}
            style={{ transformOrigin: "bottom" }}
          >
            <MiniReceipt />
          </motion.div>
        )}
      </AnimatePresence>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="basket-receipt"
        className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-control)] border-[1.5px] border-line bg-paper px-5 py-3.5 font-mono text-sm text-cocoa shadow-[0_12px_28px_-18px_rgb(101_70_53/.6)] transition hover:border-line-strong"
      >
        <span className="font-sans text-[15px] font-semibold tracking-wide text-ink-soft">{count} {count === 1 ? "item" : "items"} · receipt {open ? "▾" : "▴"}</span>
        <motion.span key={priced.totalCents} initial={{ scale: 1.2 }} animate={{ scale: 1 }} className="text-base font-semibold tabular-nums">
          {formatMoney(ready ? priced.totalCents : 0, priced.currency)}
        </motion.span>
      </button>
    </div>
  );
}
