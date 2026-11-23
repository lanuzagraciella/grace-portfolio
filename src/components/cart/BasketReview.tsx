"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { getProduct } from "@/lib/catalog";
import { formatMoney } from "@/lib/pricing";
import { useCart } from "./CartContext";
import { CheckoutButton } from "./CheckoutButton";
import { CloseIcon } from "../ui/Icons";
import { NotionCover } from "../NotionCover";

export function BasketReview() {
  const { priced, remove, ready } = useCart();
  const m = (c: number) => formatMoney(c, priced.currency);

  if (ready && priced.lines.length === 0) {
    return (
      <div className="card mx-auto max-w-lg p-10 text-center">
        <p className="hand text-4xl text-olive-deep">your basket is empty</p>
        <p className="mt-2 text-cocoa-soft">Have a wander — there&apos;s fresh stock on every shelf.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/grocery" className="btn btn-primary">Visit the grocery</Link>
          <Link href="/notion" className="btn btn-secondary">Notion shop</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-8 md:grid-cols-[1fr_340px]">
      <section className="card p-6 sm:p-8">
        <h1 className="text-4xl">Your basket</h1>
        <ul className="mt-6 divide-y-2 divide-dashed divide-cocoa/15">
          <AnimatePresence initial={false}>
            {priced.lines.map((l) => {
              const p = getProduct(l.id)!;
              return (
                <motion.li key={l.id} layout exit={{ opacity: 0, x: 40 }} className="flex items-center gap-4 py-4">
                  <div className="w-20 shrink-0">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.image} alt="" className="sticker-img w-full" />
                    ) : (
                      <NotionCover product={p} small />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-semibold text-terracotta-ink">{p.name}</p>
                    <p className="text-sm capitalize text-cocoa-soft">{p.kind.replace("-", " ")}{l.qty > 1 ? ` · ×${l.qty}` : ""}</p>
                  </div>
                  <span className="font-mono font-semibold">{m(l.lineCents)}</span>
                  <button onClick={() => remove(l.id)} className="grid h-9 w-9 place-items-center rounded-full border-2 border-cocoa/30 hover:border-cocoa" aria-label={`Remove ${p.name}`}>
                    <CloseIcon width={16} height={16} />
                  </button>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </section>
      <aside className="h-fit space-y-4 rounded-md bg-paper p-6 font-mono text-sm shadow-[var(--shadow-card)]">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.25em]">summary</p>
        <div className="flex justify-between"><span>Subtotal</span><span>{m(priced.subtotalCents)}</span></div>
        {priced.discounts.map((d) => (
          <div key={d.id} className="flex justify-between text-terracotta-ink"><span>{d.label}</span><span>-{m(d.amountCents)}</span></div>
        ))}
        <div className="flex justify-between border-t border-cocoa pt-3 text-lg font-semibold"><span>Total</span><span>{m(priced.totalCents)}</span></div>
        <CheckoutButton />
        <p className="font-sans text-xs text-cocoa-soft">Final prices are confirmed on the secure checkout page before you pay.</p>
      </aside>
    </div>
  );
}
