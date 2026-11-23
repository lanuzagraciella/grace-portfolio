import type { Metadata } from "next";
import { catalog } from "@/lib/catalog";
import { NewsletterForm } from "@/components/NewsletterForm";
import { DownloadIcon } from "@/components/ui/Icons";

export const metadata: Metadata = { title: "Freebies", description: "Free stickers, printables, wallpapers and Notion widget samples." };

const ROT = ["-rotate-1", "rotate-1", "rotate-[0.5deg]", "-rotate-[0.6deg]"];

export default function FreebiesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
      <header className="text-center">
        <p className="eyebrow">On the house</p>
        <h1 className="text-[clamp(2.6rem,6vw,4.6rem)]">The freebie pantry</h1>
        <p className="mx-auto mt-3 max-w-2xl text-lg text-cocoa-soft">
          Little gifts for your journals, desktops and Notion pages. Download straight away — no sign-up needed.
        </p>
      </header>

      <ul className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {catalog.freebies.map((f, i) => (
          <li key={f.id} className={`card flex flex-col overflow-hidden ${ROT[i % 4]} transition hover:rotate-0 hover:-translate-y-1`}>
            <div className="gingham-olive grid aspect-square place-items-center border-b-2 border-cocoa p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.image} alt={`${f.name} preview`} className="sticker-img max-h-full max-w-[80%] rounded-md" loading="lazy" />
            </div>
            <div className="flex flex-1 flex-col gap-2 p-5">
              <span className="oval-label w-fit bg-olive-deep text-[10px]">{f.type}</span>
              <h2 className="text-2xl">{f.name}</h2>
              <p className="flex-1 text-sm text-cocoa-soft">{f.description}</p>
              <div className="flex gap-2 pt-2">
                {f.file ? (
                  <a href={f.file} download={f.filename} className="btn btn-primary btn-sm flex-1"><DownloadIcon width={16} height={16} /> Download</a>
                ) : (
                  <a href={f.link} target="_blank" rel="noopener" className="btn btn-primary btn-sm flex-1">Open widget</a>
                )}
                <a href={f.file ?? f.link} target="_blank" rel="noopener" className="btn btn-secondary btn-sm">Preview</a>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <section className="gingham mx-auto mt-20 max-w-4xl rounded-[1.75rem] border-[1.5px] border-line p-3">
        <div className="grid items-center gap-6 rounded-[2rem] bg-vanilla p-8 md:grid-cols-2">
          <div>
            <h2 className="text-3xl">Want new freebies first?</h2>
            <p className="text-cocoa-soft">Totally optional — every freebie above is free to download either way.</p>
          </div>
          <NewsletterForm source="freebies" />
        </div>
      </section>
    </div>
  );
}
