"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { contactSchema, inquiryTypes } from "@/lib/forms";

type Errors = Partial<Record<"name" | "email" | "inquiry" | "message", string>>;

export function ContactForm() {
  const started = useRef(Date.now());
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errors, setErrors] = useState<Errors>({});
  const [serverMsg, setServerMsg] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = {
      name: String(fd.get("name") ?? ""),
      email: String(fd.get("email") ?? ""),
      inquiry: String(fd.get("inquiry") ?? ""),
      message: String(fd.get("message") ?? ""),
      website: String(fd.get("website") ?? ""),
      startedAt: started.current,
    };
    const parsed = contactSchema.safeParse(data);
    if (!parsed.success) {
      const fe = parsed.error.flatten().fieldErrors;
      setErrors({ name: fe.name?.[0], email: fe.email?.[0], inquiry: fe.inquiry?.[0], message: fe.message?.[0] });
      return;
    }
    setErrors({});
    setState("sending");
    const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).catch(() => null);
    if (r?.ok) return setState("sent");
    const body = await r?.json().catch(() => null);
    setServerMsg(body?.message ?? "Something went wrong — please try again in a moment.");
    setState("error");
  }

  const field = (name: keyof Errors) => ({ "aria-invalid": !!errors[name] || undefined, "aria-describedby": errors[name] ? `${name}-err` : undefined });
  const Err = ({ name }: { name: keyof Errors }) => errors[name] ? <p id={`${name}-err`} className="mt-1 text-sm font-semibold text-terracotta-ink">{errors[name]}</p> : null;

  return (
    <div className="gingham rounded-[1.75rem] border-[1.5px] border-line p-3">
      <div className="rounded-[2rem] bg-paper p-6 sm:p-8">
        <AnimatePresence mode="wait">
          {state === "sent" ? (
            <motion.div key="sent" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} role="status" className="py-12 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/stickers/strawberry-milk.svg" alt="" className="sticker-img mx-auto w-28" />
              <h2 className="mt-4 text-3xl">Message received!</h2>
              <p className="mt-2 text-cocoa-soft">Thank you for writing. I&apos;ll get back to you as soon as I can.</p>
            </motion.div>
          ) : (
            <motion.form key="form" onSubmit={submit} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="font-display font-semibold">Name</span>
                  <input name="name" autoComplete="name" className="field mt-1" {...field("name")} />
                  <Err name="name" />
                </label>
                <label className="block">
                  <span className="font-display font-semibold">Email</span>
                  <input name="email" type="email" autoComplete="email" className="field mt-1" {...field("email")} />
                  <Err name="email" />
                </label>
              </div>
              <label className="block">
                <span className="font-display font-semibold">What&apos;s it about?</span>
                <select name="inquiry" defaultValue="" className="field mt-1" {...field("inquiry")}>
                  <option value="" disabled>Choose one…</option>
                  {inquiryTypes.map((t) => <option key={t}>{t}</option>)}
                </select>
                <Err name="inquiry" />
              </label>
              <label className="block">
                <span className="font-display font-semibold">Message</span>
                <textarea name="message" rows={6} className="field mt-1 resize-y" {...field("message")} />
                <Err name="message" />
              </label>
              {/* honeypot — hidden from people, irresistible to bots */}
              <div aria-hidden className="absolute -left-[9999px]"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
              {state === "error" && <p role="alert" className="font-semibold text-terracotta-ink">{serverMsg}</p>}
              <button className="btn btn-primary w-full" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send message"}</button>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
