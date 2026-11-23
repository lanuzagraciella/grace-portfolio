import type { Metadata } from "next";
import Link from "next/link";
import { blogCategories, getPosts, toMeta } from "@/lib/blog";
import { BlogIndex } from "@/components/BlogIndex";
import { PostCover } from "@/components/BlogCard";
import { NewsletterForm } from "@/components/NewsletterForm";

export const metadata: Metadata = {
  title: "Blog",
  description: "Notes on creative life, Notion tutorials, digital planning and behind-the-scenes from the little studio.",
};

export default async function BlogPage() {
  const posts = (await getPosts()).map(toMeta);
  const featured = posts.find((p) => p.featured) ?? posts[0];
  const rest = posts.filter((p) => p.slug !== featured?.slug);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
      <header className="border-b-4 border-double border-cocoa/40 pb-6 text-center">
        <p className="eyebrow">The journal</p>
        <h1 className="text-[clamp(2.8rem,7vw,5.5rem)]">Notes from the little studio</h1>
        <p className="hand mt-1 text-2xl text-olive-deep">creative life · productivity · behind the scenes</p>
      </header>

      {featured && (
        <Link href={`/blog/${featured.slug}`} className="group mt-10 grid items-center gap-8 md:grid-cols-[1.3fr_1fr]">
          <div className="transition group-hover:-rotate-[0.5deg]"><PostCover post={featured} big /></div>
          <div className="space-y-3">
            <span className="oval-label bg-terracotta">featured</span>
            <p className="eyebrow">{featured.category} · {featured.readingMinutes} min read</p>
            <h2 className="text-4xl group-hover:underline group-hover:decoration-wavy group-hover:underline-offset-4 sm:text-5xl">{featured.title}</h2>
            <p className="text-lg text-cocoa-soft">{featured.excerpt}</p>
          </div>
        </Link>
      )}

      <BlogIndex posts={rest} categories={blogCategories} />

      <section className="gingham mt-20 rounded-[1.75rem] border-[1.5px] border-line p-3">
        <div className="grid items-center gap-6 rounded-[2rem] bg-vanilla p-8 md:grid-cols-2">
          <div><h2 className="text-3xl">Get new posts by email</h2><p className="text-cocoa-soft">A couple of letters a month. No spam, ever.</p></div>
          <NewsletterForm source="blog" />
        </div>
      </section>
    </div>
  );
}
