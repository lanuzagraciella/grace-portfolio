"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { Product } from "@/lib/types";
import { ProductCard } from "./ProductCard";

export function NotionShop({ templates, widgets }: { templates: Product[]; widgets: Product[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "widgets" ? "widgets" : "templates";
  const list = tab === "widgets" ? widgets : templates;
  const [cat, setCat] = useState("All");
  const cats = useMemo(() => ["All", ...new Set(list.map((p) => p.category ?? "Other"))], [list]);
  const shown = cat === "All" ? list : list.filter((p) => p.category === cat);

  const setTab = (t: string) => { setCat("All"); router.replace(`/notion?tab=${t}`, { scroll: false }); };

  return (
    <section className="mx-auto max-w-7xl px-4 pb-10 sm:px-6">
      <div role="tablist" aria-label="Product type" className="mx-auto mt-6 flex w-fit gap-1 rounded-[var(--radius-control)] border-[1.5px] border-line bg-paper p-1">
        {[["templates", `Templates (${templates.length})`], ["widgets", `Widgets (${widgets.length})`]].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="relative rounded-[0.6rem] px-6 py-2 text-[15px] font-semibold tracking-wide">
            {tab === id && <motion.span layoutId="tabpill" className="absolute inset-0 rounded-[0.6rem] bg-terracotta" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
            <span className={`relative ${tab === id ? "text-paper" : "text-ink-soft"}`}>{label}</span>
          </button>
        ))}
      </div>
      <div role="group" aria-label="Category" className="mt-6 flex flex-wrap justify-center gap-2">
        {cats.map((c) => (
          <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c}
            className="chip">{c}</button>
        ))}
      </div>
      <motion.div layout className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {shown.map((p) => (
            <motion.div key={p.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
              <ProductCard product={p} />
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
    </section>
  );
}
