# Draws the product and hero bottle images as SVG still lifes.
# Usage (from store/): python3 tools/draw-bottles.py images/products
# Generates perfume bottle still lifes in the storefront's porcelain/charcoal style.
import sys, os
OUT = sys.argv[1]
INK = "#222120"
JUICE = {"floral": "#ecd2c8", "woody": "#d8c29c", "citrus": "#e8e2ad", "amber": "#cf9552"}
CAP = {  # (light, mid, dark)
  "brass": ("#e9dcbc", "#cdb78a", "#a8915f"),
  "oak": ("#c9ab84", "#a98a63", "#80654a"),
  "porcelain": ("#ffffff", "#f1eee7", "#d9d4c8"),
  "onyx": ("#55524d", "#2f2d2a", "#1b1a19"),
  "alu": ("#f4f3ef", "#d7d5cf", "#aeaba3"),
}
W, H, FLOOR = 800, 1000, 760

def rr(x, y, w, h, r):
  r = min(r, w / 2, h / 2)
  return (f"M{x+r} {y} H{x+w-r} Q{x+w} {y} {x+w} {y+r} V{y+h-r} Q{x+w} {y+h} {x+w-r} {y+h} "
          f"H{x+r} Q{x} {y+h} {x} {y+h-r} V{y+r} Q{x} {y} {x+r} {y} Z")

