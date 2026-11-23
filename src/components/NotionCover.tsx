import type { Product, Theme } from "@/lib/types";

const THEME: Record<Theme, { bg: string; accent: string; soft: string }> = {
  butter: { bg: "#f7e4a8", accent: "#b65d3d", soft: "#fff6d6" },
  olive: { bg: "#d5dbb0", accent: "#5f6a2e", soft: "#f1f3e0" },
  blush: { bg: "#f2d7d2", accent: "#9a4a2e", soft: "#fdf1ee" },
  terracotta: { bg: "#e9b49c", accent: "#654635", soft: "#fbe9df" },
  burnt: { bg: "#f0c29f", accent: "#654635", soft: "#fdeee2" },
};

/**
 * A drawn "screenshot" of the product used until real mockups exist.
 * Set `cover` on the product in content/catalog.json to use your image instead.
 */
export function NotionCover({ product, small = false }: { product: Product; small?: boolean }) {
  const t = THEME[product.theme ?? "butter"];
  if (product.cover) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={product.cover} alt={`${product.name} preview`} className="aspect-[4/3] w-full rounded-2xl object-cover" />;
  }
  return (
    <div
      role="img"
      aria-label={`${product.name} preview illustration`}
      className={`relative aspect-[4/3] w-full overflow-hidden ${small ? "rounded-xl" : "rounded-[1.25rem]"} border-[1.5px] border-line`}
      style={{ background: t.bg }}
    >
      {product.kind === "notion-widget" ? <WidgetArt widget={product.widget} t={t} /> : <PageArt t={t} title={product.name} small={small} />}
    </div>
  );
}

function PageArt({ t, title, small }: { t: (typeof THEME)[Theme]; title: string; small: boolean }) {
  return (
    <div className="absolute inset-[8%] rounded-lg bg-paper shadow-[0_10px_20px_-12px_rgb(101_70_53/.6)]">
      <div className="h-[22%] rounded-t-lg" style={{ background: `repeating-linear-gradient(45deg, ${t.soft} 0 8px, ${t.bg} 8px 16px)` }} />
      <div className="absolute left-[7%] top-[13%] grid h-[18%] aspect-square place-items-center rounded-md border-2 border-paper text-[10px]" style={{ background: t.accent }} />
      <div className="px-[7%] pt-[9%]">
        {!small && <p className="truncate font-display text-[13px] font-bold" style={{ color: t.accent }}>{title}</p>}
        <div className="mt-[5%] grid grid-cols-3 gap-[5%]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1 rounded-md p-1.5" style={{ background: t.soft }}>
              <div className="h-1.5 w-3/4 rounded-full" style={{ background: t.accent, opacity: 0.7 }} />
              <div className="h-1 w-full rounded-full bg-cocoa/15" />
              <div className="h-1 w-2/3 rounded-full bg-cocoa/15" />
              <div className="flex gap-0.5 pt-0.5">
                {[0, 1, 2, 3].map((j) => <span key={j} className="h-1.5 w-1.5 rounded-sm border border-cocoa/40" style={{ background: j <= i ? t.bg : "transparent" }} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WidgetArt({ widget, t }: { widget?: string; t: (typeof THEME)[Theme] }) {
  const face = "grid place-items-center rounded-[18%] border-[1.5px] border-line bg-paper shadow-[0_10px_24px_-14px_rgb(101_70_53/.5)]";
  if (widget === "analog-clock") {
    return (
      <div className="absolute inset-0 grid place-items-center">
        <div className="relative aspect-square w-[52%] rounded-full border-[6px] bg-paper" style={{ borderColor: t.accent }}>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className="absolute left-1/2 top-1/2 h-[42%] w-0.5 origin-top -translate-x-1/2" style={{ rotate: `${i * 30 + 180}deg` }}>
              <span className="absolute bottom-0 h-2 w-0.5 bg-cocoa/60" />
            </span>
          ))}
          <span className="absolute left-1/2 top-1/2 h-[28%] w-1 origin-top -translate-x-1/2 rounded bg-cocoa" style={{ rotate: "200deg" }} />
          <span className="absolute left-1/2 top-1/2 h-[38%] w-0.5 origin-top -translate-x-1/2 rounded bg-cocoa" style={{ rotate: "300deg" }} />
          <span className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: t.accent }} />
        </div>
      </div>
    );
  }
  const text = widget === "pomodoro" ? "25:00" : widget === "countdown" ? "42 days" : "10:24";
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className={`${face} w-[64%] py-[7%]`}>
        <span className="font-display text-[clamp(18px,5vw,42px)] font-bold leading-none" style={{ color: t.accent }}>{text}</span>
        <span className="hand text-sm text-cocoa-soft">{widget === "pomodoro" ? "focus round 1" : widget === "countdown" ? "until holiday" : "tuesday"}</span>
      </div>
    </div>
  );
}
