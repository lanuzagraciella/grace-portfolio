import { NextResponse } from "next/server";
import { getOrder, orderNumber } from "@/lib/commerce/orders";
import { deliverablesFor } from "@/lib/commerce/deliverables";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const order = await getOrder(ref);
  if (!order) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(
    {
      ref: order.ref,
      number: orderNumber(order.number),
      status: order.status,
      test: order.provider === "sandbox",
      createdAt: order.createdAt,
      paidAt: order.paidAt,
      paymentSummary: order.paymentSummary,
      lines: order.lines.map(({ id, name, qty, unitCents, lineCents }) => ({ id, name, qty, unitCents, lineCents })),
      subtotalCents: order.subtotalCents,
      discounts: order.discounts,
      discountCents: order.discountCents,
      totalCents: order.totalCents,
      currency: order.currency,
      deliverables: deliverablesFor(order),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
