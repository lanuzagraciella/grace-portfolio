import Link from "next/link";
import { site } from "@/content/site";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="no-print relative mt-24 border-t-2 border-cocoa bg-terracotta text-paper">
      <div aria-hidden className="absolute inset-x-0 -top-[14px] h-[14px]" style={{ background: "radial-gradient(circle at 10px 14px, var(--color-terracotta) 9px, transparent 10px) 0 0/20px 14px repeat-x" }} />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <div className="inline-block rounded-3xl bg-vanilla px-5 py-3"><Logo small /></div>
          <p className="max-w-sm text-paper/90">Playful digital goodies, thoughtful templates and tiny widgets — made slowly, with love.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-2 text-paper">
          {site.nav.map((n) => (
            <Link key={n.href} href={n.href} className="hover:underline">{n.label}</Link>
          ))}
          <Link href="/portfolio/" className="hover:underline">Marketing portfolio</Link>
        </nav>
        <div className="space-y-2">
          <p className="font-display text-lg">Say hello</p>
          <ul className="flex flex-wrap gap-2">
            {site.socials.map((s) => (
              <li key={s.label}><a href={s.href} className="inline-block rounded-[0.6rem] border-[1.5px] border-paper/60 px-3 py-1 text-sm transition hover:bg-paper hover:text-terracotta" rel="me noopener" target="_blank">{s.label}</a></li>
            ))}
          </ul>
          <p className="pt-4 text-sm text-paper/75">© {new Date().getFullYear()} {site.name}. All artwork is mine — please don&apos;t resell.</p>
        </div>
      </div>
    </footer>
  );
}
