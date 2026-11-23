"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/types";
import { ShelfItem } from "./ShelfItem";

/** Column count from the shelf's own width, so planks always run wall to wall. */
function useColumns() {
  const ref = useRef<HTMLUListElement>(null);
  const [cols, setCols] = useState(4);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width;
      setCols(w >= 760 ? 4 : w >= 520 ? 3 : 2);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, cols };
}

export function Shelf({ items, onPreview, currency }: { items: Product[]; onPreview: (p: Product) => void; currency: string }) {
  const { ref, cols } = useColumns();
  const empty = (cols - (items.length % cols)) % cols;
  return (
    <ul ref={ref} className="grid gap-y-6" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {items.map((p) => <ShelfItem key={p.id} product={p} onPreview={onPreview} currency={currency} />)}
      {Array.from({ length: empty }, (_, i) => (
        <li key={`gap${i}`} aria-hidden className="flex flex-col items-center px-2 pt-6">
          <div className="relative z-[1] grid aspect-square w-[78%] max-w-[150px] place-items-end justify-center pb-3">
            <span className="hand rotate-[-4deg] text-lg text-cocoa-soft/70">restocking soon…</span>
          </div>
          <div className="relative -mt-3 h-4 w-[calc(100%+1rem)] border-y-2 border-cocoa bg-[#c98a5b] shadow-[0_8px_0_-2px_rgb(101_70_53/.25)]">
            <div className="absolute inset-x-0 top-0 h-1 bg-[#e0a879]" />
          </div>
        </li>
      ))}
    </ul>
  );
}
