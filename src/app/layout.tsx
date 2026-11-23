import type { Metadata, Viewport } from "next";
import { Caveat, Fredoka, IBM_Plex_Mono, Nunito } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/components/cart/CartContext";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { site } from "@/content/site";
import { SiteChrome } from "@/components/SiteChrome";

const fredoka = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fredoka" });
const nunito = Nunito({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-nunito" });
const caveat = Caveat({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-caveat" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-plex-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} — a little corner of the internet`, template: `%s · ${site.name}` },
  description: site.description,
  openGraph: { siteName: site.name, type: "website" },
};
export const viewport: Viewport = { themeColor: "#faf3dc" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fredoka.variable} ${nunito.variable} ${caveat.variable} ${plexMono.variable}`}>
      <body className="paper-grain">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] btn btn-secondary btn-sm">
          Skip to content
        </a>
        <CartProvider>
          <SiteChrome><Header /></SiteChrome>
          <main id="main">{children}</main>
          <SiteChrome><Footer /></SiteChrome>
        </CartProvider>
      </body>
    </html>
  );
}
