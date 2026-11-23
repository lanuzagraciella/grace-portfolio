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
  | { type: "load"; lines: BasketLine[] };

function reducer(lines: BasketLine[], a: Action): BasketLine[] {
  switch (a.type) {
    case "load":
      return a.lines;
    case "clear":
      return [];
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
  const priced = useMemo(() => priceBasket(lines, catalog), [lines]);

  const value = useMemo(() => ({ lines, priced, ready, lastAdded, add, remove, clear, has }), [lines, priced, ready, lastAdded, add, remove, clear, has]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCart must be used inside <CartProvider>");
  return v;
}
