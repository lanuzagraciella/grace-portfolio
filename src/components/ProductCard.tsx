import Link from "next/link";
import type { Product } from "@/lib/types";
import { formatMoney } from "@/lib/pricing";
import { catalog } from "@/lib/catalog";
import { AddToBasket } from "./cart/AddToBasket";
import { NotionCover } from "./NotionCover";

export function ProductCard({ product }: { product: Product }) {
  const isNotion = product.kind === "notion-template" || product.kind === "notion-widget";
  const href = isNotion ? `/notion/${product.slug}` : "/grocery";
  return (
    <article className="card group flex flex-col overflow-hidden p-4 transition duration-300 hover:-translate-y-1 hover:rotate-[0.4deg]">
      <Link href={href} className="block">
        {isNotion ? (
          <NotionCover product={product} />
        ) : (
          <div className="gingham grid aspect-[4/3] place-items-center rounded-[1rem] border-[1.5px] border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={product.image} alt="" className="sticker-img w-1/2 transition duration-300 group-hover:scale-110 group-hover:-rotate-6" />
          </div>
        )}
        <p className="eyebrow mt-4">{product.category ?? (product.kind === "bundle" ? "Sticker bundle" : "Digital sticker")}</p>
        <h3 className="mt-1 text-xl">{product.name}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-cocoa-soft">{product.description}</p>
      </Link>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <span className="font-mono font-semibold">{formatMoney(product.priceCents, catalog.currency)}</span>
        <AddToBasket id={product.id} name={product.name} size="sm" />
      </div>
    </article>
  );
}
