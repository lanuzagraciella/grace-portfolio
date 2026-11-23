"use client";

import { useState } from "react";
import { useCart } from "./CartContext";
import { formatMoney } from "@/lib/pricing";

/**
 * Sends ONLY product ids + quantities. The server prices the basket again
 * from the catalog and creates the order; the browser never sets the amount.
 */
export function CheckoutButton({ full = true }: { full?: boolean }) {
  const { lines, priced, ready } = useCart();
  const [state, setState] = useState<"idle" | "loading" | "closed" | "error">("idle");
  const empty = !ready || priced.lines.length === 0;

  async function go() {
    setState("loading");
    try {
      const r = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: lines.map(({ id, qty }) => ({ id, qty })) }),
      });
      if (r.status === 503) return setState("closed");
      const data = await r.json();
      if (!r.ok || !data.redirectUrl) return setState("error");
      try { localStorage.setItem("grace-pending-order", data.ref); } catch { /* ignore */ }
      window.location.assign(data.redirectUrl);
    } catch {
      setState("error");
    }
  }

  return (
    <div className="space-y-2">
      <button onClick={go} disabled={empty || state === "loading"} className={`btn btn-primary ${full ? "w-full" : ""}`}>
        {state === "loading" ? "Ringing you up…" : empty ? "Basket is empty" : `Check out · ${formatMoney(priced.totalCents, priced.currency)}`}
      </button>
      <p role="status" className="text-center font-sans text-xs text-cocoa-soft">
        {state === "closed" && "The till isn't open quite yet — checkout is coming very soon!"}
        {state === "error" && "Hmm, something went wrong. Please try again in a moment."}
        {state === "idle" && !empty && "Instant digital download after payment."}
      </p>
    </div>
  );
}