class Scene:
  def __init__(self, floor=FLOOR):
    self.defs, self.body, self.n, self.floor = [], [], 0, floor
    self.k, self.cx, self.base = 1, 400, 800
  def uid(self, p): self.n += 1; return f"{p}{self.n}"
  def grad(self, stops, horiz=True):
    g = self.uid("g")
    xy = 'x1="0" y1="0" x2="1" y2="0"' if horiz else 'x1="0" y1="0" x2="0" y2="1"'
    s = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    self.defs.append(f'<linearGradient id="{g}" {xy}>{s}</linearGradient>')
    return g
  def shadow(self, cx, rx, y=None):
    y = y or self.floor + 46
    self.body.append(f'<ellipse cx="{cx}" cy="{y}" rx="{rx}" ry="{max(12, rx*0.12):.0f}" fill="{INK}" opacity=".2" filter="url(#blur)"/>')
  def cap(self, x, y, w, h, kind, r=4):
    l, m, d = CAP[kind]
    g = self.grad([(0, l), (.38, m), (1, d)])
    self.body.append(f'<path d="{rr(x,y,w,h,r)}" fill="url(#{g})"/>')
    self.body.append(f'<path d="{rr(x,y,w,h,r)}" fill="none" stroke="{INK}" stroke-opacity=".3" stroke-width="2"/>')
    self.body.append(f'<line x1="{x+w*0.2:.0f}" y1="{y+8}" x2="{x+w*0.2:.0f}" y2="{y+h-8}" stroke="#fff" stroke-opacity="{.55 if kind!="onyx" else .22}" stroke-width="4" stroke-linecap="round"/>')
  def glass(self, d, fill_top, juice, box, thick=0, label=None, hl=None):
    """d: outline path, fill_top: y of liquid surface, box: (x,y,w,h) for clipping juice."""
    c = self.uid("c")
    self.defs.append(f'<clipPath id="{c}"><path d="{d}"/></clipPath>')
    gl = self.grad([(0, "#ffffff"), (.45, "#f6f6f2"), (1, "#e1dfd8")])
    x, y, w, h = box
    self.body.append(f'<path d="{d}" fill="url(#{gl})" opacity=".8"/>')
    jg = self.grad([(0, juice), (1, shade(juice, .86))], horiz=False)
    t = thick
    self.body.append(f'<rect x="{x+t}" y="{fill_top}" width="{w-2*t}" height="{y+h-fill_top-max(t,4)}" fill="url(#{jg})" opacity=".85" clip-path="url(#{c})"/>')
    self.body.append(f'<ellipse cx="{x+w/2}" cy="{fill_top}" rx="{(w-2*t)/2-2}" ry="5" fill="#fff" opacity=".55" clip-path="url(#{c})"/>')
    if t:  # heavy glass base
      self.body.append(f'<rect x="{x}" y="{y+h-t*1.6:.0f}" width="{w}" height="{t*1.6:.0f}" fill="#fff" opacity=".45" clip-path="url(#{c})"/>')
    if label:
      lx, ly, lw, lh, name = label
      self.body.append(f'<rect x="{lx}" y="{ly}" width="{lw}" height="{lh}" fill="#f9f7f2" stroke="{INK}" stroke-opacity=".55" stroke-width="1.5"/>')
      fs = max(6, min(15, lw / 9))
      self.body.append(f'<text x="{lx+lw/2}" y="{ly+lh*0.42:.0f}" text-anchor="middle" font-family="Cormorant Garamond, Didot, Georgia, serif" font-size="{fs*1.25:.0f}" letter-spacing="{fs*0.32:.1f}" fill="{INK}">HALDEN</text>')
      self.body.append(f'<line x1="{lx+lw*0.3:.0f}" y1="{ly+lh*0.56:.0f}" x2="{lx+lw*0.7:.0f}" y2="{ly+lh*0.56:.0f}" stroke="{INK}" stroke-opacity=".5" stroke-width="1"/>')
      if name:
        self.body.append(f'<text x="{lx+lw/2}" y="{ly+lh*0.8:.0f}" text-anchor="middle" font-family="Inter, Helvetica Neue, Arial, sans-serif" font-size="{fs*0.62:.1f}" letter-spacing="{fs*0.18:.1f}" fill="{INK}" fill-opacity=".75">{name}</text>')
    self.body.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-opacity=".3" stroke-width="2"/>')
    hx = x + max(t, 10) + 8
    self.body.append(f'<line x1="{hx}" y1="{y+18}" x2="{hx}" y2="{y+h-max(t*1.6,18)-6:.0f}" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".85" clip-path="url(#{c})"/>')
    self.body.append(f'<line x1="{x+w-14}" y1="{y+30}" x2="{x+w-14}" y2="{y+h*0.45:.0f}" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55" clip-path="url(#{c})"/>')
  def neck(self, x, y, w, h):
    g = self.grad([(0, "#f3f1ec"), (.5, "#ffffff"), (1, "#d9d6ce")])
    self.body.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{g})" stroke="{INK}" stroke-opacity=".3" stroke-width="2"/>')
  def svg(self, w=W, h=H):
    f = self.floor
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">\n<defs>\n'
            '<filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>\n'
            + "\n".join(self.defs) + f'\n</defs>\n<rect width="{w}" height="{f}" fill="#efece4"/>\n'
            f'<rect y="{f}" width="{w}" height="{h-f}" fill="#e4e0d6"/>\n'
            f'<line x1="0" y1="{f}.5" x2="{w}" y2="{f}.5" stroke="{INK}" stroke-width="1" vector-effect="non-scaling-stroke"/>\n'
            + f'<g transform="translate({self.cx} {self.base}) scale({self.k}) translate({-self.cx} {-self.base})">\n'
            + "\n".join(self.body) + "\n</g>\n</svg>\n")

def shade(hexc, k):
  r, g, b = (int(hexc[i:i+2], 16) for i in (1, 3, 5))
  return "#%02x%02x%02x" % tuple(int(v * k) for v in (r, g, b))

B = 800  # bottles stand at y=800 (just below the floor line, like the existing art)

def flacon(s, cx, w, h, r, fam, cap, capw, caph, label=None, thick=0, neck=(36, 22), fill=0.78, capr=4):
  x, y = cx - w / 2, B - h
  nw, nh = neck
  s.neck(cx - nw / 2, y - nh, nw, nh + 2)
  s.cap(cx - capw / 2, y - nh - caph + 4, capw, caph, cap, capr)
  lab = None
  if label:
    lw, lh = label[0], label[1]
    lab = (cx - lw / 2, y + h * label[2], lw, lh, label[3])
  s.glass(rr(x, y, w, h, r), y + h * (1 - fill), JUICE[fam], (x, y, w, h), thick, lab)

def p1(s):  # Pale Iris, 100 ml
  s.shadow(400, 150); flacon(s, 400, 220, 360, 14, "floral", "brass", 110, 112, (120, 92, 0.42, "PALE IRIS"), thick=16)
