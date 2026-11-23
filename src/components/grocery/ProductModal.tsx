"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { getProduct } from "@/lib/catalog";
import { formatMoney } from "@/lib/pricing";
import type { Product } from "@/lib/types";
import { AddToBasket } from "../cart/AddToBasket";
import { CloseIcon } from "../ui/Icons";

export function ProductModal({ product, onClose, currency }: { product: Product | null; onClose: () => void; currency: string }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!product) return;
    opener.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [product, onClose]);

  return (
    <AnimatePresence>
      {product && (
        <motion.div className="fixed inset-0 z-[60] grid place-items-end sm:place-items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-cocoa/45" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pm-title"
            className="gingham relative w-full max-w-2xl overflow-hidden rounded-t-[2rem] border-2 border-cocoa sm:rounded-[2rem]"
            initial={{ y: 60, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
          >
            <button ref={closeRef} onClick={onClose} className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full border-2 border-cocoa bg-paper" aria-label="Close preview">
              <CloseIcon />
            </button>
            <div className="grid gap-0 sm:grid-cols-2">
              <div className="grid place-items-center p-8">
                <motion.img
                  src={product.image}
                  alt={`${product.name} artwork preview`}
                  className="sticker-img w-56 max-w-full"
                  initial={{ rotate: -14, scale: 0.6 }} animate={{ rotate: -3, scale: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 12 }}
                />
              </div>
              <div className="space-y-4 rounded-t-[2rem] bg-paper p-6 sm:rounded-none sm:rounded-l-[2rem] sm:p-8">
                <p className="eyebrow">{product.kind === "bundle" ? "Sticker bundle" : "Digital sticker"}</p>
                <h2 id="pm-title" className="text-3xl">{product.name}</h2>
                <p className="font-mono text-xl font-semibold">{formatMoney(product.priceCents, currency)}</p>
                <p>{product.description}</p>
                {product.includes && (
                  <div>
                    <p className="mb-2 font-display font-semibold">In this bundle</p>
                    <ul className="flex flex-wrap gap-2">
                      {product.includes.map((id) => {
                        const p = getProduct(id);
                        return p ? (
                          <li key={id} className="flex items-center gap-1.5 rounded-full border border-cocoa/30 bg-vanilla py-1 pl-1 pr-3 text-sm">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={p.image} alt="" className="h-7 w-7" />{p.shortName ?? p.name}
                          </li>
                        ) : null;
                      })}
                    </ul>
                    <p className="mt-2 text-sm text-olive-deep">
                      Saves {formatMoney(product.includes.reduce((s, id) => s + (getProduct(id)?.priceCents ?? 0), 0) - product.priceCents, currency)} vs. buying separately.
                    </p>
                  </div>
                )}
                <ul className="space-y-1 text-sm text-cocoa-soft">
                  <li>• Instant digital download after payment</li>
                  <li>• Personal-use licence (one per sticker)</li>
                </ul>
                <AddToBasket id={product.id} name={product.name} className="w-full" />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
