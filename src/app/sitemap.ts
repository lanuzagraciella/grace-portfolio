import type { MetadataRoute } from "next";
import { site } from "@/content/site";
import { byKind } from "@/lib/catalog";
import { getPosts } from "@/lib/blog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["", "/about", "/grocery", "/notion", "/blog", "/freebies", "/contact"].map((p) => ({ url: `${site.url}${p}` }));
  const products = byKind("notion-template", "notion-widget").map((p) => ({ url: `${site.url}/notion/${p.slug}` }));
  const posts = (await getPosts()).map((p) => ({ url: `${site.url}/blog/${p.slug}`, lastModified: p.date }));
  return [...pages, ...products, ...posts];
}
