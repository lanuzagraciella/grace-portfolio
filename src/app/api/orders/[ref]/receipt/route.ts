import { getOrder, orderNumber } from "@/lib/commerce/orders";
import { formatMoney } from "@/lib/pricing";
import { site } from "@/content/site";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A standalone HTML receipt the customer can keep. Paid orders only. */
export async function GET(_req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const o = await getOrder(ref);
  if (!o || o.status !== "paid") return new Response("Receipt not available", { status: 404 });
  const m = (c: number) => formatMoney(c, o.currency);
  const date = new Date(o.paidAt ?? o.createdAt).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" });
  const rows = o.lines.map((l) => `<tr><td>${esc(l.name)}</td><td>${m(l.lineCents)}</td></tr>`).join("");
  const disc = o.discounts.map((d) => `<tr><td>${esc(d.label)}</td><td>-${m(d.amountCents)}</td></tr>`).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Receipt ${orderNumber(o.number)} · ${esc(site.name)}</title>
<style>body{font-family:ui-monospace,Menlo,monospace;background:#faf3dc;color:#654635;margin:0;padding:24px}
.r{max-width:380px;margin:auto;background:#fffdf7;padding:28px 24px;border-radius:4px;box-shadow:0 10px 30px -15px #654635}
h1{font-size:16px;letter-spacing:.12em;text-align:center;margin:0 0 4px}p{margin:2px 0;font-size:12px}
table{width:100%;border-collapse:collapse;font-size:13px;margin-top:10px}td{padding:4px 0}td+td{text-align:right}
hr{border:0;border-top:1px dashed #8a6b58;margin:14px 0}.t td{font-weight:700;font-size:15px}.c{text-align:center}</style></head>
<body><div class="r"><h1>THANK YOU FOR SHOPPING!</h1><p class="c">${esc(site.name)} · ${esc(site.shopName)}</p><hr>
<p>Order: ${orderNumber(o.number)}</p><p>Date: ${esc(date)} UTC</p><p>Status: PAID</p>
${o.paymentSummary ? `<p>Paid with: ${esc(o.paymentSummary.method)}${o.paymentSummary.last4 ? " •••• " + esc(o.paymentSummary.last4) : ""}</p>` : ""}
<hr><table>${rows}</table><hr><table><tr><td>Subtotal</td><td>${m(o.subtotalCents)}</td></tr>${disc || `<tr><td>Discount</td><td>${m(0)}</td></tr>`}
<tr class="t"><td>Total paid</td><td>${m(o.totalCents)}</td></tr></table><hr><p class="c">Payment status: CONFIRMED</p></div></body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="receipt-${String(o.number).padStart(6, "0")}.html"`,
      "Cache-Control": "no-store",
    },
  });
}
