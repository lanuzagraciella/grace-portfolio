"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { getProduct, maxQtyFor } from "@/lib/catalog";
import { useCart } from "./CartContext";
import { CheckIcon, PlusIcon } from "../ui/Icons";
import { QuantityStepper } from "../ui/QuantityStepper";

export function AddToBasket({ id, name, className = "", size = "md", showQty = false }: { id: string; name: string; className?: string; size?: "sm" | "md"; showQty?: boolean }) {
  const { add, has, ready, remove, setQty, qtyOf } = useCart();
  const inBasket = ready && has(id);
  const p = getProduct(id);
  const max = p ? maxQtyFor(p) : 1;
  const [pending, setPending] = useState(1);

  const button = (
    <motion.button
      whileTap={{ scale: 0.96 }}
      onClick={() => (inBasket ? remove(id) : max > 1 && showQty ? setQty(id, pending) : add(id))}
      aria-pressed={inBasket}
      aria-label={inBasket ? `Remove ${name} from basket` : `Add ${name} to basket`}
      className={`btn ${size === "sm" ? "btn-sm" : ""} ${inBasket ? "btn-olive" : "btn-primary"} ${className}`}
    >
      {inBasket ? <CheckIcon width={18} height={18} /> : <PlusIcon width={18} height={18} />}
      <span>{inBasket ? "In basket" : "Add to basket"}</span>
    </motion.button>
  );

  // Products that allow several licences get the quantity box from the reference design.
  if (showQty && max > 1) {
    const qty = inBasket ? qtyOf(id) : pending;
    return (
      <div className="space-y-4">
        <QuantityStepper value={qty} max={max} onChange={(n) => (inBasket ? setQty(id, n) : setPending(n))} />
        {button}
      </div>
    );
  }
  return button;
}
