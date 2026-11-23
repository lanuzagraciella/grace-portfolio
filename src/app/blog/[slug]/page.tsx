import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPost, getPosts, toMeta } from "@/lib/blog";
import { site } from "@/content/site";
import { BlogCard, PostCover } from "@/components/BlogCard";
import { NewsletterForm } from "@/components/NewsletterForm";

export async function generateStaticParams() {
  return (await getPosts()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: { type: "article", title: post.title, description: post.excerpt, publishedTime: post.date, images: post.cover ? [post.cover] : undefined },
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  const all = await getPosts();
  const related = all.filter((p) => p.slug !== post.slug).sort((a, b) => Number(b.category === post.category) - Number(a.category === post.category)).slice(0, 3).map(toMeta);
  const url = `${site.url}/blog/${post.slug}`;
  const share = [
    { label: "Pinterest", href: `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(url)}&description=${encodeURIComponent(post.title)}` },
    { label: "Threads", href: `https://www.threads.net/intent/post?text=${encodeURIComponent(`${post.title} ${url}`)}` },
    { label: "Email", href: `mailto:?subject=${encodeURIComponent(post.title)}&body=${encodeURIComponent(url)}` },
  ];
  const date = new Date(post.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const jsonLd = { "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, datePublished: post.date, description: post.excerpt, author: { "@type": "Person", name: site.name }, url };

  return (
    <article className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Link href="/blog" className="text-sm font-semibold text-terracotta-ink hover:underline">← All posts</Link>
      <p className="eyebrow mt-6">{post.category} · {post.readingMinutes} min read</p>
      <h1 className="mt-2 text-[clamp(2.4rem,6vw,4rem)]">{post.title}</h1>
      <p className="mt-3 text-lg text-cocoa-soft">{post.excerpt}</p>
      <p className="mt-3 text-sm text-cocoa-soft">By {site.name} · <time dateTime={post.date}>{date}</time></p>
      <div className="mt-8"><PostCover post={post} big /></div>
      <div className="prose-cozy mt-8" dangerouslySetInnerHTML={{ __html: post.html }} />
      <div className="mt-10 flex flex-wrap items-center gap-2 border-t-2 border-dashed border-cocoa/30 pt-6">
        <span className="font-display font-semibold">Share:</span>
        {share.map((s) => <a key={s.label} href={s.href} target="_blank" rel="noopener" className="btn btn-sm btn-secondary">{s.label}</a>)}
      </div>
      <section className="card mt-12 p-6">
        <h2 className="text-2xl">Enjoyed this?</h2>
        <p className="mb-4 text-cocoa-soft">Get the next post (and the odd freebie) in your inbox.</p>
        <NewsletterForm source={`post:${post.slug}`.slice(0, 40)} compact />
      </section>
      <section className="mt-16">
        <h2 className="text-3xl">Keep reading</h2>
        <div className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{related.map((p) => <BlogCard key={p.slug} post={p} />)}</div>
      </section>
    </article>
  );
}
