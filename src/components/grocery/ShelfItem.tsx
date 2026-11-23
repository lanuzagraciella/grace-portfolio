"use client";

import { useDraggable } from "@dnd-kit/core";
import { motion, useReducedMotion } from "motion/react";
import type { Product } from "@/lib/types";
import { formatMoney } from "@/lib/pricing";
import { useCart } from "../cart/CartContext";
import { CheckIcon, PlusIcon } from "../ui/Icons";

const tilt = (id: string) => ((id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 7) - 3) * 1.3;

export function ShelfItem({ product, onPreview, currency }: { product: Product; onPreview: (p: Product) => void; currency: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: product.id, data: { product } });
  const { add, has, ready, remove } = useCart();
  const reduce = useReducedMotion();
  const inBasket = ready && has(product.id);
  const label = product.shortName ?? product.name;

  return (
    <li className="relative flex flex-col items-center px-2 pt-6">
      {product.badge && (
        <span className={`oval-label absolute left-2 top-1 z-10 -rotate-6 text-[9px] ${product.badge === "new" ? "bg-olive" : "bg-terracotta"}`}>
          {product.badge === "new" ? "new!" : "fave"}
        </span>
      )}
      {/* The sticker itself: drag it to the basket, or click/press to preview. */}
      <motion.button
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        role="button"
        aria-roledescription="draggable sticker"
        aria-label={`${product.name}, ${formatMoney(product.priceCents, currency)}. Open preview, or drag into the basket.`}
        onClick={() => onPreview(product)}
        className="relative z-[1] w-[78%] max-w-[150px] cursor-grab touch-manipulation rounded-3xl active:cursor-grabbing"
        style={{ rotate: `${tilt(product.id)}deg` }}
        whileHover={reduce ? undefined : { y: -10, scale: 1.06, rotate: 0 }}
        whileFocus={reduce ? undefined : { y: -6, scale: 1.04 }}
        transition={{ type: "spring", stiffness: 400, damping: 14 }}
        animate={{ opacity: isDragging ? 0.35 : 1 }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.image} alt="" draggable={false} className="sticker-img pointer-events-none w-full select-none" loading="lazy" />
      </motion.button>

      {/* shelf plank: cells sit edge-to-edge so the planks join into one shelf */}
      <div aria-hidden className="relative -mt-3 h-4 w-[calc(100%+1rem)] border-y-2 border-cocoa bg-[#c98a5b] shadow-[0_8px_0_-2px_rgb(101_70_53/.25)]">
        <div className="absolute inset-x-0 top-0 h-1 bg-[#e0a879]" />
      </div>

      {/* price tag hanging off the shelf edge */}
      <div className="relative mt-1 w-[88%] max-w-[170px] rounded-b-[0.75rem] rounded-t-[0.2rem] border-[1.5px] border-t-0 border-line bg-paper px-2.5 pb-2.5 pt-2 text-center shadow-[0_10px_20px_-16px_rgb(101_70_53/.6)]">
        <p className="truncate text-[14px] font-bold tracking-wide text-terracotta-ink" title={product.name}>{label}</p>
        <div className="mt-1 flex items-center justify-between gap-1">
          <span className="font-mono text-sm font-semibold text-cocoa">{formatMoney(product.priceCents, currency)}</span>
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => (inBasket ? remove(product.id) : add(product.id))}
            aria-pressed={inBasket}
            aria-label={inBasket ? `Remove ${product.name} from basket` : `Add ${product.name} to basket`}
            className={`inline-flex items-center gap-1 rounded-[0.5rem] border-[1.5px] px-2.5 py-1 text-xs font-semibold tracking-wide transition ${inBasket ? "border-olive-deep bg-olive-deep text-paper" : "border-line bg-paper text-ink-soft hover:border-line-strong hover:bg-[#fff8ef]"}`}
          >
            {inBasket ? <CheckIcon width={13} height={13} strokeWidth={3} /> : <PlusIcon width={13} height={13} strokeWidth={3} />}
            {inBasket ? "in" : "add"}
          </motion.button>
        </div>
      </div>
    </li>
  );
}
