// Generates the PLACEHOLDER sticker + freebie artwork.
// Replace these with your own illustrations any time: drop PNG/SVG files in
// public/stickers (shop preview) and private-files/stickers (paid download),
// then point "image" / "delivery.file" at them in content/catalog.json.
//
//   node scripts/placeholder-art.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const INK = "#654635";
const C = {
  cream: "#FFFDF7", vanilla: "#FAF3DC", terracotta: "#B65D3D", burnt: "#D98056", olive: "#89964C",
  oliveDark: "#5F6A2E", butter: "#EBCB76", blush: "#EBC9C4", pink: "#F2AFB0", pinkDeep: "#E07F86",
  red: "#D9483B", blue: "#8FB6D9", blueDeep: "#4F7FB0", tray: "#CFE0EC",
};
const FONT = `font-family="'Fredoka','Arial Rounded MT Bold','Trebuchet MS',sans-serif" font-weight="700"`;

// Die-cut white border via a dilate filter, so every sticker gets the same edge.
const wrap = (body, defs = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
<defs>
<filter id="die" x="-20%" y="-20%" width="140%" height="140%">
<feMorphology in="SourceAlpha" operator="dilate" radius="7" result="d"/>
<feFlood flood-color="#FFFFFF"/><feComposite in2="d" operator="in" result="w"/>
<feMorphology in="SourceAlpha" operator="dilate" radius="8" result="d2"/>
<feFlood flood-color="#E9DFC6"/><feComposite in2="d2" operator="in" result="rim"/>
<feMerge><feMergeNode in="rim"/><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>
${defs}
</defs>
<g filter="url(#die)" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
${body}
</g>
</svg>
`;

const face = (x, y, s = 1) => `<g stroke="${INK}" fill="${INK}">
<circle cx="${x - 9 * s}" cy="${y}" r="${2.6 * s}" stroke-width="0"/>
<circle cx="${x + 9 * s}" cy="${y}" r="${2.6 * s}" stroke-width="0"/>
<path d="M${x - 4 * s} ${y + 5 * s} q${4 * s} ${4 * s} ${8 * s} 0" fill="none" stroke-width="${2.4 * s}"/>
<circle cx="${x - 15 * s}" cy="${y + 5 * s}" r="${3 * s}" fill="${C.pinkDeep}" stroke-width="0" opacity=".55"/>
<circle cx="${x + 15 * s}" cy="${y + 5 * s}" r="${3 * s}" fill="${C.pinkDeep}" stroke-width="0" opacity=".55"/>
</g>`;
const shine = (d) => `<path d="${d}" fill="none" stroke="#FFFFFF" stroke-width="5" opacity=".7"/>`;
const barcode = (x, y, w = 34, h = 18) => {
  let bars = "";
  const widths = [2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2];
  let cx = x + 3;
  for (const bw of widths) { if (cx + bw > x + w - 3) break; bars += `<rect x="${cx}" y="${y + 3}" width="${bw}" height="${h - 6}" fill="${INK}" stroke="none"/>`; cx += bw + 1.4; }
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#FFFFFF" stroke-width="2.5"/>${bars}`;
};
const priceTag = (x, y, text, fill = C.butter, rot = -12) =>
  `<g transform="rotate(${rot} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="${Math.max(21, text.length * 4.4 + 9)}" ry="13" fill="${fill}" stroke-width="3"/><text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="12" fill="${INK}" stroke="none" ${FONT}>${text}</text></g>`;

