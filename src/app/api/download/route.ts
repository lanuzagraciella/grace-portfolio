import { promises as fs } from "node:fs";
import path from "node:path";
import { getOrder } from "@/lib/commerce/orders";
import { deliverablesFor } from "@/lib/commerce/deliverables";
import { getProduct } from "@/lib/catalog";
import { verifyDownload } from "@/lib/signing";

const ROOT = path.join(process.cwd(), "private-files");
const TYPES: Record<string, string> = { ".svg": "image/svg+xml", ".png": "image/png", ".pdf": "application/pdf", ".zip": "application/zip" };

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const q = { ref: u.get("ref") ?? "", item: u.get("item") ?? "", exp: Number(u.get("exp")), sig: u.get("sig") ?? "" };
  if (!verifyDownload(q)) return new Response("This download link has expired or is invalid. Reopen your order page for a fresh link.", { status: 403 });

  const order = await getOrder(q.ref);
  if (!order || order.status !== "paid") return new Response("Order not found", { status: 404 });
  if (!deliverablesFor(order).some((d) => d.itemId === q.item && d.kind === "file")) {
    return new Response("Item is not part of this order", { status: 403 });
  }
  const p = getProduct(q.item);
  if (!p || p.delivery.type !== "file") return new Response("Not found", { status: 404 });

  const file = path.resolve(ROOT, p.delivery.file);
  if (!file.startsWith(ROOT + path.sep)) return new Response("Not found", { status: 404 });
  const data = await fs.readFile(file).catch(() => null);
  if (!data) return new Response("File missing — please contact me and I'll send it right away.", { status: 404 });

  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${p.delivery.filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
