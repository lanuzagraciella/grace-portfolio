import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { byKind, catalog, getProductBySlug } from "@/lib/catalog";
import { formatMoney } from "@/lib/pricing";
import { AddToBasket } from "@/components/cart/AddToBasket";
import { NotionCover } from "@/components/NotionCover";
import { ProductCard } from "@/components/ProductCard";
import { CheckIcon } from "@/components/ui/Icons";

const find = (slug: string) => {
  const p = getProductBySlug(slug);
  return p && (p.kind === "notion-template" || p.kind === "notion-widget") ? p : undefined;
};

export function generateStaticParams() {
  return byKind("notion-template", "notion-widget").map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = find((await params).slug);
  return p ? { title: p.name, description: p.description } : {};
}

export default async function NotionProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = find((await params).slug);
  if (!p || !p.notion) notFound();
  const n = p.notion;
  const isWidget = p.kind === "notion-widget";
  const related = byKind(p.kind).filter((x) => x.id !== p.id).slice(0, 3);
  const demo = isWidget && p.delivery.type === "link" ? p.delivery.url : null;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <nav aria-label="Breadcrumb" className="text-sm text-cocoa-soft">
        <Link href="/notion" className="hover:underline">Notion Shop</Link> / <Link href={`/notion?tab=${isWidget ? "widgets" : "templates"}`} className="hover:underline">{isWidget ? "Widgets" : "Templates"}</Link> / <span>{p.name}</span>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        {/* gallery */}
        <div className="space-y-4">
          {demo ? (
            <div className="overflow-hidden rounded-[1.25rem] border-[1.5px] border-line bg-paper">
              <iframe src={demo} title={`${p.name} live demo`} className="aspect-[4/3] w-full" loading="lazy" />
              <p className="border-t-2 border-cocoa/15 px-4 py-2 text-center text-sm text-cocoa-soft">↑ live demo — this is exactly what you embed in Notion</p>
            </div>
          ) : (
            <NotionCover product={p} />
          )}
          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className={i === 0 ? "" : "opacity-80"}><NotionCover product={{ ...p, theme: (["butter", "olive", "blush"] as const)[i] }} small /></div>
            ))}
          </div>
          <p className="text-xs text-cocoa-soft">Mockups are illustrations — add real screenshots via <code>cover</code> in the catalog.</p>
        </div>

        {/* buy box */}
        <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
          <p className="eyebrow">{p.category}</p>
          <h1 className="text-4xl sm:text-5xl">{p.name}</h1>
          <p className="font-mono text-2xl font-semibold">{formatMoney(p.priceCents, catalog.currency)}</p>
          <p className="text-lg text-cocoa-soft">{p.description}</p>
          <ul className="space-y-2">
            {n.features.map((f) => <li key={f} className="flex gap-2"><CheckIcon className="mt-0.5 shrink-0 text-olive-deep" width={20} height={20} />{f}</li>)}
          </ul>
          <AddToBasket id={p.id} name={p.name} className="w-full" showQty />
          <div className="rounded-2xl border-2 border-dashed border-cocoa/30 p-4 text-sm">
            <p className="font-display font-semibold">Digital delivery</p>
            <p className="text-cocoa-soft">
              {isWidget
                ? "After payment, your order page shows your widget link with setup notes — paste it into a Notion /embed block."
                : "After payment, your order page shows a duplicate-ready Notion link with step-by-step instructions."}
            </p>
            <p className="mt-2 font-display font-semibold">Compatibility</p>
            <p className="text-cocoa-soft">{n.compatibility}</p>
          </div>
        </div>
      </div>

      <div className="mt-16 grid gap-8 md:grid-cols-2">
        <section className="card p-6">
          <h2 className="text-2xl">What&apos;s included</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5">{n.included.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
        <section className="card p-6">
          <h2 className="text-2xl">How to install</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5">{n.install.map((x) => <li key={x}>{x}</li>)}</ol>
        </section>
      </div>

      <section className="mt-12">
        <h2 className="text-3xl">FAQs</h2>
        <div className="mt-4 space-y-3">
          {n.faqs.map((f) => (
            <details key={f.q} className="group rounded-[var(--radius-control)] border-[1.5px] border-line bg-paper p-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer items-center justify-between font-display text-lg font-semibold text-terracotta-ink">
                {f.q}<span className="transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-cocoa-soft">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="text-3xl">You might also like</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <ProductCard key={r.id} product={r} />)}</div>
        </section>
      )}
    </div>
  );
}