const art = {
  "strawberry-milk": wrap(`
<path d="M150 60 L176 22" stroke-width="10"/><path d="M150 60 L176 22" stroke="${C.cream}" stroke-width="5" stroke-dasharray="6 6"/>
<rect x="86" y="44" width="68" height="18" rx="3" fill="${C.blush}"/>
<path d="M70 98 L88 62 H152 L170 98 Z" fill="${C.blush}"/>
<rect x="70" y="96" width="100" height="120" rx="8" fill="${C.pink}"/>
${shine("M82 112 V150")}
<rect x="80" y="112" width="80" height="58" rx="26" fill="${C.cream}"/>
<path d="M120 124 c-14 -10 -22 4 -16 14 c4 7 12 12 16 14 c4 -2 12 -7 16 -14 c6 -10 -2 -24 -16 -14z" fill="${C.red}" stroke-width="3"/>
<path d="M112 122 l8 5 l8 -5 l-3 -6 l-5 3 l-5 -3z" fill="${C.olive}" stroke-width="2.5"/>
<g fill="${C.butter}" stroke="none"><circle cx="114" cy="135" r="1.6"/><circle cx="124" cy="133" r="1.6"/><circle cx="119" cy="142" r="1.6"/><circle cx="127" cy="141" r="1.6"/></g>
<text x="120" y="164" text-anchor="middle" font-size="11" fill="${C.terracotta}" stroke="none" ${FONT} letter-spacing="1">STRAWBERRY</text>
<text x="120" y="194" text-anchor="middle" font-size="18" fill="${C.cream}" stroke="none" ${FONT}>milk</text>
${face(120, 203, 0.7)}
`),

  butter: wrap(`
<g transform="rotate(-8 120 120)">
<rect x="34" y="70" width="160" height="104" rx="10" fill="url(#gingham)"/>
<rect x="56" y="84" width="116" height="76" rx="10" fill="${C.cream}" stroke-width="3"/>
<g transform="rotate(-8 88 92)"><ellipse cx="88" cy="94" rx="28" ry="12" fill="${C.red}" stroke-width="3"/><text x="88" y="98.5" text-anchor="middle" font-size="12" fill="${C.cream}" stroke="none" ${FONT}>FRESH</text></g>
<text x="112" y="134" text-anchor="middle" font-size="26" fill="${C.blueDeep}" stroke="none" ${FONT}>BUTTER</text>
<text x="112" y="152" text-anchor="middle" font-size="12" fill="${C.terracotta}" stroke="none" ${FONT} letter-spacing="2">SALTED</text>
</g>
<path d="M138 150 l44 -12 l18 18 l-44 14 z" fill="#FBE38A"/>
<path d="M138 150 l18 20 v20 l-18 -20 z" fill="${C.butter}"/>
<path d="M156 170 l44 -14 v20 l-44 14 z" fill="#F2CF62"/>
${priceTag(186, 62, "YUM", C.cream, 10)}
`, `<pattern id="gingham" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#FFFFFF"/><rect width="8" height="16" fill="${C.blue}" opacity=".7"/><rect width="16" height="8" fill="${C.blue}" opacity=".7"/></pattern>`),

  shrimp: wrap(`
<rect x="30" y="50" width="180" height="140" rx="22" fill="${C.tray}"/>
<rect x="42" y="62" width="156" height="116" rx="14" fill="#E3EEF5" stroke-width="2.5"/>
${[[88, 104, 0], [148, 104, 30], [116, 146, -20]].map(([x, y, r]) => `
<g transform="rotate(${r} ${x} ${y})">
<path d="M${x - 22} ${y + 6} a24 24 0 1 1 40 -14" fill="none" stroke="${INK}" stroke-width="27"/>
<path d="M${x - 22} ${y + 6} a24 24 0 1 1 40 -14" fill="none" stroke="#F49A7B" stroke-width="20"/>
<path d="M${x - 22} ${y + 6} a24 24 0 1 1 40 -14" fill="none" stroke="#FBC2A8" stroke-width="20" stroke-dasharray="3 10" stroke-linecap="butt"/>
<path d="M${x + 16} ${y - 10} l14 -10 l-2 16 z" fill="${C.burnt}" stroke-width="3"/>
<circle cx="${x - 24}" cy="${y + 2}" r="2.4" fill="${INK}" stroke="none"/>
</g>`).join("")}
${shine("M52 74 L84 66")}${shine("M170 170 L190 156")}
${priceTag(184, 58, "FRESH", C.butter, 14)}
`),

  chicken: wrap(`
<rect x="30" y="58" width="180" height="130" rx="20" fill="${C.cream}"/>
<rect x="44" y="72" width="152" height="102" rx="12" fill="${C.vanilla}" stroke-width="2.5"/>
${[[95, 120, -25], [148, 128, 20]].map(([x, y, r]) => `
<g transform="rotate(${r} ${x} ${y})">
<rect x="${x - 5}" y="${y + 14}" width="10" height="34" rx="4" fill="#FFFDF7"/>
<circle cx="${x - 7}" cy="${y + 50}" r="7" fill="#FFFDF7"/><circle cx="${x + 7}" cy="${y + 50}" r="7" fill="#FFFDF7"/>
<path d="M${x} ${y - 38} c26 0 34 30 20 46 c-8 10 -14 12 -20 12 c-6 0 -12 -2 -20 -12 c-14 -16 -6 -46 20 -46z" fill="#D98B4A"/>
<path d="M${x - 10} ${y - 24} c4 -6 10 -8 16 -6" fill="none" stroke="#F3C38A" stroke-width="5"/>
</g>`).join("")}
${shine("M56 84 L90 76")}
${barcode(150, 160)}
${priceTag(62, 168, "FRESH", C.butter, -10)}
`),

  fish: wrap(`
<g transform="rotate(-14 120 120)">
<rect x="22" y="64" width="196" height="112" rx="18" fill="${C.blue}"/>
<rect x="34" y="76" width="172" height="88" rx="12" fill="#B9D3EA" stroke-width="2.5"/>
<path d="M58 122 c18 -34 70 -44 108 -22 l24 -20 c-2 18 -2 30 2 42 c-6 2 -12 2 -26 -6 c-38 28 -92 22 -108 6z" fill="#E66E5C"/>
<path d="M66 128 c30 12 64 12 96 -6" fill="none" stroke="#F7C3B1" stroke-width="7"/>
<path d="M96 104 c-2 10 0 22 6 32" fill="none" stroke="${INK}" stroke-width="3"/>
<path d="M118 98 l10 -16 l16 18" fill="#F09A7C" stroke-width="3"/>
<circle cx="78" cy="114" r="6" fill="#FFFFFF" stroke-width="2.5"/><circle cx="79" cy="114" r="3" fill="${INK}" stroke="none"/>
${shine("M46 86 L84 80")}
</g>
${priceTag(186, 50, "FRESH", C.cream, 18)}
`),

  avocado: wrap(`
<path d="M120 30 c30 0 40 34 46 62 c10 40 14 60 0 86 c-12 22 -32 32 -46 32 c-14 0 -34 -10 -46 -32 c-14 -26 -10 -46 0 -86 c6 -28 16 -62 46 -62z" fill="#556B2F"/>
<path d="M120 44 c22 0 30 28 36 52 c8 34 10 52 0 74 c-10 18 -24 26 -36 26 c-12 0 -26 -8 -36 -26 c-10 -22 -8 -40 0 -74 c6 -24 14 -52 36 -52z" fill="#D9E3A1" stroke-width="3"/>
<path d="M120 54 c18 0 24 24 28 44 c6 28 8 44 0 62 c-8 14 -18 20 -28 20 c-10 0 -20 -6 -28 -20 c-8 -18 -6 -34 0 -62 c4 -20 10 -44 28 -44z" fill="#EEF2C0" stroke="none"/>
<circle cx="120" cy="140" r="30" fill="#A5673F"/>
${shine("M104 124 q6 -10 16 -10")}
${face(120, 142, 0.8)}
`),

  ginger: wrap(`
<g transform="rotate(10 120 120)">
<rect x="40" y="38" width="160" height="168" rx="20" fill="${C.terracotta}"/>
<rect x="52" y="50" width="136" height="144" rx="14" fill="#C97352" stroke-width="2.5"/>
</g>
<g stroke-width="11">${[[100, 110, 26, 20], [130, 130, 30, 22], [96, 150, 22, 18], [146, 98, 16, 24], [116, 84, 14, 18], [158, 156, 18, 14]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${INK}"/>`).join("")}</g>
<g stroke="none">${[[100, 110, 26, 20], [130, 130, 30, 22], [96, 150, 22, 18], [146, 98, 16, 24], [116, 84, 14, 18], [158, 156, 18, 14]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#E9C98E"/>`).join("")}</g>
<g fill="none" stroke="#C9A160" stroke-width="2.5"><path d="M86 108 h18"/><path d="M118 132 h22"/><path d="M90 152 h12"/><path d="M142 96 v10"/></g>
${shine("M60 62 L92 56")}
${barcode(140, 176)}
${priceTag(70, 186, "LOCAL", C.cream, -14)}
`),

  "green-onion": wrap(`
<g transform="rotate(-28 120 120)">
${[-18, -6, 6, 18].map((dx, i) => `
<path d="M${120 + dx} 186 C${120 + dx} 140 ${120 + dx * 1.6} 90 ${120 + dx * 2.4} ${28 + (i % 2) * 10}" fill="none" stroke="${INK}" stroke-width="17"/>
<path d="M${120 + dx} 186 C${120 + dx} 140 ${120 + dx * 1.6} 90 ${120 + dx * 2.4} ${28 + (i % 2) * 10}" fill="none" stroke="#7FA43A" stroke-width="11"/>
<path d="M${120 + dx} 186 L${120 + dx} 146" fill="none" stroke="#F4F7E6" stroke-width="11"/>`).join("")}
<path d="M98 188 c4 10 10 16 22 18 c12 -2 18 -8 22 -18 z" fill="#F4F7E6"/>
<g fill="none" stroke-width="2"><path d="M108 204 l-6 14"/><path d="M116 206 l-2 16"/><path d="M124 206 l2 16"/><path d="M132 204 l6 14"/></g>
<rect x="96" y="152" width="48" height="10" rx="5" fill="${C.pinkDeep}" stroke-width="3"/>
</g>
${priceTag(178, 182, "LOCAL", C.butter, 8)}
`),

  chili: wrap(`
${[[86, 70, -30, C.red], [126, 60, -5, "#C73A2E"], [160, 78, 24, C.red]].map(([x, y, r, col]) => `
<g transform="rotate(${r} ${x} ${y})">
<path d="M${x} ${y} c18 4 22 40 10 80 c-6 22 -14 34 -18 40 c-2 -14 -8 -40 -12 -70 c-4 -30 2 -52 20 -50z" fill="${col}"/>
<path d="M${x - 2} ${y + 14} c4 20 4 50 -2 74" fill="none" stroke="#F08D80" stroke-width="5"/>
<path d="M${x - 10} ${y + 2} c4 -8 14 -10 22 -4" fill="${C.olive}" stroke-width="3"/>
<path d="M${x} ${y - 2} c0 -12 6 -18 14 -22" fill="none" stroke="${C.oliveDark}" stroke-width="5"/>
</g>`).join("")}
${priceTag(76, 196, "PEPPAH", C.cream, -8)}
`),

  bread: wrap(`
<path d="M52 92 c0 -38 30 -50 46 -36 c10 -18 34 -18 44 0 c16 -14 46 -2 46 36 v92 c0 8 -6 14 -14 14 h-108 c-8 0 -14 -6 -14 -14z" fill="#F4E9D8" opacity=".9"/>
<path d="M66 106 c0 -26 20 -34 32 -24 c8 -14 26 -14 34 0 c12 -10 34 -2 34 24 v76 h-100z" fill="#E7A867"/>
<path d="M72 110 c0 -18 14 -24 24 -16 c6 -10 20 -10 26 0 c10 -8 26 -2 26 16 v70 h-76z" fill="#F7DDB0" stroke="none"/>
<path d="M98 82 v20 M132 82 v20" fill="none" stroke="#C9864A" stroke-width="3"/>
<rect x="70" y="138" width="92" height="34" rx="8" fill="${C.cream}" stroke-width="3"/>
<text x="116" y="160" text-anchor="middle" font-size="13" fill="${C.terracotta}" stroke="none" ${FONT}>MILK BREAD</text>
<path d="M98 40 h44 l-4 16 h-36 z" fill="${C.blue}"/>
${shine("M62 102 V140")}
`),

  mayo: wrap(`
<path d="M98 30 h44 l4 20 h-52 z" fill="${C.red}"/>
<path d="M104 34 l32 14 M136 34 l-32 14 M112 32 l24 10 M128 32 l-24 10" stroke="${C.cream}" stroke-width="2.5"/>
<rect x="92" y="48" width="56" height="16" rx="4" fill="${C.red}"/>
<path d="M92 64 c-28 22 -30 60 -24 100 c4 30 16 50 52 50 c36 0 48 -20 52 -50 c6 -40 4 -78 -24 -100z" fill="#FFF8E6"/>
${shine("M80 100 c-4 20 -4 40 0 60")}
<rect x="80" y="104" width="80" height="40" rx="16" fill="${C.cream}" stroke-width="3"/>
<text x="120" y="131" text-anchor="middle" font-size="22" fill="${C.red}" stroke="none" ${FONT}>MAYO</text>
${face(120, 172, 0.9)}
`),

  "soy-sauce": wrap(`
<path d="M106 40 h28 v18 h-28z" fill="${C.red}"/>
<path d="M134 46 l22 -10 l2 8 l-22 8z" fill="${C.red}" stroke-width="3"/>
<path d="M100 58 h40 l2 10 h-44z" fill="${C.red}"/>
<path d="M98 68 c-36 26 -48 64 -44 100 c2 28 22 46 66 46 c44 0 64 -18 66 -46 c4 -36 -8 -74 -44 -100z" fill="#4A2A1C"/>
<path d="M66 150 c0 -20 6 -38 20 -54" fill="none" stroke="#FFFFFF" stroke-width="5" opacity=".45"/>
<rect x="86" y="136" width="68" height="44" rx="10" fill="${C.cream}" stroke-width="3"/>
<text x="120" y="164" text-anchor="middle" font-size="18" fill="${C.terracotta}" stroke="none" ${FONT}>SOY</text>
<circle cx="120" cy="114" r="11" fill="none" stroke="${C.butter}" stroke-width="3"/>
`),

  eggs: wrap(`
<path d="M28 116 h184 l-14 74 h-156z" fill="#D8CDB8"/>
<path d="M28 116 l14 -60 h156 l14 60" fill="#E6DCC8"/>
${[52, 84, 116, 148, 180].map((x) => `<path d="M${x + 6} 116 v70" fill="none" stroke="#C2B59C" stroke-width="2.5"/>`).join("")}
${[44, 76, 108, 140, 172].concat([204]).slice(0, 6).map((x, i) => `<ellipse cx="${x + 10}" cy="${108 - (i % 2) * 4}" rx="15" ry="19" fill="${i === 2 ? "#FFFDF7" : "#F3DFC1"}"/>`).join("")}
${face(118, 108, 0.55)}
${priceTag(186, 62, "FREE", C.butter, 12)}
`),
};

// Freebie artwork
const mealPlanner = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842" width="595" height="842">
<rect width="595" height="842" fill="${C.cream}"/>
<rect x="24" y="24" width="547" height="794" rx="18" fill="none" stroke="${C.terracotta}" stroke-width="3"/>
<text x="297" y="88" text-anchor="middle" font-size="40" fill="${C.terracotta}" ${FONT}>Weekly Menu</text>
<text x="297" y="116" text-anchor="middle" font-size="14" fill="${C.olive}" ${FONT} letter-spacing="3">PLAN · SHOP · COOK · ENJOY</text>
${["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((d, i) => `<g transform="translate(48 ${150 + i * 92})"><rect width="330" height="80" rx="12" fill="#FFFFFF" stroke="${C.blush}" stroke-width="2"/><rect width="64" height="80" rx="12" fill="${C.butter}"/><text x="32" y="46" text-anchor="middle" font-size="16" fill="${C.cocoa ?? INK}" ${FONT}>${d}</text></g>`).join("")}
<rect x="394" y="150" width="154" height="636" rx="12" fill="#FFFFFF" stroke="${C.olive}" stroke-width="2"/>
<text x="471" y="182" text-anchor="middle" font-size="16" fill="${C.olive}" ${FONT}>Grocery list</text>
${Array.from({ length: 20 }, (_, i) => `<rect x="408" y="${206 + i * 28}" width="12" height="12" rx="3" fill="none" stroke="${INK}" stroke-width="1.5"/><line x1="428" y1="${218 + i * 28}" x2="534" y2="${218 + i * 28}" stroke="${C.blush}" stroke-width="1.5"/>`).join("")}
<text x="297" y="812" text-anchor="middle" font-size="11" fill="${INK}" font-family="sans-serif">Free for personal use · Grace Lanuza</text>
</svg>
`;
const wallpaper = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1170 2532" width="1170" height="2532">
<defs><pattern id="g" width="90" height="90" patternUnits="userSpaceOnUse"><rect width="90" height="90" fill="${C.vanilla}"/><path d="M90 0V90H0" fill="none" stroke="#ECE0BB" stroke-width="4"/></pattern></defs>
<rect width="1170" height="2532" fill="url(#g)"/>
<ellipse cx="585" cy="1500" rx="380" ry="420" fill="none" stroke="${C.olive}" stroke-width="34"/>
<ellipse cx="585" cy="1500" rx="300" ry="340" fill="none" stroke="${C.olive}" stroke-width="14" stroke-dasharray="40 30"/>
<g transform="rotate(-8 360 1100)"><ellipse cx="360" cy="1100" rx="150" ry="62" fill="${C.terracotta}"/><text x="360" y="1118" text-anchor="middle" font-size="52" fill="${C.cream}" ${FONT}>GINGER</text></g>
<g transform="rotate(10 830 1950)"><ellipse cx="830" cy="1950" rx="170" ry="66" fill="${C.olive}"/><text x="830" y="1968" text-anchor="middle" font-size="48" fill="${C.cream}" ${FONT}>GREEN ONION</text></g>
</svg>
`;
const pomodoroCover = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
<rect width="400" height="300" fill="${C.blush}"/>
<circle cx="200" cy="160" r="90" fill="${C.cream}" stroke="${INK}" stroke-width="6"/>
<rect x="180" y="52" width="40" height="22" rx="6" fill="${C.terracotta}" stroke="${INK}" stroke-width="5"/>
<text x="200" y="178" text-anchor="middle" font-size="48" fill="${C.terracotta}" ${FONT}>25:00</text>
</svg>
`;

for (const dir of ["public/stickers", "private-files/stickers", "public/freebies"]) mkdirSync(dir, { recursive: true });
for (const [name, svg] of Object.entries(art)) {
  writeFileSync(`public/stickers/${name}.svg`, svg);
  if (name !== "eggs") writeFileSync(`private-files/stickers/${name}.svg`, svg);
}
writeFileSync("public/freebies/meal-planner.svg", mealPlanner);
writeFileSync("public/freebies/wallpaper.svg", wallpaper);
writeFileSync("public/freebies/pomodoro-cover.svg", pomodoroCover);
console.log("placeholder art written:", Object.keys(art).length, "stickers");
