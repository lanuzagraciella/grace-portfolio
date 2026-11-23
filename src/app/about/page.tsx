import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content/site";
import { PhotoFrame } from "@/components/PhotoFrame";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = { title: "About Me", description: `The story behind ${site.name}'s little creative studio.` };

const tape = "absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 rotate-[-4deg] bg-butter/80 shadow-sm";

export default function AboutPage() {
  const a = site.about;
  return (
    <div className="overflow-hidden">
      {/* 1. intro */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 md:grid-cols-2">
        <Reveal className="space-y-5">
          <p className="eyebrow">About me</p>
          <h1 className="text-[clamp(2.6rem,6vw,4.6rem)]">Hello, I&apos;m {site.shortName}.</h1>
          <p className="text-lg text-cocoa-soft">{a.intro}</p>
          <p className="hand text-2xl text-olive-deep">pull up a chair — the kettle&apos;s on ♡</p>
        </Reveal>
        {/* scrapbook collage */}
        <div className="relative mx-auto h-[420px] w-full max-w-[460px]">
          <div className="absolute left-0 top-6 w-[62%] rotate-[-5deg]">
            <PhotoFrame className="aspect-[4/5] w-full !rounded-xl" label="portrait" />
            <span className={tape} />
          </div>
          <div className="absolute bottom-0 right-0 w-[52%] rotate-[6deg]">
            <PhotoFrame className="aspect-square w-full !rounded-xl" label="your desk" />
            <span className={tape} />
          </div>
          <div className="absolute right-4 top-0 rotate-[4deg] rounded-xl border-[1.5px] border-line bg-paper p-4 shadow-[var(--shadow-card)]">
            <p className="hand text-2xl leading-tight text-terracotta-ink">note to self:<br />make it cozy.</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/stickers/strawberry-milk.svg" alt="" className="sticker-img float absolute -bottom-4 left-6 w-24" style={{ ["--r" as string]: "-10deg" }} />
        </div>
      </section>

      {/* 2. story */}
      <section className="grid-paper border-y-2 border-cocoa/15 py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Reveal><h2 className="text-4xl sm:text-5xl">My story</h2></Reveal>
          <div className="mt-8 space-y-6">
            {a.story.map((p, i) => (
              <Reveal key={i} delay={i * 0.08}>
                <p className={`card p-6 text-lg ${i % 2 ? "rotate-[0.6deg]" : "rotate-[-0.6deg]"}`}>{p}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 3. what I love creating */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <Reveal><h2 className="text-center text-4xl sm:text-5xl">What I love creating</h2></Reveal>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {a.loves.map((l, i) => (
            <Reveal key={l.title} delay={i * 0.1}>
              <div className={`h-full rounded-[1.25rem] border-[1.5px] border-line p-7 ${["bg-butter", "bg-olive text-paper", "bg-blush"][i]}`}>
                <h3 className={`text-2xl ${i === 1 ? "!text-paper" : ""}`}>{l.title}</h3>
                <p className="mt-2">{l.note}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 4. process */}
      <section className="bg-paper py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal><h2 className="text-4xl sm:text-5xl">My creative process</h2></Reveal>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {a.process.map((s, i) => (
              <Reveal key={s.step} delay={i * 0.08}>
                <li className="relative h-full rounded-3xl border-2 border-dashed border-cocoa/40 p-6">
                  <span className="oval-label absolute -top-4 left-5 bg-terracotta">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="mt-2 text-2xl">{s.step}</h3>
                  <p className="mt-1 text-cocoa-soft">{s.text}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* 5. tools & inspiration */}
      <section className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
        <Reveal><h2 className="text-4xl sm:text-5xl">Favourite tools &amp; inspirations</h2></Reveal>
        <ul className="mt-8 flex flex-wrap justify-center gap-3">
          {a.tools.map((t, i) => (
            <li key={t} className={`oval-label text-sm ${["bg-olive-deep", "bg-terracotta", "bg-burnt", "bg-cocoa"][i % 4]}`} style={{ rotate: `${(i % 3) - 1 * 3}deg` }}>{t}</li>
          ))}
        </ul>
      </section>

      {/* 6. links */}
      <section className="px-4 sm:px-6">
        <div className="card mx-auto grid max-w-5xl gap-6 p-8 sm:grid-cols-2 sm:p-12">
          <div>
            <h2 className="text-4xl">Come say hi</h2>
            <p className="mt-2 text-cocoa-soft">Browse the shop, peek at my marketing work, or find me on socials.</p>
          </div>
          <div className="flex flex-wrap content-start gap-3">
            <Link href="/grocery" className="btn btn-primary btn-sm">Digital Grocery</Link>
            <Link href="/notion" className="btn btn-secondary btn-sm">Notion Shop</Link>
            <Link href="/portfolio/" className="btn btn-secondary btn-sm">Marketing portfolio</Link>
            {site.socials.map((s) => <a key={s.label} href={s.href} target="_blank" rel="me noopener" className="btn btn-olive btn-sm">{s.label}</a>)}
          </div>
        </div>
      </section>
    </div>
  );
}
