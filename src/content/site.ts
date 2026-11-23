/**
 * Website copy in one place. Anything in [square brackets] is a placeholder
 * for you to replace — I didn't want to invent facts about you.
 */
export const site = {
  name: "Grace Lanuza",
  shortName: "Grace",
  shopName: "the little digital grocery",
  /** Your basket artwork for the Digital Grocery, e.g. "/images/basket.png".
   *  Leave empty to use the drawn SVG version. */
  basketImage: "",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  description:
    "A little corner of the internet, made with love — playful digital stickers, Notion templates, cozy widgets and freebies by Grace Lanuza.",
  nav: [
    { href: "/", label: "Home" },
    { href: "/about", label: "About Me" },
    { href: "/grocery", label: "Digital Grocery" },
    { href: "/notion", label: "Notion Shop" },
    { href: "/blog", label: "Blog" },
    { href: "/freebies", label: "Freebies" },
    { href: "/contact", label: "Contact" },
  ],
  socials: [
    { label: "Instagram", href: "https://instagram.com/" },
    { label: "Pinterest", href: "https://pinterest.com/" },
    { label: "TikTok", href: "https://tiktok.com/" },
  ],
  hero: {
    eyebrow: "Hello & welcome in",
    title: "A little corner of the internet, made with love.",
    body:
      "Welcome to my creative little world, where I turn everyday ideas into playful digital goodies, thoughtful templates, and things that make life a little more delightful.",
  },
  about: {
    intro:
      "[Write a two-sentence hello here — who you are, where you're based, and what you make.]",
    story: [
      "[How you started drawing / designing. A small moment that made you want to create.]",
      "[What led you to digital stickers and Notion. Keep it honest and short.]",
      "[What you hope people feel when they use your work.]",
    ],
    loves: [
      { title: "Illustrated groceries", note: "[why food is your favourite thing to draw]" },
      { title: "Notion systems", note: "[what you love about building calm, tidy workspaces]" },
      { title: "Tiny widgets", note: "[the little clocks and timers that make a page feel alive]" },
    ],
    process: [
      { step: "Notice", text: "[Where ideas come from — markets, kitchens, daily rituals]" },
      { step: "Sketch", text: "[Your sketching tools and habits]" },
      { step: "Colour", text: "[How you choose palettes]" },
      { step: "Package", text: "[How you test and prepare each download]" },
    ],
    tools: ["[Procreate]", "[Notion]", "[Figma]", "[Your favourite brush pack]", "[A café you love]", "[A book or artist that inspires you]"],
  },
};
