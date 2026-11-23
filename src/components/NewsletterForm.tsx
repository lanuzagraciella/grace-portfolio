"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";

export function NewsletterForm({ source = "site", compact = false }: { source?: string; compact?: boolean }) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) { setState("error"); setMsg("Please tick the box so I know it's okay to email you."); return; }
    setState("sending");
    const r = await fetch("/api/newsletter", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, consent, source, website: (e.target as HTMLFormElement).website.value }),
    }).catch(() => null);
    if (r?.ok) { setState("done"); return; }
    const data = await r?.json().catch(() => null);
    setState("error");
    setMsg(data?.issues?.email?.[0] ?? data?.message ?? "Something went wrong — please try again.");
  }

  return (
    <AnimatePresence mode="wait">
      {state === "done" ? (
        <motion.div key="done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} role="status" className="rounded-3xl border-2 border-dashed border-olive bg-paper p-6 text-center">
          <p className="hand text-4xl text-olive-deep">you&apos;re on the list ♡</p>
          <p className="mt-1 text-cocoa-soft">Thank you! Watch your inbox for little letters and freebies. Unsubscribe any time.</p>
        </motion.div>
      ) : (
        <motion.form key="form" onSubmit={submit} className={`space-y-3 ${compact ? "" : "max-w-lg"}`} noValidate>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex-1">
              <span className="sr-only">Email address</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field rounded-full" />
            </label>
            <button className="btn btn-primary" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Sign me up"}</button>
          </div>
          {/* honeypot */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
          <label className="flex items-start gap-2 text-sm text-cocoa">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-terracotta" />
            <span>Yes, email me new goodies, freebies and blog posts. I can unsubscribe any time.</span>
          </label>
          {state === "error" && <p role="alert" className="text-sm font-semibold text-terracotta-ink">{msg}</p>}
        </motion.form>
      )}
    </AnimatePresence>
  );
}
