"use client";

import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useMemo, useRef, useState } from "react";
import { catalog, byKind } from "@/lib/catalog";
import { formatMoney } from "@/lib/pricing";
import type { Product } from "@/lib/types";
import { useCart } from "../cart/CartContext";
import { BasketIcon, CloseIcon, SearchIcon } from "../ui/Icons";
import { Basket } from "./Basket";
import { MiniReceipt } from "./MiniReceipt";
import { BasketTicket } from "./BasketTicket";
import { ProductModal } from "./ProductModal";
import { Shelf } from "./ShelfRow";

const AISLE_BG: Record<string, string> = {
  butter: "bg-butter text-cocoa",
  terracotta: "bg-terracotta text-paper",
  olive: "bg-olive-deep text-paper",
  burnt: "bg-burnt text-paper",
  blush: "bg-blush text-cocoa",
};

export function GroceryStore() {
  const { add, priced, ready } = useCart();
  const [query, setQuery] = useState("");
  const [aisle, setAisle] = useState<string>("all");
  const [preview, setPreview] = useState<Product | null>(null);
  const [dragging, setDragging] = useState<Product | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [announce, setAnnounce] = useState("");
  const lastDragEnd = useRef(0);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  );

  const stickers = byKind("sticker");
  const bundles = byKind("bundle");
  const q = query.trim().toLowerCase();
  const matches = useCallback(
    (p: Product) => !q || `${p.name} ${p.description} ${p.aisle}`.toLowerCase().includes(q),
    [q],
  );
  const aisles = useMemo(
    () => catalog.aisles
      .filter((a) => aisle === "all" || aisle === a.id)
      .map((a) => ({ ...a, items: stickers.filter((p) => p.aisle === a.id && matches(p)) }))
      .filter((a) => a.items.length > 0),
    [aisle, stickers, matches],
  );
  const shownBundles = aisle === "all" || aisle === "bundles" ? bundles.filter(matches) : [];

  const onDragStart = (e: DragStartEvent) => setDragging((e.active.data.current?.product as Product) ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    lastDragEnd.current = Date.now();
    setDragging(null);
    if (e.over?.id === "basket") {
      const p = e.active.data.current?.product as Product;
      const res = add(p.id);
      setAnnounce(res === "added" ? `${p.name} added to your basket.` : `${p.name} is already in your basket.`);
    }
  };
  const openPreview = useCallback((p: Product) => {
    if (Date.now() - lastDragEnd.current < 250) return; // a drag just ended — not a click
    setPreview(p);
  }, []);
  const closePreview = useCallback(() => setPreview(null), []);

  const chips = [{ id: "all", label: "Everything" }, ...catalog.aisles.map((a) => ({ id: a.id, label: a.label })), { id: "bundles", label: "Bundles" }];

  return (
    <DndContext id="grocery-dnd" sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <p className="sr-only" aria-live="polite">{announce}</p>
      <div className="lg:mr-[var(--grocery-panel)]">
        {/* ---------------- shelves ---------------- */}
        <section aria-labelledby="shelves-title" className="min-h-dvh bg-paper px-4 pb-28 pt-8 sm:px-8 lg:pb-16 xl:px-12">
          <div className="mb-6 flex flex-col gap-4">
            <div>
              <p className="eyebrow">Aisle-by-aisle digital stickers</p>
              <h1 id="shelves-title" className="text-4xl sm:text-5xl">The Little Digital Grocery</h1>
              <p className="mt-2 max-w-xl text-cocoa-soft">
                Wander the shelves, then drag anything you love into the basket — or tap <b>add</b>. Each sticker is a single digital licence.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <label className="relative block max-w-md">
                <span className="sr-only">Search groceries</span>
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cocoa-soft" width={20} height={20} />
                <input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the shelves… (butter, shrimp)" className="field rounded-full pl-10" />
              </label>
              <div role="group" aria-label="Filter by aisle" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {chips.map((c) => (
                  <button key={c.id} onClick={() => setAisle(c.id)} aria-pressed={aisle === c.id}
                    className={`shrink-0 rounded-full border-2 px-3.5 py-1.5 font-display text-sm font-semibold transition ${aisle === c.id ? "border-cocoa bg-terracotta text-paper" : "border-cocoa/25 bg-vanilla text-cocoa hover:border-cocoa"}`}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <AnimatePresence mode="popLayout" initial={false}>
            {aisles.map((a) => (
              <motion.section key={a.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} aria-labelledby={`aisle-${a.id}`} className="mb-10">
                <h2 id={`aisle-${a.id}`} className={`oval-label mb-1 -rotate-2 text-sm ${AISLE_BG[a.color]}`}>{a.label}</h2>
                <Shelf items={a.items} onPreview={openPreview} currency={catalog.currency} />
              </motion.section>
            ))}
            {shownBundles.length > 0 && (
              <motion.section key="bundles" layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-labelledby="aisle-bundles" className="mb-10">
                <h2 id="aisle-bundles" className="oval-label mb-1 rotate-1 bg-blush text-sm text-cocoa">Curated bundles</h2>
                <ul className="grid gap-4 pt-4 sm:grid-cols-2">
                  {shownBundles.map((b) => <BundleCard key={b.id} product={b} onPreview={openPreview} />)}
                </ul>
              </motion.section>
            )}
          </AnimatePresence>
          {aisles.length === 0 && shownBundles.length === 0 && (
            <div className="rounded-3xl border-2 border-dashed border-cocoa/30 p-10 text-center">
              <p className="hand text-3xl text-olive-deep">nothing on these shelves matches “{query}”</p>
              <button className="btn btn-secondary btn-sm mt-4" onClick={() => { setQuery(""); setAisle("all"); }}>Show everything</button>
            </div>
          )}
        </section>

        {/* ---------------- basket (desktop): fills the whole right side ---------------- */}
        <aside id="grocery-panel" aria-label="Your basket" className="grid-paper-lg fixed inset-y-0 right-0 z-30 hidden w-[var(--grocery-panel)] flex-col border-l-2 border-cocoa/15 lg:flex">
          <div className="flex min-h-0 flex-1 items-center justify-center px-[6%] pb-2 pt-6">
            <Basket />
          </div>
          <div className="px-8 pb-5"><BasketTicket /></div>
        </aside>
      </div>

      {/* ---------------- basket (mobile) ---------------- */}
      <div className="no-print fixed inset-x-0 bottom-0 z-40 p-3 lg:hidden">
        <button onClick={() => setDrawer(true)} className="btn btn-olive w-full justify-between !px-5" aria-haspopup="dialog">
          <span className="flex items-center gap-2"><BasketIcon /> Basket · {ready ? priced.itemCount : 0}</span>
          <span className="font-mono">{formatMoney(ready ? priced.totalCents : 0, catalog.currency)}</span>
        </button>
      </div>
      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-cocoa/45" onClick={() => setDrawer(false)} />
            <motion.div role="dialog" aria-modal="true" aria-label="Your basket"
              className="grid-paper absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[2rem] border-t-2 border-cocoa px-4 pb-8 pt-4"
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 320, damping: 34 }}
              drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => info.offset.y > 120 && setDrawer(false)}
            >
              <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-cocoa/30" aria-hidden />
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-2xl">Your basket</h2>
                <button onClick={() => setDrawer(false)} className="grid h-10 w-10 place-items-center rounded-full border-2 border-cocoa bg-paper" aria-label="Close basket"><CloseIcon /></button>
              </div>
              <Basket droppable={false} compact />
              <div className="mt-6"><MiniReceipt /></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(.34,1.56,.64,1)" }}>
        {dragging ? (
          <motion.img src={dragging.image} alt="" className="sticker-img w-32 cursor-grabbing" initial={{ scale: 1, rotate: 0 }} animate={{ scale: 1.15, rotate: -8 }} />
        ) : null}
      </DragOverlay>

      <ProductModal product={preview} onClose={closePreview} currency={catalog.currency} />
    </DndContext>
  );
}

