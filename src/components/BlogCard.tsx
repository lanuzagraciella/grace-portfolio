import Link from "next/link";
import type { PostMeta } from "@/lib/blog";

const COVER: Record<string, string> = {
  butter: "bg-butter", olive: "bg-olive", blush: "bg-blush", terracotta: "bg-terracotta", burnt: "bg-burnt",
};

export function PostCover({ post, big = false }: { post: PostMeta; big?: boolean }) {
  if (post.cover) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={post.cover} alt="" className={`w-full rounded-2xl object-cover ${big ? "aspect-[16/9]" : "aspect-[4/3]"}`} />;
  }
  return (
    <div className={`relative grid w-full place-items-center overflow-hidden rounded-[1.25rem] border-[1.5px] border-line ${COVER[post.coverColor ?? "butter"] ?? "bg-butter"} ${big ? "aspect-[16/9]" : "aspect-[4/3]"}`}>
      <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "radial-gradient(var(--color-paper) 2px, transparent 2.5px)", backgroundSize: "18px 18px" }} />
      <span className="oval-label relative -rotate-3 bg-paper px-5 text-cocoa">{post.category}</span>
    </div>
  );
}

export function BlogCard({ post }: { post: PostMeta }) {
  const date = new Date(post.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return (
    <article className="group">
      <Link href={`/blog/${post.slug}`} className="block space-y-3">
        <div className="transition duration-300 group-hover:-translate-y-1 group-hover:rotate-[-0.6deg]"><PostCover post={post} /></div>
        <p className="eyebrow">{post.category} · {post.readingMinutes} min read</p>
        <h3 className="text-2xl group-hover:underline group-hover:decoration-wavy group-hover:underline-offset-4">{post.title}</h3>
        <p className="text-cocoa-soft">{post.excerpt}</p>
        <p className="text-sm text-cocoa-soft"><time dateTime={post.date}>{date}</time></p>
      </Link>
    </article>
  );
}
