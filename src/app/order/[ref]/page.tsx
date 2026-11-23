import { headers } from "next/headers";
import { notFound } from "next/navigation";
import bwipjs from "bwip-js/node";
import { getOrder } from "@/lib/commerce/orders";
import { OrderExperience } from "@/components/receipt/OrderExperience";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your receipt", robots: { index: false, follow: false } };

export default async function OrderPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const order = await getOrder(ref);
  if (!order) notFound();

  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  // A real, scannable Code 128 barcode of the order reference — not decoration.
  const barcodeText = `ORD-${String(order.number).padStart(6, "0")}-GL`;
  const barcodeSvg = bwipjs.toSVG({ bcid: "code128", text: barcodeText, height: 12, scale: 2, barcolor: "1f2430", includetext: false });

  return <OrderExperience refId={order.ref} barcodeSvg={barcodeSvg} barcodeText={barcodeText} origin={origin} />;
}
