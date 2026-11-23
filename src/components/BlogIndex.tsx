"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { PostMeta } from "@/lib/blog";
import { BlogCard } from "./BlogCard";
import { SearchIcon } from "./ui/Icons";

export function BlogIndex({ posts, categories }: { posts: PostMeta[]; categories: string[] }) {
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const shown = posts.filter((p) => (cat === "All" || p.category === cat) && (!query || `${p.title} ${p.excerpt} ${p.category}`.toLowerCase().includes(query)));
  const used = categories.filter((c) => posts.some((p) => p.category === c));

  return (
    <section className="mt-16">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label="Filter posts by category" className="flex flex-wrap gap-2">
          {["All", ...used].map((c) => (
            <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c}
              className={`rounded-full border-2 px-3.5 py-1 font-display text-sm font-semibold ${cat === c ? "border-cocoa bg-terracotta text-paper" : "border-cocoa/25 bg-paper hover:border-cocoa"}`}>{c}</button>
          ))}
        </div>
        <label className="relative w-full md:w-72">
          <span className="sr-only">Search posts</span>
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cocoa-soft" width={18} height={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts…" className="field rounded-full pl-10" />
        </label>
      </div>
      <motion.div layout className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {shown.map((p, i) => (
            <motion.div key={p.slug} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }} exit={{ opacity: 0, scale: 0.95 }}>
              <BlogCard post={p} />
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
      {shown.length === 0 && <p className="hand mt-10 text-center text-3xl text-olive-deep">no posts here yet — check back soon!</p>}
    </section>
  );
}
