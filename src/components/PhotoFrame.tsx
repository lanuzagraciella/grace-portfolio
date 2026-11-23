/** Arched photo frame. Pass `src` once you have a photo; until then it shows a friendly placeholder. */
export function PhotoFrame({ src, alt = "", label = "your photo here", className = "" }: { src?: string; alt?: string; label?: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-t-[999px] rounded-b-[2.5rem] border-[1.5px] border-line bg-blush shadow-[var(--shadow-card)] ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="gingham grid h-full w-full place-items-center">
          <div className="rounded-2xl bg-paper/90 px-5 py-3 text-center">
            <p className="hand text-3xl text-terracotta-ink">{label}</p>
            <p className="text-xs text-cocoa-soft">swap in /public/images</p>
          </div>
        </div>
      )}
    </div>
  );
}
