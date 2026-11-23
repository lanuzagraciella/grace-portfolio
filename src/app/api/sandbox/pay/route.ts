import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrder, markFailed, markPaid } from "@/lib/commerce/orders";
import { getProvider } from "@/lib/commerce/provider";

const body = z.object({ ref: z.string(), outcome: z.enum(["approve", "decline"]) });

/** Stands in for a provider webhook during development. Disabled in production. */
export async function POST(req: Request) {
  if (getProvider()?.id !== "sandbox") return NextResponse.json({ error: "not_available" }, { status: 404 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const order = await getOrder(parsed.data.ref);
  if (!order || order.provider !== "sandbox") return NextResponse.json({ error: "not_found" }, { status: 404 });

  if (parsed.data.outcome === "decline") {
    await markFailed(order.ref);
    return NextResponse.json({ status: "failed" });
  }
  // Simulate the provider taking a moment so the "verifying" state is visible.
  setTimeout(() => {
    void markPaid(order.ref, {
      providerRef: `sbx_${order.ref.slice(0, 8)}`,
      amountCents: order.totalCents,
      currency: order.currency,
      paymentSummary: { method: "Test card", last4: "4242" },
    });
  }, 1500);
  return NextResponse.json({ status: "processing" });
}
