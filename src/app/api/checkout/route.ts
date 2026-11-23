import { NextResponse } from "next/server";
import { z } from "zod";
import { catalog } from "@/lib/catalog";
import { priceBasket } from "@/lib/pricing";
import { createOrder } from "@/lib/commerce/orders";
import { getProvider } from "@/lib/commerce/provider";

const body = z.object({
  // Only ids and quantities are accepted. Any price the browser sends is ignored.
  lines: z.array(z.object({ id: z.string().max(80), qty: z.number().int().min(1).max(99) })).min(1).max(100),
});

export async function POST(req: Request) {
  const provider = getProvider();
  if (!provider) {
    return NextResponse.json({ error: "checkout_closed", message: "Checkout is opening soon." }, { status: 503 });
  }
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_basket" }, { status: 400 });

  const basket = priceBasket(parsed.data.lines, catalog);
  if (basket.lines.length === 0) return NextResponse.json({ error: "empty_basket" }, { status: 400 });
  if (basket.totalCents <= 0) return NextResponse.json({ error: "nothing_to_charge" }, { status: 400 });

  const order = await createOrder(basket, provider.id);
  const origin = new URL(req.url).origin;
  const { redirectUrl } = await provider.createCheckout(order, origin);
  return NextResponse.json({ ref: order.ref, redirectUrl, unknownIds: basket.unknownIds });
}
