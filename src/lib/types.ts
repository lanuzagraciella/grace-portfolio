export type ProductKind = "sticker" | "bundle" | "notion-template" | "notion-widget";
export type Theme = "butter" | "olive" | "blush" | "terracotta" | "burnt";

export type Delivery =
  | { type: "file"; file: string; filename: string }
  | { type: "link"; url: string; label: string; instructions?: string }
  | { type: "bundle" };

export interface NotionDetails {
  features: string[];
  included: string[];
  install: string[];
  faqs: { q: string; a: string }[];
  compatibility: string;
}

export interface Product {
  id: string;
  slug: string;
  kind: ProductKind;
  name: string;
  shortName?: string;
  priceCents: number;
  aisle?: string;
  category?: string;
  image?: string;
  cover?: string;
  badge?: "new" | "bestseller";
  theme?: Theme;
  widget?: string;
  includes?: string[];
  description: string;
  maxQty?: number;
  notion?: NotionDetails;
  delivery: Delivery;
}

export interface Promotion {
  id: string;
  label: string;
  type: "percent_off_min_stickers";
  minItems: number;
  percent: number;
  active: boolean;
}

export interface Aisle { id: string; label: string; color: Theme }

export interface Freebie {
  id: string;
  name: string;
  type: string;
  image: string;
  description: string;
  file?: string;
  filename?: string;
  link?: string;
}

export interface Catalog {
  currency: string;
  promotions: Promotion[];
  aisles: Aisle[];
  products: Product[];
  freebies: Freebie[];
}

export interface BasketLine { id: string; qty: number }
