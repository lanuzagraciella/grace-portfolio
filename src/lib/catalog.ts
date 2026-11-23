import { z } from "zod";
import raw from "../../content/catalog.json";
import type { Catalog, Product, ProductKind } from "./types";

/* The catalog is validated once at load so a typo in content/catalog.json
   fails the build instead of silently mispricing something. */
const delivery = z.discriminatedUnion("type", [
  z.object({ type: z.literal("file"), file: z.string(), filename: z.string() }),
  z.object({ type: z.literal("link"), url: z.string(), label: z.string(), instructions: z.string().optional() }),
  z.object({ type: z.literal("bundle") }),
]);
const theme = z.enum(["butter", "olive", "blush", "terracotta", "burnt"]);
const product = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  kind: z.enum(["sticker", "bundle", "notion-template", "notion-widget"]),
  name: z.string(),
  shortName: z.string().optional(),
  priceCents: z.number().int().nonnegative(),
  aisle: z.string().optional(),
  category: z.string().optional(),
  image: z.string().optional(),
  cover: z.string().optional(),
  badge: z.enum(["new", "bestseller"]).optional(),
  theme: theme.optional(),
  widget: z.string().optional(),
  includes: z.array(z.string()).optional(),
  description: z.string(),
  maxQty: z.number().int().positive().optional(),
  notion: z.object({
    features: z.array(z.string()),
    included: z.array(z.string()),
    install: z.array(z.string()),
    faqs: z.array(z.object({ q: z.string(), a: z.string() })),
    compatibility: z.string(),
  }).optional(),
  delivery,
});
const schema = z.object({
  currency: z.string().length(3),
  promotions: z.array(z.object({
    id: z.string(), label: z.string(), type: z.literal("percent_off_min_stickers"),
    minItems: z.number().int().positive(), percent: z.number().min(0).max(100), active: z.boolean(),
  })),
  aisles: z.array(z.object({ id: z.string(), label: z.string(), color: theme })),
  products: z.array(product),
  freebies: z.array(z.object({
    id: z.string(), name: z.string(), type: z.string(), image: z.string(), description: z.string(),
    file: z.string().optional(), filename: z.string().optional(), link: z.string().optional(),
  })),
});

export const catalog: Catalog = schema.parse(raw);

const ids = new Set<string>();
for (const p of catalog.products) {
  if (ids.has(p.id)) throw new Error(`Duplicate product id in catalog: ${p.id}`);
  ids.add(p.id);
  for (const inc of p.includes ?? []) {
    if (!catalog.products.some((x) => x.id === inc)) throw new Error(`Bundle ${p.id} includes unknown ${inc}`);
  }
}

export const getProduct = (id: string): Product | undefined => catalog.products.find((p) => p.id === id);
export const getProductBySlug = (slug: string, kind?: ProductKind) =>
  catalog.products.find((p) => p.slug === slug && (!kind || p.kind === kind));
export const byKind = (...kinds: ProductKind[]) => catalog.products.filter((p) => kinds.includes(p.kind));
export const maxQtyFor = (p: Product) => p.maxQty ?? 1;
