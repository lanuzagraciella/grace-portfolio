"use client";

import { useDroppable } from "@dnd-kit/core";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { getProduct } from "@/lib/catalog";
import { useCart } from "../cart/CartContext";
import { CloseIcon } from "../ui/Icons";
import { BasketArt } from "./BasketArt";

/** Hand-placed landing spots (percent of basket box + tilt), so goods overlap nicely. */
const SLOTS: [number, number, number][] = [
  [36, 40, -10], [63, 36, 9], [48, 60, -3], [72, 62, 13], [28, 64, 7], [55, 42, -15],
  [38, 26, 5], [68, 24, -7], [60, 76, 4], [30, 48, -6], [78, 44, 11], [44, 78, -9],
];
const slot = (i: number): [number, number, number] => {
  const [x, y, r] = SLOTS[i % SLOTS.length];
  const lap = Math.floor(i / SLOTS.length);
  return [x + lap * 4 - 2, y - lap * 5, r + lap * 6];
};

export function Basket({ droppable = true, compact = false }: { droppable?: boolean; compact?: boolean }) {
  const { lines, remove, lastAdded, ready } = useCart();
  const { setNodeRef, isOver } = useDroppable({ id: droppable ? "basket" : "basket-preview", disabled: !droppable });
  const reduce = useReducedMotion();
  const bounce = useAnimationControls();

  useEffect(() => {
    if (!lastAdded || reduce) return;
    void bounce.start({ scale: [1, 0.965, 1.02, 1], y: [0, 6, -2, 0], transition: { duration: 0.55, delay: 0.18 } });
  }, [lastAdded, bounce, reduce]);

  return (
    <motion.div
      ref={setNodeRef}
      animate={bounce}
      className={`relative mx-auto w-full ${compact ? "max-w-[340px]" : "max-w-[440px]"}`}
      data-over={isOver || undefined}
    >
      <motion.div animate={{ scale: isOver ? 1.03 : 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
        <BasketArt glow={isOver} />
      </motion.div>

      {/* goods layer: matches the basket floor area */}
      <ul className="absolute inset-0" aria-label="Items in your basket">
        <AnimatePresence>
          {ready && lines.map((l, i) => {
            const p = getProduct(l.id);
            if (!p) return null;
            const [x, y, r] = slot(i);
            const isNew = lastAdded?.id === l.id && Date.now() - lastAdded.at < 1500;
            return (
              <motion.li
                key={l.id}
                className="group absolute w-[27%]"
                style={{ left: `${x - 13.5}%`, top: `${y - 13.5}%`, zIndex: 10 + i }}
                initial={reduce ? false : isNew ? { y: -150, scale: 1.35, opacity: 0, rotate: r - 25 } : { opacity: 0, scale: 0.8 }}
                animate={{ y: 0, scale: 1, opacity: 1, rotate: r }}
                exit={reduce ? { opacity: 0 } : { scale: 0.5, opacity: 0, y: -40, rotate: r + 30, transition: { duration: 0.25 } }}
                transition={{ type: "spring", stiffness: 260, damping: 15, mass: 0.9 }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt="" draggable={false} className="sticker-img pointer-events-none w-full select-none" />
                {p.kind === "bundle" && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-olive px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-paper">bundle</span>
                )}
                <button
                  onClick={() => remove(l.id)}
                  className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full border-2 border-cocoa bg-paper text-cocoa opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  aria-label={`Remove ${p.name} from basket`}
                >
                  <CloseIcon width={14} height={14} strokeWidth={3} />
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>

      {ready && lines.length === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <p className="hand -rotate-3 px-10 text-center text-[26px] leading-tight text-olive-deep">
            {droppable ? "drag goodies in here" : "your basket is empty"}
            <span className="block text-xl text-cocoa-soft">{droppable ? "(or tap “add”)" : "pop back to the shelves!"}</span>
          </p>
        </div>
      )}

      {/* decorative grocery labels, like the reference */}
      <span aria-hidden className="oval-label pointer-events-none absolute -left-2 top-[14%] -rotate-12 bg-terracotta text-[10px] text-paper">fresh picks</span>
      <span aria-hidden className="oval-label pointer-events-none absolute -right-3 bottom-[16%] rotate-12 bg-olive-deep text-[10px] text-paper">
        {lines.length} {lines.length === 1 ? "item" : "items"}
      </span>
    </motion.div>
  );
}
