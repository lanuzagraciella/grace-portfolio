import { site } from "@/content/site";

/**
 * Top-down olive wire grocery basket with wooden grips, drawn after Grace's
 * basket illustration (3:4). To use the original artwork instead, put the file
 * in /public/images and set `basketImage` in src/content/site.ts.
 * viewBox 300x400. The floor (where goods land) spans x 82–218, y 92–308.
 */
export const BASKET_ASPECT = "aspect-[3/4]";

const OLIVE = "#86922f";
const CREAM = "#fffbee";

export function BasketArt({ glow = false }: { glow?: boolean }) {
  if (site.basketImage) {
    return (
      <div className="relative h-full w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={site.basketImage} alt="" className="h-full w-full object-contain" draggable={false} />
        {glow && <div className="absolute inset-[6%] rounded-[12%] ring-8 ring-butter/80" />}
      </div>
    );
  }

  const floor = { x1: 82, y1: 92, x2: 218, y2: 308 };
  const rim = { x1: 50, y1: 62, x2: 250, y2: 338 };
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  const sides: [number, number, number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    sides.push([lerp(floor.x1, floor.x2, t), floor.y1, lerp(rim.x1 + 16, rim.x2 - 16, t), rim.y1 + 2]);
    sides.push([lerp(floor.x1, floor.x2, t), floor.y2, lerp(rim.x1 + 16, rim.x2 - 16, t), rim.y2 - 2]);
  }
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    sides.push([floor.x1, lerp(floor.y1, floor.y2, t), rim.x1 + 2, lerp(rim.y1 + 18, rim.y2 - 18, t)]);
    sides.push([floor.x2, lerp(floor.y1, floor.y2, t), rim.x2 - 2, lerp(rim.y1 + 18, rim.y2 - 18, t)]);
  }
  const vertical = Array.from({ length: 10 }, (_, i) => lerp(floor.x1, floor.x2, (i + 1) / 11));
  const horizontal = Array.from({ length: 15 }, (_, i) => lerp(floor.y1, floor.y2, (i + 1) / 16));

  const rimPath = "M50 86 Q50 62 74 62 C110 52 190 52 226 62 Q250 62 250 86 V314 Q250 338 226 338 C190 348 110 348 74 338 Q50 338 50 314 Z";
  const handle = (dir: 1 | -1) => {
    // one half of the handle wire, mirrored left/right
    const x = (v: number) => (dir === 1 ? v : 300 - v);
    return `M${x(122)} 35 H${x(108)} C${x(98)} 35 ${x(94)} 44 ${x(80)} 44 H${x(62)} Q${x(36)} 44 ${x(36)} 70 V330 Q${x(36)} 356 ${x(62)} 356 H${x(80)} C${x(94)} 356 ${x(98)} 365 ${x(108)} 365 H${x(122)}`;
  };
  const grip = (y: number) => (
    <g key={y}>
      <rect x="118" y={y - 10} width="64" height="20" rx="10" fill="#d8aa68" stroke="#b9884b" strokeWidth="2" />
      <path d={`M128 ${y - 3} q12 -4 22 0 t24 -1 M126 ${y + 4} q14 3 26 -1 t26 1`} stroke="#b9884b" strokeWidth="1.4" fill="none" opacity=".8" />
    </g>
  );

  return (
    <svg viewBox="0 0 300 400" className="h-full w-full overflow-visible" aria-hidden>
      <defs>
        <filter id="basket-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="2.2" />
        </filter>
      </defs>

      <g filter="url(#basket-rough)" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={rimPath} fill={CREAM} />
        {sides.map(([x1, y1, x2, y2], i) => <line key={`s${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={OLIVE} strokeWidth="5" />)}
        <rect x="60" y="76" width="180" height="248" rx="24" stroke={OLIVE} strokeWidth="4.5" />
        {vertical.map((v) => <line key={`v${v}`} x1={v} y1={floor.y1} x2={v} y2={floor.y2} stroke={OLIVE} strokeWidth="5" />)}
        {horizontal.map((h) => <line key={`h${h}`} x1={floor.x1} y1={h} x2={floor.x2} y2={h} stroke={OLIVE} strokeWidth="5" />)}
        <rect x={floor.x1} y={floor.y1} width={floor.x2 - floor.x1} height={floor.y2 - floor.y1} rx="16" stroke={OLIVE} strokeWidth="6" />
        <path d={rimPath} stroke={OLIVE} strokeWidth="7" />
        {/* handle wire */}
        <path d={handle(1)} stroke={OLIVE} strokeWidth="5.5" />
        <path d={handle(-1)} stroke={OLIVE} strokeWidth="5.5" />
        {/* side ring clips */}
        {[148, 252].map((y) => [44, 256].map((x) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r="10" fill={OLIVE} />
            <circle cx={x} cy={y} r="4" fill={CREAM} />
          </g>
        )))}
      </g>
      {grip(35)}
      {grip(365)}
      {glow && <path d={rimPath} fill="none" stroke="#ebcb76" strokeWidth="12" opacity="0.85" transform="translate(150 200) scale(1.06) translate(-150 -200)" />}
    </svg>
  );
}
