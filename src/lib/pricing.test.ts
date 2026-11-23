import { test } from "node:test";
import assert from "node:assert/strict";
import { priceBasket } from "./pricing.ts";
import type { Catalog } from "./types.ts";

const cat: Catalog = {
  currency: "USD",
  aisles: [],
  freebies: [],
  promotions: [{ id: "p", label: "5+ stickers", type: "percent_off_min_stickers", minItems: 5, percent: 10, active: true }],
  products: [
    ...["a", "b", "c", "d", "e"].map((id) => ({
      id, slug: id, kind: "sticker" as const, name: id, priceCents: 150, description: "", delivery: { type: "bundle" as const },
    })),
    { id: "t", slug: "t", kind: "notion-template", name: "T", priceCents: 1800, description: "", delivery: { type: "bundle" } },
  ],
};

test("sums prices from the catalog, not the client", () => {
  const r = priceBasket([{ id: "a", qty: 1 }, { id: "t", qty: 1, priceCents: 1 } as never], cat);
  assert.equal(r.subtotalCents, 1950);
  assert.equal(r.totalCents, 1950);
  assert.equal(r.discountCents, 0);
});

test("caps sticker licences at one each and merges duplicates", () => {
  const r = priceBasket([{ id: "a", qty: 3 }, { id: "a", qty: 1 }], cat);
  assert.equal(r.lines.length, 1);
  assert.equal(r.lines[0].qty, 1);
  assert.equal(r.totalCents, 150);
});

test("drops unknown and non-positive lines", () => {
  const r = priceBasket([{ id: "zzz", qty: 1 }, { id: "b", qty: 0 }, { id: "c", qty: -2 }], cat);
  assert.deepEqual(r.unknownIds, ["zzz"]);
  assert.equal(r.lines.length, 0);
  assert.equal(r.totalCents, 0);
});

test("applies the 5+ sticker promotion to sticker lines only", () => {
  const r = priceBasket(["a", "b", "c", "d", "e", "t"].map((id) => ({ id, qty: 1 })), cat);
  assert.equal(r.subtotalCents, 750 + 1800);
  assert.equal(r.discountCents, 75);
  assert.equal(r.totalCents, 2475);
});
