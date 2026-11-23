import type { Metadata } from "next";
import { site } from "@/content/site";
import { ContactForm } from "@/components/ContactForm";

export const metadata: Metadata = { title: "Contact", description: `Say hello to ${site.name} — questions, orders, commissions and collaborations.` };

export default function ContactPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-4 pt-14 sm:px-6 md:grid-cols-[0.9fr_1.1fr]">
      <div className="space-y-5">
        <p className="eyebrow">Contact</p>
        <h1 className="text-[clamp(2.6rem,6vw,4.4rem)]">Let&apos;s chat!</h1>
        <p className="text-lg text-cocoa-soft">
          Questions about an order, a custom sticker idea, or a collaboration you&apos;d like to dream up together? Drop me a note — I read every message.
        </p>
        <div className="card rotate-[-1deg] p-5">
          <p className="font-display font-semibold">Business &amp; collaborations</p>
          <p className="text-sm text-cocoa-soft">Choose “Collaboration” or “Business inquiry” and share a little about your project, timeline and budget.</p>
        </div>
        <div>
          <p className="font-display font-semibold">Find me elsewhere</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {site.socials.map((s) => <li key={s.label}><a href={s.href} target="_blank" rel="me noopener" className="btn btn-sm btn-secondary">{s.label}</a></li>)}
          </ul>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/stickers/mayo.svg" alt="" className="sticker-img float hidden w-28 md:block" style={{ ["--r" as string]: "-8deg" }} />
      </div>
      <ContactForm />
    </div>
  );
}
