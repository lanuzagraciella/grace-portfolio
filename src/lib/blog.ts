import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";

export interface PostMeta {
  slug: string;
  title: string;
  date: string;
  category: string;
  excerpt: string;
  cover?: string;
  coverColor?: string;
  featured?: boolean;
  readingMinutes: number;
}
export interface Post extends PostMeta { html: string }

export const blogCategories = ["Creative Life", "Productivity", "Notion Tutorials", "Digital Planning", "Design", "Behind the Scenes", "Resources"];

const DIR = path.join(process.cwd(), "content", "blog");

async function load(file: string): Promise<Post> {
  const src = await fs.readFile(path.join(DIR, file), "utf8");
  const { data, content } = matter(src);
  const words = content.split(/\s+/).filter(Boolean).length;
  return {
    slug: file.replace(/\.md$/, ""),
    title: String(data.title),
    date: new Date(data.date).toISOString(),
    category: String(data.category ?? "Creative Life"),
    excerpt: String(data.excerpt ?? ""),
    cover: data.cover,
    coverColor: data.coverColor,
    featured: Boolean(data.featured),
    readingMinutes: Math.max(1, Math.round(words / 220)),
    html: await marked.parse(content),
  };
}

export async function getPosts(): Promise<Post[]> {
  const files = (await fs.readdir(DIR)).filter((f) => f.endsWith(".md"));
  const posts = await Promise.all(files.map(load));
  return posts.sort((a, b) => b.date.localeCompare(a.date));
}
export async function getPost(slug: string) {
  if (!/^[a-z0-9-]+$/.test(slug)) return undefined;
  return (await getPosts()).find((p) => p.slug === slug);
}
export const toMeta = ({ html: _html, ...m }: Post): PostMeta => m;
