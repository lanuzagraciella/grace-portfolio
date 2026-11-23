"use client";

import { useSearchParams } from "next/navigation";

export const THEMES = {
  butter: { bg: "#faf3dc", card: "#fffdf7", ink: "#b65d3d", soft: "#ebcb76" },
  olive: { bg: "#eef0dd", card: "#fffdf7", ink: "#5f6a2e", soft: "#89964c" },
  blush: { bg: "#f8e6e2", card: "#fffdf7", ink: "#9a4a2e", soft: "#ebc9c4" },
  terracotta: { bg: "#f3dccf", card: "#fffdf7", ink: "#654635", soft: "#d98056" },
} as const;
export type ThemeName = keyof typeof THEMES;

export function useWidgetTheme(fallback: ThemeName) {
  const p = useSearchParams();
  const t = p.get("theme") as ThemeName | null;
  return { theme: THEMES[t && t in THEMES ? t : fallback], params: p };
}

/** Full-viewport, transparent-friendly frame for a Notion embed. */
export function WidgetShell({ bg, children }: { bg: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center p-3" style={{ background: bg }}>
      {children}
    </div>
  );
}