def p2(s):  # Tuberose at Dusk, 30 ml
  s.shadow(400, 110); flacon(s, 400, 170, 196, 12, "floral", "brass", 92, 96, (104, 74, 0.34, "TUBEROSE"), thick=14, fill=.72)
def p3(s):  # Damask Rose & Pepper, 50 ml — rounded shoulders
  s.shadow(400, 130)
  x, y, w, h = 305, 500, 190, 300
  d = f"M{x} {B-14} V{y+70} Q{x} {y} {x+70} {y} H{x+w-70} Q{x+w} {y} {x+w} {y+70} V{B-14} Q{x+w} {B} {x+w-14} {B} H{x+14} Q{x} {B} {x} {B-14} Z"
  s.neck(382, y - 24, 36, 26); s.cap(352, y - 24 - 92 + 4, 96, 92, "brass", 46)
  s.glass(d, y + 72, JUICE["floral"], (x, y, w, h), 14, (x + 40, y + 118, 110, 80, "DAMASK ROSE"))
def p4(s):  # Pale Iris travel sprays, pair
  s.shadow(400, 140)
  for cx, top in ((345, 470), (455, 520)):
    w, h = 74, B - top
    x = cx - w / 2
    g = s.grad([(0, "#f4f3ef"), (.4, "#dcdad4"), (1, "#a9a69e")])
    s.body.append(f'<path d="{rr(x, top, w, h, 10)}" fill="url(#{g})" stroke="{INK}" stroke-opacity=".3" stroke-width="2"/>')
    s.body.append(f'<rect x="{cx-9}" y="{top+70}" width="18" height="{h-120}" rx="9" fill="{JUICE["floral"]}" stroke="{INK}" stroke-opacity=".25" stroke-width="1.5"/>')
    s.cap(cx - w / 2 + 6, top - 66, w - 12, 70, "brass", 8)
    s.body.append(f'<line x1="{x+12}" y1="{top+14}" x2="{x+12}" y2="{B-16}" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>')
def p5(s):  # Smoked Cedar extrait, 50 ml
  s.shadow(400, 160); flacon(s, 400, 236, 300, 6, "woody", "oak", 150, 130, (128, 84, 0.4, "SMOKED CEDAR"), thick=24, neck=(44, 20), capr=3)
def p6(s):  # Vetiver solid perfume compact
  s.shadow(400, 170, B + 40)
  l, m, d = CAP["brass"]
  g = s.grad([(0, l), (.4, m), (1, d)])
  s.body.append(f'<path d="M250 712 V770 Q250 800 400 800 Q550 800 550 770 V712 Z" fill="url(#{g})" stroke="{INK}" stroke-opacity=".3" stroke-width="2"/>')
  g2 = s.grad([(0, "#f3ead2"), (1, "#c8b283")], horiz=False)
  s.body.append(f'<ellipse cx="400" cy="712" rx="150" ry="34" fill="url(#{g2})" stroke="{INK}" stroke-opacity=".3" stroke-width="2"/>')
  s.body.append(f'<ellipse cx="400" cy="712" rx="96" ry="21" fill="none" stroke="{INK}" stroke-opacity=".35" stroke-width="1.5"/>')
  s.body.append(f'<text x="400" y="718" text-anchor="middle" font-family="Cormorant Garamond, Didot, Georgia, serif" font-size="20" letter-spacing="6" fill="{INK}" fill-opacity=".7">HALDEN</text>')
  # a sprig of vetiver root laid beside it
  for i, (dx, dy) in enumerate(((0, 0), (14, 8), (-10, 12))):
    s.body.append(f'<path d="M{556+dx} {796+dy} Q{610+dx} {768+dy} {668+dx} {774+dy}" fill="none" stroke="#9b8462" stroke-width="{3-i*0.6:.1f}" stroke-linecap="round" opacity=".8"/>')
def p7(s):  # Hinoki hair & body mist
  s.shadow(400, 100)
  flacon(s, 400, 120, 400, 10, "woody", "porcelain", 70, 54, (92, 120, 0.38, "HINOKI MIST"), thick=8, neck=(26, 24), fill=.86, capr=30)
def p8(s):  # Bergamot cologne, 100 ml
  s.shadow(400, 130); flacon(s, 400, 176, 330, 10, "citrus", "porcelain", 62, 84, (110, 96, 0.4, "BERGAMOT"), thick=12, neck=(30, 66), fill=.8)
