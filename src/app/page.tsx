import Link from "next/link";
import { site } from "@/content/site";
import { catalog, byKind } from "@/lib/catalog";
import { getPosts, toMeta } from "@/lib/blog";
import { BlogCard } from "@/components/BlogCard";
import { ProductCard } from "@/components/ProductCard";
import { NewsletterForm } from "@/components/NewsletterForm";
import { NotionCover } from "@/components/NotionCover";
import { PhotoFrame } from "@/components/PhotoFrame";
import { FloatingStickers } from "@/components/home/FloatingStickers";
import { ArrowIcon } from "@/components/ui/Icons";

export default async function Home() {
  const posts = (await getPosts()).slice(0, 3).map(toMeta);
  const featured = catalog.products.filter((p) => p.badge && p.kind !== "bundle").slice(0, 4);
  const template = byKind("notion-template")[0];
  const widget = byKind("notion-widget")[1];

  const creations = [
    {
      href: "/grocery", title: "Digital Grocery", note: "illustrated food stickers",
      bg: "bg-butter", rot: "-rotate-2",
      art: (
        <div className="relative h-full">
          {["shrimp", "butter", "ginger"].map((s, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={s} src={`/stickers/${s}.svg`} alt="" className="sticker-img absolute w-[52%] transition duration-500 group-hover:scale-110"
              style={{ left: `${4 + i * 22}%`, top: `${i % 2 ? 26 : 6}%`, rotate: `${(i - 1) * 12}deg` }} />
          ))}
        </div>
      ),
    },
    { href: "/notion?tab=templates", title: "Notion Templates", note: "calm, cozy workspaces", bg: "bg-olive", rot: "rotate-1", art: <div className="p-4 transition duration-500 group-hover:rotate-2"><NotionCover product={template} /></div> },
    { href: "/notion?tab=widgets", title: "Notion Widgets", note: "clocks & pomodoro timers", bg: "bg-blush", rot: "-rotate-1", art: <div className="p-4 transition duration-500 group-hover:-rotate-2"><NotionCover product={widget} /></div> },
    {
      href: "/freebies", title: "Freebies", note: "little gifts, on the house", bg: "bg-terracotta", rot: "rotate-2",
      art: (
        <div className="grid h-full place-items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/stickers/eggs.svg" alt="" className="sticker-img w-[64%] transition duration-500 group-hover:-rotate-6 group-hover:scale-110" />
        </div>
      ),
    },
  ];

  return (
    <>
      {/* ---------------- hero ---------------- */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:pt-20">
          <div className="relative z-10 space-y-6">
            <p className="eyebrow">{site.hero.eyebrow}</p>
            <h1 className="text-[clamp(2.6rem,6.5vw,5.2rem)] leading-[0.98]">
              A little corner of the internet,{" "}
              <span className="relative inline-block text-olive-deep">
                made with love.
                <svg aria-hidden viewBox="0 0 300 20" className="absolute -bottom-5 left-0 w-full" preserveAspectRatio="none">
                  <path d="M3 12 C 60 2, 120 20, 180 10 S 270 4, 297 12" fill="none" stroke="var(--color-butter)" strokeWidth="6" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
            <p className="max-w-xl text-lg text-cocoa-soft">{site.hero.body}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/grocery" className="btn btn-primary">Explore My Creations <ArrowIcon width={18} height={18} /></Link>
              <Link href="/about" className="btn btn-secondary">Get to Know Me</Link>
            </div>
            <p className="hand text-2xl text-terracotta-ink">— {site.shortName} ♡</p>
          </div>
          <div className="relative mx-auto w-full max-w-[440px]">
            <PhotoFrame className="aspect-[4/5] w-full" label="your portrait here" alt={`Portrait of ${site.name}`} />
            <FloatingStickers />
          </div>
        </div>
      </section>

      {/* ---------------- featured creations ---------------- */}
      <section aria-labelledby="creations" className="grid-paper border-y-2 border-cocoa/15 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="eyebrow text-center">What I make</p>
          <h2 id="creations" className="mt-1 text-center text-4xl sm:text-5xl">Featured creations</h2>
          <ul className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {creations.map((c) => (
              <li key={c.href}>
                <Link href={c.href} className={`group card block ${c.rot} overflow-hidden transition duration-300 hover:rotate-0 hover:-translate-y-2`}>
                  <div className={`aspect-[5/4] ${c.bg} border-b-2 border-cocoa`}>{c.art}</div>
                  <div className="flex items-center justify-between p-5">
                    <div>
                      <h3 className="text-2xl">{c.title}</h3>
                      <p className="hand text-xl text-olive-deep">{c.note}</p>
                    </div>
                    <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-cocoa transition group-hover:bg-butter"><ArrowIcon width={18} height={18} /></span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------------- meet the creator ---------------- */}
      <section aria-labelledby="meet" className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 md:grid-cols-[0.8fr_1.2fr]">
        <div className="relative mx-auto w-full max-w-[340px]">
          <PhotoFrame className="aspect-square w-full !rounded-[2.5rem] rotate-[-3deg]" label="a candid photo" />
          <span className="oval-label absolute -bottom-4 -right-2 rotate-6 bg-olive-deep text-paper">the maker</span>
        </div>
        <div className="space-y-4">
          <p className="eyebrow">Meet the creator</p>
          <h2 id="meet" className="text-4xl sm:text-5xl">Hi, I&apos;m {site.shortName}!</h2>
          <p className="text-lg text-cocoa-soft">{site.about.intro}</p>
          <Link href="/about" className="btn btn-secondary">Read my story</Link>
        </div>
      </section>

      {/* ---------------- featured products ---------------- */}
      <section aria-labelledby="featured" className="bg-paper py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Bestsellers &amp; new arrivals</p>
              <h2 id="featured" className="mt-1 text-4xl sm:text-5xl">Fresh off the shelf</h2>
            </div>
            <Link href="/grocery" className="font-display font-semibold text-terracotta-ink underline decoration-wavy underline-offset-4">See the whole grocery →</Link>
          </div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </div>
      </section>

      {/* ---------------- latest posts ---------------- */}
      <section aria-labelledby="latest" className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">From the journal</p>
            <h2 id="latest" className="mt-1 text-4xl sm:text-5xl">Latest on the blog</h2>
          </div>
          <Link href="/blog" className="font-display font-semibold text-terracotta-ink underline decoration-wavy underline-offset-4">All posts →</Link>
        </div>
        <div className="mt-10 grid gap-10 md:grid-cols-3">
          {posts.map((p) => <BlogCard key={p.slug} post={p} />)}
        </div>
      </section>

      {/* ---------------- newsletter ---------------- */}
      <section aria-labelledby="letters" className="px-4 sm:px-6">
        <div className="gingham mx-auto max-w-5xl rounded-[2.5rem] border-2 border-cocoa p-3">
          <div className="grid items-center gap-8 rounded-[2rem] bg-vanilla p-8 sm:p-12 md:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="eyebrow">Little letters</p>
              <h2 id="letters" className="mt-1 text-4xl">Pen pals?</h2>
              <p className="mt-2 text-cocoa-soft">New stickers, Notion freebies and the occasional cozy note — a couple of times a month, never spammy.</p>
            </div>
            <NewsletterForm source="home" />
          </div>
        </div>
      </section>
    </>
  );
}
