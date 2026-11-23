"use client";

import { motion } from "motion/react";
import { useCart } from "./CartContext";
import { CheckIcon, PlusIcon } from "../ui/Icons";

export function AddToBasket({ id, name, className = "", size = "md" }: { id: string; name: string; className?: string; size?: "sm" | "md" }) {
  const { add, has, ready, remove } = useCart();
  const inBasket = ready && has(id);
  return (
    <motion.button
      whileTap={{ scale: 0.92 }}
      onClick={() => (inBasket ? remove(id) : add(id))}
      aria-pressed={inBasket}
      aria-label={inBasket ? `Remove ${name} from basket` : `Add ${name} to basket`}
      className={`btn ${size === "sm" ? "btn-sm" : ""} ${inBasket ? "btn-olive" : "btn-primary"} ${className}`}
    >
      {inBasket ? <CheckIcon width={18} height={18} /> : <PlusIcon width={18} height={18} />}
      <span>{inBasket ? "In basket" : "Add to basket"}</span>
    </motion.button>
  );
}
