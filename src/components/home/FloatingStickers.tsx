"use client";

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";

const STICKERS = [
  { src: "/stickers/strawberry-milk.svg", cls: "left-[-6%] top-[6%] w-[30%]", r: -12, speed: -60 },
  { src: "/stickers/butter.svg", cls: "right-[-10%] top-[2%] w-[34%]", r: 10, speed: -110 },
  { src: "/stickers/avocado.svg", cls: "left-[-10%] bottom-[10%] w-[26%]", r: 8, speed: -40 },
  { src: "/stickers/chili.svg", cls: "right-[-8%] bottom-[18%] w-[26%]", r: -6, speed: -90 },
  { src: "/stickers/soy-sauce.svg", cls: "right-[22%] bottom-[-8%] w-[22%]", r: 4, speed: -30 },
];

/** Stickers orbiting the portrait; they drift at different speeds on scroll. */
export function FloatingStickers() {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  return (
    <>
      {STICKERS.map((s, i) => <Sticker key={s.src} {...s} i={i} scrollY={scrollY} reduce={!!reduce} />)}
    </>
  );
}

function Sticker({ src, cls, r, speed, i, scrollY, reduce }: (typeof STICKERS)[number] & { i: number; scrollY: MotionValue<number>; reduce: boolean }) {
  const y = useTransform(scrollY, [0, 600], [0, reduce ? 0 : speed]);
  return (
    <motion.div className={`pointer-events-none absolute z-10 ${cls}`} style={{ y }}>
      <motion.div
        initial={reduce ? false : { scale: 0, rotate: -40 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.2 + i * 0.1 }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="sticker-img float w-full" style={{ ["--r" as string]: `${r}deg`, animationDelay: `${i * -1.3}s` }} />
      </motion.div>
    </motion.div>
  );
}
