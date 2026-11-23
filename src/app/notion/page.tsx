import type { Metadata } from "next";
import { Suspense } from "react";
import { byKind } from "@/lib/catalog";
import { NotionShop } from "@/components/NotionShop";

export const metadata: Metadata = {
  title: "Notion Shop",
  description: "Cozy Notion templates and little widgets — planners, dashboards, clocks and Pomodoro timers.",
};

export default function NotionPage() {
  return (
    <div>
      <section className="mx-auto max-w-6xl px-4 pb-6 pt-14 text-center sm:px-6">
        <p className="eyebrow">The Notion shop</p>
        <h1 className="mt-1 text-[clamp(2.4rem,6vw,4.4rem)]">Templates &amp; widgets for a calmer workspace</h1>
        <p className="mx-auto mt-3 max-w-2xl text-lg text-cocoa-soft">
          Thoughtful Notion systems that feel like home, plus tiny clocks and timers that make a page come alive. Everything is delivered instantly after purchase.
        </p>
      </section>
      <Suspense>
        <NotionShop templates={byKind("notion-template")} widgets={byKind("notion-widget")} />
      </Suspense>
    </div>
  );
}