def p9(s):  # Yuzu & shiso rollerball
  s.shadow(400, 70)
  flacon(s, 400, 84, 220, 10, "citrus", "porcelain", 78, 150, (70, 66, 0.3, "YUZU"), thick=7, neck=(30, 14), fill=.8, capr=8)
def p10(s):  # Labdanum Night, 50 ml — pebble
  s.shadow(400, 160)
  x, w, top = 280, 240, 540
  d = f"M{x+40} {B} Q{x} {B} {x} {B-60} Q{x} {top} 400 {top} Q{x+w} {top} {x+w} {B-60} Q{x+w} {B} {x+w-40} {B} Z"
  s.neck(380, top - 18, 40, 22); s.cap(356, top - 18 - 100 + 4, 88, 100, "onyx", 4)
  s.glass(d, top + 64, JUICE["amber"], (x, top, w, B - top), 16, (340, 636, 120, 76, "LABDANUM"))
def p11(s):  # Amber discovery vials, set of 3
  s.shadow(400, 150)
  tints = ["#cf9552", "#d9ae74", "#b97a3c"]
  for cx, t in zip((318, 400, 482), tints):
    top = 600
    JUICE["amber"] = t
    flacon(s, cx, 46, B - top, 22, "amber", "onyx", 50, 66, None, thick=4, neck=(32, 6), fill=.7, capr=6)
  JUICE["amber"] = "#cf9552"
  # tie a thin band around them
  s.body.append(f'<rect x="286" y="700" width="228" height="18" fill="#f9f7f2" stroke="{INK}" stroke-opacity=".45" stroke-width="1.5"/>')
def p12(s):  # Smoked Vanilla extrait, 30 ml
  s.shadow(400, 110); flacon(s, 400, 156, 196, 8, "amber", "onyx", 108, 190, (104, 74, 0.34, "VANILLA"), thick=18, neck=(40, 16), fill=.7, capr=3)

ITEMS = [("atl-0001-pale-iris", p1), ("atl-0002-tuberose-at-dusk", p2), ("atl-0003-damask-rose", p3),
         ("atl-0004-iris-travel-sprays", p4), ("atl-0005-smoked-cedar", p5), ("atl-0006-vetiver-solid", p6),
         ("atl-0007-hinoki-mist", p7), ("atl-0008-bergamot-cologne", p8), ("atl-0009-yuzu-rollerball", p9),
         ("atl-0010-labdanum-night", p10), ("atl-0011-amber-vials", p11), ("atl-0012-smoked-vanilla", p12)]
SCALE = {"atl-0009-yuzu-rollerball": 1.55, "atl-0011-amber-vials": 1.5, "atl-0002-tuberose-at-dusk": 1.35,
         "atl-0012-smoked-vanilla": 1.3, "atl-0006-vetiver-solid": 1.25, "atl-0004-iris-travel-sprays": 1.25}
for name, fn in ITEMS:
  s = Scene(); fn(s); s.k = SCALE.get(name, 1.18)
  open(os.path.join(OUT, name + ".svg"), "w").write(s.svg())

# Hero: Pale Iris 100 ml with a travel spray beside it, on a deeper plinth.
s = Scene(floor=780)
B = 820
s.shadow(330, 160, 866); s.shadow(560, 70, 866)
flacon(s, 330, 240, 400, 16, "floral", "brass", 120, 124, (130, 100, 0.42, "PALE IRIS"), thick=18)
x = 560 - 37
g = s.grad([(0, "#f4f3ef"), (.4, "#dcdad4"), (1, "#a9a69e")])
s.body.append(f'<path d="{rr(x, 560, 74, 260, 10)}" fill="url(#{g})" stroke="{INK}" stroke-opacity=".3" stroke-width="2"/>')
s.body.append(f'<rect x="551" y="630" width="18" height="140" rx="9" fill="{JUICE["floral"]}" stroke="{INK}" stroke-opacity=".25" stroke-width="1.5"/>')
s.cap(529, 494, 62, 70, "brass", 8)
open(os.path.join(OUT, "../hero-pale-iris.svg"), "w").write(s.svg())
print("ok")
