"use client";

import { useDroppable } from "@dnd-kit/core";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { catalog, getProduct } from "@/lib/catalog";
import { useCart } from "../cart/CartContext";
import { CloseIcon } from "../ui/Icons";
import { BASKET_ASPECT, BasketArt } from "./BasketArt";

/** Hand-placed landing spots (centre %, tilt) across the tall basket floor. */
const SLOTS: [number, number, number][] = [
  [60, 32, 12], [40, 42, -14], [60, 56, -6], [38, 68, 9], [60, 74, 14], [42, 26, 6],
  [50, 46, -18], [46, 80, -8], [64, 44, 7], [36, 54, 15], [56, 22, -10], [52, 66, 4],
];
const slot = (i: number): [number, number, number] => {
  const [x, y, r] = SLOTS[i % SLOTS.length];
  const lap = Math.floor(i / SLOTS.length);
  return [x + lap * 5 - 2, y + lap * 3, r + lap * 7];
};

/** Oval product labels around the rim, like "CHILI PEPPAH" / "GINGER" in the reference. */
const LABEL_SPOTS = [
  { style: { left: "-4%", top: "30%" }, rot: -8 },
  { style: { right: "-3%", top: "14%" }, rot: 7 },
  { style: { left: "-5%", top: "70%" }, rot: 5 },
  { style: { right: "-4%", top: "64%" }, rot: -6 },
];
const AISLE_LABEL: Record<string, string> = {
  butter: "bg-butter text-cocoa",
  terracotta: "bg-terracotta text-paper",
  olive: "bg-olive-deep text-paper",
  burnt: "bg-burnt text-paper",
  blush: "bg-[#8fb6d9] text-paper",
};

export function Basket({ droppable = true, compact = false }: { droppable?: boolean; compact?: boolean }) {
  const { lines, remove, lastAdded, ready } = useCart();
  const { setNodeRef, isOver } = useDroppable({ id: droppable ? "basket" : "basket-preview", disabled: !droppable });
  const reduce = useReducedMotion();
  const bounce = useAnimationControls();

  useEffect(() => {
    if (!lastAdded || reduce) return;
    void bounce.start({ scale: [1, 0.97, 1.015, 1], y: [0, 8, -2, 0], transition: { duration: 0.55, delay: 0.18 } });
  }, [lastAdded, bounce, reduce]);

  const labelled = ready ? [...lines].reverse().slice(0, LABEL_SPOTS.length) : [];

  return (
    <motion.div
      ref={setNodeRef}
      animate={bounce}
      className={`relative ${BASKET_ASPECT} ${compact ? "mx-auto w-[min(78vw,320px)]" : "h-full max-h-full max-w-full"}`}
      data-over={isOver || undefined}
    >
      <motion.div className="h-full w-full" animate={{ scale: isOver ? 1.025 : 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
        <BasketArt glow={isOver} />
      </motion.div>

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
                className="group absolute w-[40%]"
                style={{ left: `${x - 20}%`, top: `${y - 15}%`, zIndex: 10 + i }}
                initial={reduce ? false : isNew ? { y: -180, scale: 1.3, opacity: 0, rotate: r - 25 } : { opacity: 0, scale: 0.85 }}
                animate={{ y: 0, scale: 1, opacity: 1, rotate: r }}
                exit={reduce ? { opacity: 0 } : { scale: 0.5, opacity: 0, y: -40, rotate: r + 30, transition: { duration: 0.25 } }}
                transition={{ type: "spring", stiffness: 240, damping: 15, mass: 0.9 }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt="" draggable={false} className="sticker-img pointer-events-none w-full select-none" />
                {p.kind === "bundle" && (
                  <span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-olive px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-paper">bundle</span>
                )}
                <button
                  onClick={() => remove(l.id)}
                  className="absolute right-[8%] top-[8%] grid h-8 w-8 place-items-center rounded-full border-2 border-cocoa bg-paper text-cocoa opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  aria-label={`Remove ${p.name} from basket`}
                >
                  <CloseIcon width={15} height={15} strokeWidth={3} />
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>

      {ready && lines.length === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <p className="hand -rotate-3 rounded-3xl bg-paper/90 px-6 py-3 text-center text-[28px] leading-tight text-olive-deep shadow-sm">
            {droppable ? "drag goodies in here" : "your basket is empty"}
            <span className="block text-xl text-cocoa-soft">{droppable ? "(or tap “add”)" : "pop back to the shelves!"}</span>
          </p>
        </div>
      )}

      {/* rim labels */}
      <AnimatePresence>
        {(labelled.length ? labelled.map((l) => getProduct(l.id)) : []).map((p, i) => {
          if (!p) return null;
          const spot = LABEL_SPOTS[i];
          const aisle = catalog.aisles.find((a) => a.id === p.aisle);
          return (
            <motion.span
              key={p.id}
              aria-hidden
              className={`oval-label pointer-events-none absolute z-40 max-w-[44%] text-center ${compact ? "text-[9px]" : "text-[11px]"} ${AISLE_LABEL[aisle?.color ?? "olive"]}`}
              style={spot.style}
              initial={{ scale: 0, rotate: spot.rot - 20 }}
              animate={{ scale: 1, rotate: spot.rot }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 16, delay: 0.25 }}
            >
              {p.shortName ?? p.name}
            </motion.span>
          );
        })}
      </AnimatePresence>
      {ready && lines.length === 0 && (
        <span aria-hidden className="oval-label pointer-events-none absolute -left-[6%] top-[30%] -rotate-8 bg-terracotta text-[11px] text-paper">fresh picks</span>
      )}
    </motion.div>
  );
}
