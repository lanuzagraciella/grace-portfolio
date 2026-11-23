"use client";

import { useState } from "react";

export function SandboxPay({ refId, status }: { refId: string; status: string }) {
  const [busy, setBusy] = useState(false);
  async function pay(outcome: "approve" | "decline") {
    setBusy(true);
    const r = await fetch("/api/sandbox/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: refId, outcome }),
    });
    const data = await r.json().catch(() => ({}));
    const next: string = data.ref ?? refId;
    try {
      if (localStorage.getItem("grace-pending-order") === refId) localStorage.setItem("grace-pending-order", next);
    } catch { /* ignore */ }
    // Like a real provider, we return to the order page, which then asks the
    // server whether the payment was actually confirmed.
    window.location.assign(`/order/${encodeURIComponent(next)}`);
  }
  if (status !== "pending") {
    return <a className="btn btn-secondary w-full" href={`/order/${refId}`}>View this order</a>;
  }
  return (
    <div className="grid gap-3">
      <button className="btn btn-olive" disabled={busy} onClick={() => pay("approve")}>Approve test payment</button>
      <button className="btn btn-secondary" disabled={busy} onClick={() => pay("decline")}>Decline test payment</button>
    </div>
  );
}
