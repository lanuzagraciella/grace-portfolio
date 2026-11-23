"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { catalog, getProduct, maxQtyFor } from "@/lib/catalog";
import { priceBasket, type PricedBasket } from "@/lib/pricing";
import type { BasketLine } from "@/lib/types";

const KEY = "grace-basket-v1";

type Action =
  | { type: "add"; id: string }
  | { type: "remove"; id: string }
  | { type: "clear" }
  | { type: "setQty"; id: string; qty: number }
  | { type: "load"; lines: BasketLine[] };

function reducer(lines: BasketLine[], a: Action): BasketLine[] {
  switch (a.type) {
    case "load":
      return a.lines;
    case "clear":
      return [];
    case "setQty": {
      const p = getProduct(a.id);
      if (!p) return lines;
      const qty = Math.max(0, Math.min(maxQtyFor(p), Math.floor(a.qty)));
      if (qty === 0) return lines.filter((l) => l.id !== a.id);
      return lines.some((l) => l.id === a.id) ? lines.map((l) => (l.id === a.id ? { ...l, qty } : l)) : [...lines, { id: a.id, qty }];
    }
    case "remove":
      return lines.filter((l) => l.id !== a.id);
    case "add": {
      const p = getProduct(a.id);
      if (!p) return lines;
      const existing = lines.find((l) => l.id === a.id);
      if (!existing) return [...lines, { id: a.id, qty: 1 }];
      if (existing.qty >= maxQtyFor(p)) return lines; // one licence per sticker by default
      return lines.map((l) => (l.id === a.id ? { ...l, qty: l.qty + 1 } : l));
    }
  }
}

interface CartValue {
  lines: BasketLine[];
  priced: PricedBasket;
  ready: boolean;
  lastAdded: { id: string; at: number } | null;
  add: (id: string) => "added" | "already";
  remove: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  qtyOf: (id: string) => number;
  clear: () => void;
  has: (id: string) => boolean;
}

const Ctx = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, dispatch] = useReducer(reducer, []);
  const [ready, setReady] = useState(false);
  const [lastAdded, setLastAdded] = useState<CartValue["lastAdded"]>(null);

  // Restore after mount so server and first client render match.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(saved)) {
        dispatch({ type: "load", lines: saved.filter((l) => typeof l?.id === "string" && getProduct(l.id)) });
      }
    } catch {
      /* private mode or corrupted — start empty */
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* ignore */ }
  }, [lines, ready]);
  // Keep tabs in sync.
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      try { dispatch({ type: "load", lines: JSON.parse(e.newValue ?? "[]") }); } catch { /* ignore */ }
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);

  const has = useCallback((id: string) => lines.some((l) => l.id === id), [lines]);
  const add = useCallback(
    (id: string) => {
      const p = getProduct(id);
      const cur = lines.find((l) => l.id === id);
      if (!p || (cur && cur.qty >= maxQtyFor(p))) return "already" as const;
      dispatch({ type: "add", id });
      setLastAdded({ id, at: Date.now() });
      return "added" as const;
    },
    [lines],
  );
  const remove = useCallback((id: string) => dispatch({ type: "remove", id }), []);
  const clear = useCallback(() => dispatch({ type: "clear" }), []);
  const setQty = useCallback((id: string, qty: number) => dispatch({ type: "setQty", id, qty }), []);
  const qtyOf = useCallback((id: string) => lines.find((l) => l.id === id)?.qty ?? 0, [lines]);
  const priced = useMemo(() => priceBasket(lines, catalog), [lines]);

  const value = useMemo(
    () => ({ lines, priced, ready, lastAdded, add, remove, clear, has, setQty, qtyOf }),
    [lines, priced, ready, lastAdded, add, remove, clear, has, setQty, qtyOf],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCart must be used inside <CartProvider>");
  return v;
}
