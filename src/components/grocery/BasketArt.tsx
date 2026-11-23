/**
 * Top-down olive wire grocery basket, after the illustrated basket in the
 * grocery reference: tall, thick rounded rim, wire walls angling down to a
 * meshed floor. A displacement filter keeps the wires hand-drawn.
 * viewBox 400x540. The floor (where goods land) is roughly x 74–326, y 70–470.
 */
export const BASKET_VIEW = { w: 400, h: 540 };

export function BasketArt({ glow = false }: { glow?: boolean }) {
  const { w, h } = BASKET_VIEW;
  const olive = "#7d8a40";
  const oliveLight = "#97a456";
  const rim = { x1: 26, y1: 22, x2: w - 26, y2: h - 22 };
  const floor = { x1: 74, y1: 70, x2: w - 74, y2: h - 70 };
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  const sides: [number, number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    sides.push([lerp(floor.x1, floor.x2, t), floor.y1, lerp(rim.x1 + 34, rim.x2 - 34, t), rim.y1]);
    sides.push([lerp(floor.x1, floor.x2, t), floor.y2, lerp(rim.x1 + 34, rim.x2 - 34, t), rim.y2]);
  }
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    sides.push([floor.x1, lerp(floor.y1, floor.y2, t), rim.x1, lerp(rim.y1 + 34, rim.y2 - 34, t)]);
    sides.push([floor.x2, lerp(floor.y1, floor.y2, t), rim.x2, lerp(rim.y1 + 34, rim.y2 - 34, t)]);
  }
  const vertical = Array.from({ length: 7 }, (_, i) => lerp(floor.x1, floor.x2, (i + 1) / 8));
  const horizontal = Array.from({ length: 11 }, (_, i) => lerp(floor.y1, floor.y2, (i + 1) / 12));

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-full w-full overflow-visible" aria-hidden>
      <defs>
        <filter id="rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <rect x={rim.x1 + 8} y={rim.y1 + 12} width={rim.x2 - rim.x1} height={rim.y2 - rim.y1} rx="52" fill="#654635" opacity="0.12" />

      <g filter="url(#rough)" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {sides.map(([x1, y1, x2, y2], i) => <line key={`s${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={oliveLight} strokeWidth="7" />)}
        {/* bands around the walls */}
        <rect x="50" y="46" width={w - 100} height={h - 92} rx="40" stroke={olive} strokeWidth="7" />
        {vertical.map((x) => <line key={`v${x}`} x1={x} y1={floor.y1} x2={x} y2={floor.y2} stroke={oliveLight} strokeWidth="7" />)}
        {horizontal.map((y) => <line key={`h${y}`} x1={floor.x1} y1={y} x2={floor.x2} y2={y} stroke={oliveLight} strokeWidth="7" />)}
        <rect x={floor.x1} y={floor.y1} width={floor.x2 - floor.x1} height={floor.y2 - floor.y1} rx="26" stroke={olive} strokeWidth="11" />
        {/* thick rim */}
        <rect x={rim.x1} y={rim.y1} width={rim.x2 - rim.x1} height={rim.y2 - rim.y1} rx="52" stroke={olive} strokeWidth="18" />
        {/* side handle clips */}
        {[150, 390].map((y) => (
          <g key={y}>
            <rect x={rim.x1 - 16} y={y - 14} width="22" height="28" rx="9" fill={olive} />
            <rect x={rim.x2 - 6} y={y - 14} width="22" height="28" rx="9" fill={olive} />
          </g>
        ))}
      </g>
      {glow && <rect x={rim.x1 - 12} y={rim.y1 - 12} width={rim.x2 - rim.x1 + 24} height={rim.y2 - rim.y1 + 24} rx="62" fill="none" stroke="#ebcb76" strokeWidth="10" opacity="0.9" />}
    </svg>
  );
}
