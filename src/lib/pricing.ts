import type { BasketLine, Catalog, Product } from "./types";

export interface PricedLine {
  id: string;
  name: string;
  qty: number;
  unitCents: number;
  lineCents: number;
  kind: Product["kind"];
}
export interface PricedBasket {
  lines: PricedLine[];
  subtotalCents: number;
  discounts: { id: string; label: string; amountCents: number }[];
  discountCents: number;
  totalCents: number;
  itemCount: number;
  currency: string;
  /** ids the catalog no longer knows about — dropped from the basket */
  unknownIds: string[];
}

/**
 * Prices a basket from the catalog. This is the ONLY pricing logic: the
 * basket UI calls it for display and /api/checkout calls it again on the
 * server to decide what the customer is charged. Client-sent prices are
 * never read.
 */
export function priceBasket(input: BasketLine[], catalog: Catalog): PricedBasket {
  const seen = new Map<string, number>();
  for (const l of input) {
    if (typeof l?.id !== "string") continue;
    const q = Number.isFinite(l.qty) ? Math.floor(l.qty) : 0;
    if (q <= 0) continue;
    seen.set(l.id, (seen.get(l.id) ?? 0) + q);
  }

  const lines: PricedLine[] = [];
  const unknownIds: string[] = [];
  for (const [id, wanted] of seen) {
    const p = catalog.products.find((x) => x.id === id);
    if (!p) { unknownIds.push(id); continue; }
    const qty = Math.min(wanted, p.maxQty ?? 1);
    lines.push({ id, name: p.name, qty, unitCents: p.priceCents, lineCents: p.priceCents * qty, kind: p.kind });
  }

  const subtotalCents = lines.reduce((s, l) => s + l.lineCents, 0);
  const discounts: PricedBasket["discounts"] = [];
  for (const promo of catalog.promotions) {
    if (!promo.active) continue;
    if (promo.type === "percent_off_min_stickers") {
      const stickerLines = lines.filter((l) => l.kind === "sticker");
      const count = stickerLines.reduce((s, l) => s + l.qty, 0);
      if (count >= promo.minItems) {
        const base = stickerLines.reduce((s, l) => s + l.lineCents, 0);
        const amountCents = Math.round((base * promo.percent) / 100);
        if (amountCents > 0) discounts.push({ id: promo.id, label: promo.label, amountCents });
      }
    }
  }
  const discountCents = Math.min(subtotalCents, discounts.reduce((s, d) => s + d.amountCents, 0));
  return {
    lines,
    subtotalCents,
    discounts,
    discountCents,
    totalCents: subtotalCents - discountCents,
    itemCount: lines.reduce((s, l) => s + l.qty, 0),
    currency: catalog.currency,
    unknownIds,
  };
}

export function formatMoney(cents: number, currency = "USD") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}
