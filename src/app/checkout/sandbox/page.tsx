import { notFound } from "next/navigation";
import { getOrder, orderNumber } from "@/lib/commerce/orders";
import { getProvider } from "@/lib/commerce/provider";
import { formatMoney } from "@/lib/pricing";
import { SandboxPay } from "./SandboxPay";

export const dynamic = "force-dynamic";
export const metadata = { title: "Test checkout", robots: { index: false } };

export default async function SandboxCheckout({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  if (getProvider()?.id !== "sandbox") notFound();
  const { ref = "" } = await searchParams;
  const order = await getOrder(ref);
  if (!order || order.provider !== "sandbox") notFound();

  return (
    <div className="grid-paper min-h-[70vh] px-4 py-14">
      <div className="card mx-auto max-w-md overflow-hidden">
        <div className="bg-butter px-6 py-3 text-center font-display font-bold tracking-wider text-cocoa">
          TEST MODE · no real money moves
        </div>
        <div className="space-y-4 p-6">
          <h1 className="text-3xl">Sandbox checkout</h1>
          <p className="text-sm text-cocoa-soft">
            This page stands in for a real payment provider while the site is in development. It is switched off on the live site.
          </p>
          <ul className="space-y-1 font-mono text-sm">
            {order.lines.map((l) => (
              <li key={l.id} className="flex justify-between"><span>{l.name}</span><span>{formatMoney(l.lineCents, order.currency)}</span></li>
            ))}
            {order.discounts.map((d) => (
              <li key={d.id} className="flex justify-between text-terracotta-ink"><span>{d.label}</span><span>-{formatMoney(d.amountCents, order.currency)}</span></li>
            ))}
            <li className="flex justify-between border-t border-cocoa pt-2 font-semibold"><span>Total</span><span>{formatMoney(order.totalCents, order.currency)}</span></li>
          </ul>
          <p className="font-mono text-xs text-cocoa-soft">Order {orderNumber(order.number)} · status: {order.status}</p>
          <SandboxPay refId={order.ref} status={order.status} />
        </div>
      </div>
    </div>
  );
}
