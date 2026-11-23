/**
 * Top-down olive wire grocery basket, after the illustrated basket in the
 * grocery reference. A subtle displacement filter keeps the wires hand-drawn.
 * viewBox is 400x340; the floor (where goods land) spans x 70–330, y 62–278.
 */
export function BasketArt({ glow = false }: { glow?: boolean }) {
  const olive = "#7d8a40";
  const oliveLight = "#9aa75a";
  const floorX = [70, 330];
  const floorY = [62, 278];
  const rimX = [22, 378];
  const rimY = [18, 322];

  const vertical = Array.from({ length: 9 }, (_, i) => floorX[0] + 22 + i * ((floorX[1] - floorX[0] - 44) / 8));
  const horizontal = Array.from({ length: 7 }, (_, i) => floorY[0] + 22 + i * ((floorY[1] - floorY[0] - 44) / 6));
  // Side wires from the floor edge up to the rim, giving the basket depth.
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const sides: [number, number, number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    sides.push([lerp(floorX[0], floorX[1], t), floorY[0], lerp(rimX[0] + 30, rimX[1] - 30, t), rimY[0]]);
    sides.push([lerp(floorX[0], floorX[1], t), floorY[1], lerp(rimX[0] + 30, rimX[1] - 30, t), rimY[1]]);
  }
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    sides.push([floorX[0], lerp(floorY[0], floorY[1], t), rimX[0], lerp(rimY[0] + 30, rimY[1] - 30, t)]);
    sides.push([floorX[1], lerp(floorY[0], floorY[1], t), rimX[1], lerp(rimY[0] + 30, rimY[1] - 30, t)]);
  }

  return (
    <svg viewBox="0 0 400 340" className="h-auto w-full overflow-visible" aria-hidden>
      <defs>
        <filter id="rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="3.2" />
        </filter>
        <radialGradient id="floorShade" cx="50%" cy="45%" r="70%">
          <stop offset="0%" stopColor="#f4f1d8" />
          <stop offset="100%" stopColor="#e2e2bc" />
        </radialGradient>
      </defs>

      {/* soft drop shadow */}
      <rect x="30" y="30" width="356" height="304" rx="46" fill="#654635" opacity="0.13" />

      <g filter="url(#rough)" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {/* side walls + floor */}
        <rect x={rimX[0]} y={rimY[0]} width={rimX[1] - rimX[0]} height={rimY[1] - rimY[0]} rx="44" fill="#ecebcb" />
        <rect x={floorX[0]} y={floorY[0]} width={floorX[1] - floorX[0]} height={floorY[1] - floorY[0]} rx="24" fill="url(#floorShade)" />
        {sides.map(([x1, y1, x2, y2], i) => (
          <line key={`s${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={oliveLight} strokeWidth="5" />
        ))}
        {vertical.map((x) => <line key={`v${x}`} x1={x} y1={floorY[0] + 6} x2={x} y2={floorY[1] - 6} stroke={oliveLight} strokeWidth="5" />)}
        {horizontal.map((y) => <line key={`h${y}`} x1={floorX[0] + 6} y1={y} x2={floorX[1] - 6} y2={y} stroke={oliveLight} strokeWidth="5" />)}
        <rect x={floorX[0]} y={floorY[0]} width={floorX[1] - floorX[0]} height={floorY[1] - floorY[0]} rx="24" stroke={olive} strokeWidth="9" />
        {/* middle band around the walls */}
        <rect x="46" y="40" width="308" height="260" rx="34" stroke={olive} strokeWidth="6" opacity="0.85" />
        {/* thick rim */}
        <rect x={rimX[0]} y={rimY[0]} width={rimX[1] - rimX[0]} height={rimY[1] - rimY[0]} rx="44" stroke={olive} strokeWidth="15" />
        <rect x={rimX[0]} y={rimY[0]} width={rimX[1] - rimX[0]} height={rimY[1] - rimY[0]} rx="44" stroke="#b9c37d" strokeWidth="4" strokeDasharray="1 18" />
        {/* folded handles */}
        <path d="M8 120 q-10 50 0 100" stroke={olive} strokeWidth="12" />
        <path d="M392 120 q10 50 0 100" stroke={olive} strokeWidth="12" />
        <rect x="2" y="112" width="18" height="24" rx="8" fill={olive} />
        <rect x="2" y="204" width="18" height="24" rx="8" fill={olive} />
        <rect x="380" y="112" width="18" height="24" rx="8" fill={olive} />
        <rect x="380" y="204" width="18" height="24" rx="8" fill={olive} />
      </g>
      {glow && <rect x="14" y="10" width="372" height="320" rx="50" fill="none" stroke="#ebcb76" strokeWidth="8" opacity="0.9" />}
    </svg>
  );
}