function BundleCard({ product, onPreview }: { product: Product; onPreview: (p: Product) => void }) {
  const { add, has, remove, ready } = useCart();
  const inBasket = ready && has(product.id);
  const items = (product.includes ?? []).map((id) => catalog.products.find((p) => p.id === id)!);
  return (
    <li className="card relative overflow-hidden p-4">
      <button onClick={() => onPreview(product)} className="block w-full text-left" aria-label={`Preview ${product.name}`}>
        <div className="gingham-olive -mx-4 -mt-4 mb-3 flex h-28 items-center justify-center px-4">
          {items.map((p, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={p.image} alt="" className="sticker-img -mx-2 w-20" style={{ rotate: `${(i % 2 ? 1 : -1) * (6 + i * 2)}deg`, zIndex: i }} />
          ))}
        </div>
        <p className="font-display text-xl font-semibold text-terracotta-ink">{product.name}</p>
        <p className="text-sm text-cocoa-soft">{product.description}</p>
      </button>
      <div className="mt-3 flex items-center justify-between">
        <span className="font-mono font-semibold">{formatMoney(product.priceCents, catalog.currency)}</span>
        <button onClick={() => (inBasket ? remove(product.id) : add(product.id))} aria-pressed={inBasket}
          className={`btn btn-sm ${inBasket ? "btn-olive" : "btn-primary"}`}>{inBasket ? "In basket ✓" : "Add bundle"}</button>
      </div>
    </li>
  );
}
