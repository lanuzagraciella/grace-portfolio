"use client";

import { usePathname } from "next/navigation";

/** Hides the site header/footer on embeddable widget pages. */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  return usePathname().startsWith("/widgets") ? null : <>{children}</>;
}
