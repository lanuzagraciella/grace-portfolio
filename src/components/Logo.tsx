import { site } from "@/content/site";

/** Text wordmark styled after the chunky retro shop sign. Swap for an SVG logo later. */
export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className="flex flex-col items-center leading-none">
      <span
        className={`whitespace-nowrap font-display font-bold uppercase tracking-[0.1em] text-terracotta sm:tracking-[0.14em] ${small ? "text-xl" : "text-[22px] sm:text-[34px]"}`}
        style={{ textShadow: "0 2px 0 rgb(101 70 53 / 0.18)" }}
      >
        {site.name}
      </span>
      <span className={`hand -mt-0.5 text-olive-deep ${small ? "text-base" : "text-lg sm:text-xl"}`}>studio &amp; little grocery</span>
    </span>
  );
}
