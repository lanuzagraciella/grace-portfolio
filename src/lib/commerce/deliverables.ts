import "server-only";
import { getProduct } from "../catalog";
import { signDownload } from "../signing";
import type { Order } from "./orders";

export interface Deliverable {
  itemId: string;
  name: string;
  kind: "file" | "link";
  href: string;
  label: string;
  instructions?: string;
}

/** Expands bundles and returns what the customer gets. Paid orders only. */
export function deliverablesFor(order: Order): Deliverable[] {
  if (order.status !== "paid") return [];
  const out: Deliverable[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const p = getProduct(id);
    if (!p) return;
    const d = p.delivery;
    if (d.type === "bundle") return (p.includes ?? []).forEach(visit);
    if (d.type === "file") {
      const s = signDownload(order.ref, p.id);
      const q = new URLSearchParams({ ref: s.ref, item: s.item, exp: String(s.exp), sig: s.sig });
      out.push({ itemId: p.id, name: p.name, kind: "file", href: `/api/download?${q}`, label: "Download" });
    } else {
      out.push({ itemId: p.id, name: p.name, kind: "link", href: d.url, label: d.label, instructions: d.instructions });
    }
  };
  order.lines.forEach((l) => visit(l.id));
  return out;
}
