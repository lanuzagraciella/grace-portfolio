"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { site } from "@/content/site";
import { useCart } from "./cart/CartContext";
import { BasketIcon, CloseIcon, MenuIcon, SearchIcon } from "./ui/Icons";
import { Logo } from "./Logo";

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { priced, ready, lastAdded } = useCart();
  const count = ready ? priced.itemCount : 0;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  return (
    <header className="no-print relative z-40 border-b-2 border-dashed border-cocoa/20 bg-vanilla/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-6 lg:pt-6">
        <div className="flex w-24 items-center gap-1">
          <button className="rounded-full p-2 hover:bg-butter/40 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
            <MenuIcon />
          </button>
          <Link href="/grocery#search" className="hidden rounded-full p-2 hover:bg-butter/40 lg:inline-flex" aria-label="Search the shop">
            <SearchIcon />
          </Link>
        </div>
        <Link href="/" aria-label={`${site.name} — home`} className="group">
          <Logo />
        </Link>
        <div className="flex w-24 justify-end">
          <Link href="/checkout" className="relative rounded-full p-2 hover:bg-butter/40" aria-label={`Basket, ${count} item${count === 1 ? "" : "s"}`}>
            <motion.span key={lastAdded?.at ?? 0} className="inline-flex" initial={lastAdded ? { rotate: -14, scale: 1.25 } : false} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 12 }}>
              <BasketIcon width={26} height={26} />
            </motion.span>
            {count > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-terracotta px-1 font-display text-[11px] font-bold text-paper">
                {count}
              </span>
            )}
          </Link>
        </div>
      </div>

      <nav aria-label="Main" className="hidden lg:block">
        <ul className="mx-auto flex max-w-5xl items-center justify-center gap-1 px-6 pb-4">
          {site.nav.map((n) => (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active(n.href) ? "page" : undefined}
                className={`rounded-full px-3.5 py-1.5 font-display text-[15px] font-medium text-terracotta-ink transition hover:bg-butter/45 ${active(n.href) ? "underline decoration-wavy decoration-2 underline-offset-[6px]" : ""}`}
              >
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-cocoa/40" onClick={() => setOpen(false)} />
            <motion.nav
              aria-label="Main"
              className="grid-paper absolute inset-y-0 left-0 flex w-[min(86vw,360px)] flex-col gap-2 border-r-[1.5px] border-line p-5 shadow-2xl"
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <div className="mb-4 flex items-center justify-between">
                <Logo small />
                <button className="icon-btn h-10 w-10" onClick={() => setOpen(false)} aria-label="Close menu"><CloseIcon /></button>
              </div>
              {site.nav.map((n, i) => (
                <motion.div key={n.href} initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.04 * i }}>
                  <Link href={n.href} aria-current={active(n.href) ? "page" : undefined}
                    className={`block rounded-[var(--radius-control)] border-[1.5px] px-4 py-3 font-display text-xl ${active(n.href) ? "border-terracotta bg-terracotta text-paper" : "border-line bg-paper text-terracotta-ink"}`}>
                    {n.label}
                  </Link>
                </motion.div>
              ))}
              <p className="hand mt-auto text-center text-2xl text-olive-deep">thanks for popping in ♡</p>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
