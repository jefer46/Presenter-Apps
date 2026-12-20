# Generator src/themes-modern.css (kelompok tema "Modern").
# Pakai: python3 scripts/gen-themes-modern.py src/themes-modern.css
#
# Gaya terinspirasi poster ibadah kekinian: bingkai garis tipis yang bergeser,
# judul bergaya kuas, cahaya panggung, lengkung bercahaya, kaca buram, dan
# gradien mesh. Semua gambar adalah CSS/SVG buatan sendiri.
import random, sys

out_path = sys.argv[1]


def svg(body, w, h, extra="preserveAspectRatio='none'"):
    s = f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' viewBox='0 0 {w} {h}' {extra}>{body}</svg>"
    s = s.replace("#", "%23").replace("<", "%3C").replace(">", "%3E").replace('"', "'")
    return f'url("data:image/svg+xml,{s}")'


def crowd(color, seed, w=1600, h=420):
    """Siluet jemaat dengan tangan terangkat di bagian bawah slide."""
    rr = random.Random(seed)
    parts = []
    x = -20
    while x < w + 20:
        x += rr.uniform(38, 70)
        y = h - rr.uniform(40, 130)
        r = rr.uniform(17, 25)
        parts.append(f"<circle cx='{x:.0f}' cy='{y:.0f}' r='{r:.0f}'/>")
        parts.append(f"<rect x='{x - r * 2.1:.0f}' y='{y + r * 0.8:.0f}' width='{r * 4.2:.0f}' height='{h:.0f}' rx='{r * 1.6:.0f}'/>")
        if rr.random() < 0.45:
            side = rr.choice([-1, 1])
            ang = side * rr.uniform(8, 32)
            length = rr.uniform(110, 190)
            sx = x + side * r * 1.3
            sy = y + r * 1.4
            parts.append(
                f"<g transform='rotate({ang:.0f} {sx:.0f} {sy:.0f})'>"
                f"<rect x='{sx - 8:.0f}' y='{sy - length:.0f}' width='16' height='{length:.0f}' rx='8'/>"
                f"<ellipse cx='{sx:.0f}' cy='{sy - length - 8:.0f}' rx='11' ry='15'/></g>"
            )
    return svg(f"<g fill='{color}'>{''.join(parts)}</g>", w, h)


CROWD = crowd("#170722", 11)
CROWD_BLUE = crowd("#05040c", 5)
HANDS_GLOW = svg(
    "<defs><radialGradient id='g' cx='50%' cy='0%' r='80%'><stop offset='0' stop-color='#ffb3d1' stop-opacity='.55'/>"
    "<stop offset='1' stop-color='#ffb3d1' stop-opacity='0'/></radialGradient></defs><rect width='100' height='100' fill='url(#g)'/>",
    100,
    100,
)
RINGS = svg(
    "".join(
        f"<circle cx='300' cy='300' r='{r}' fill='none' stroke='#9cc2ff' stroke-opacity='{op}' stroke-width='{sw}'/>"
        for r, op, sw in [(60, 0.5, 2), (110, 0.4, 1.5), (165, 0.32, 1.5), (225, 0.24, 1.2), (290, 0.16, 1)]
    )
    + "<circle cx='300' cy='300' r='8' fill='#ffffff'/>",
    600,
    600,
    "",
)
DOTS = svg("<circle cx='6' cy='6' r='2.2' fill='#ffffff'/>", 12, 12, "")
BLOBS_WARM = svg(
    "<path d='M60 10C150-20 260 40 250 130S150 270 70 240-30 100 60 10Z' fill='#d9774b'/>",
    280,
    260,
    "",
)
BLOBS_SAGE = svg(
    "<path d='M120 20C210 30 270 120 230 200S80 280 40 200 30 10 120 20Z' fill='#9bb59a'/>",
    280,
    260,
    "",
)
CROSS_LINE = svg(
    "<path d='M50 6V94M22 34H78' stroke='#ffffff' stroke-width='2.2' stroke-linecap='round' fill='none'/>", 100, 100, ""
)

CSS = f"""/*
 * Tema Modern (10 tema). JANGAN diedit langsung: dibuat oleh
 * scripts/gen-themes-modern.py. Gambar adalah CSS/SVG buatan sendiri.
 * Animasi hanya berjalan bila slide punya [data-motion] dan memakai jeda
 * var(--md) agar salinan slide yang sedang ditransisikan tetap selaras.
 * Durasi membagi 3600 detik. Daftar tema ada di src/lib/themes.ts.
 */

.slide[data-group="modern"] {{
  --md: 0s;
  --slide-bg: var(--t-bg);
  --slide-font: var(--t-font, "Poppins", "Segoe UI", sans-serif);
  --slide-title-font: var(--t-title-font, "Poppins", "Segoe UI", sans-serif);
  --slide-title-weight: var(--t-title-weight, 700);
}}
.slide[data-group="modern"]:is([data-layout="cover"], [data-layout="closing"]) {{
  --slide-bg: var(--t-bg-cover, var(--t-bg));
}}
.slide[data-group="modern"][data-layout="content"] .slide__decor {{
  opacity: var(--t-content, 0.6);
}}
.slide[data-motion][data-group="modern"] .slide__decor i,
.slide[data-motion][data-group="modern"] .slide__decor::before,
.slide[data-motion][data-group="modern"] .slide__decor::after {{
  will-change: transform, opacity;
}}

/* Label kecil di atas judul berbentuk pil (dipakai beberapa tema). */
.slide[data-group="modern"][data-pill] .slide__kicker,
.slide:is([data-theme="cahaya-lembut"], [data-theme="kaca-warna"], [data-theme="gradien-mesh"]) .slide__kicker {{
  padding: 0.55em 1.5em;
  border-radius: 99em;
  background: rgb(255 255 255 / 0.12);
  border: 0.08em solid rgb(255 255 255 / 0.16);
  color: #ffffff;
  letter-spacing: 0.16em;
  font-size: 2.8cqh;
  font-weight: 700;
}}

/* ===================================================================== */
/* 1. Malam Pujian: konser ungu, bingkai emas bergeser, judul kuas        */
/* ===================================================================== */

.slide[data-theme="malam-pujian"] {{
  --t-bg: radial-gradient(ellipse 70% 55% at 78% 18%, rgb(255 140 170 / 0.55), transparent 70%),
    radial-gradient(ellipse 60% 50% at 15% 30%, rgb(170 90 255 / 0.35), transparent 70%),
    linear-gradient(165deg, #2a0d3e 0%, #4a1755 45%, #7a2a5f 80%, #3a1240 100%);
  --slide-text: #ffffff;
  --slide-heading: #f6e3b4;
  --slide-people: #ffe7a8;
  --slide-caption: #f0d9e8;
  --slide-accent: #f6e3b4;
  --slide-title-color: #f8ebc8;
  --t-title-font: "Kaushan Script", "Segoe Script", cursive;
  --t-title-weight: 400;
  --gold: #f3dea4;
}}
.slide[data-theme="malam-pujian"] .slide__title {{
  font-size: 1.25em;
  line-height: 1.15;
  transform: rotate(-4deg);
  text-shadow: 0 0.05em 0.2em rgb(40 0 40 / 0.6);
}}
.slide[data-theme="malam-pujian"] .slide__subtitle {{
  font-family: "DM Serif Display", Georgia, serif;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}}
.slide[data-theme="malam-pujian"] .slide__decor::before {{
  top: 17cqh;
  bottom: 13cqh;
  left: 7cqw;
  right: 7cqw;
  border: 0.4cqh solid var(--gold);
  z-index: 2;
}}
.slide[data-theme="malam-pujian"] .slide__decor i:nth-child(1) {{
  left: 9.5cqw;
  top: 26cqh;
  bottom: 0;
  width: 0.4cqh;
  background: var(--gold);
  z-index: 2;
}}
.slide[data-theme="malam-pujian"] .slide__decor i:nth-child(2) {{
  right: 9.5cqw;
  top: 0;
  bottom: 21cqh;
  width: 0.4cqh;
  background: var(--gold);
  z-index: 2;
}}
.slide[data-theme="malam-pujian"] .slide__decor i:nth-child(3) {{
  inset: -10% -10% auto auto;
  width: 70%;
  height: 90%;
  background: conic-gradient(from 200deg at 85% 0%, transparent 0deg, rgb(255 200 220 / 0.22) 12deg, transparent 22deg,
      rgb(255 200 220 / 0.16) 34deg, transparent 46deg);
}}
.slide[data-theme="malam-pujian"] .slide__decor::after {{
  left: 0;
  right: 0;
  bottom: 0;
  height: 46cqh;
  background: {CROWD} center bottom / 100% 100% no-repeat;
  opacity: 0.9;
}}
.slide[data-theme="malam-pujian"][data-layout="content"] .slide__decor::before {{
  top: 5cqh;
  bottom: 5cqh;
  left: 4cqw;
  right: 4cqw;
  opacity: 0.55;
}}
.slide[data-theme="malam-pujian"][data-layout="content"] .slide__decor i:nth-child(1) {{
  left: 6cqw;
  top: 10cqh;
  opacity: 0.55;
}}
.slide[data-theme="malam-pujian"][data-layout="content"] .slide__decor i:nth-child(2) {{
  right: 6cqw;
  bottom: 10cqh;
  opacity: 0.55;
}}
.slide[data-theme="malam-pujian"][data-layout="content"] .slide__decor::after {{
  height: 30cqh;
  opacity: 0.6;
}}
.slide[data-theme="malam-pujian"][data-layout="content"] .slide__decor {{
  opacity: 1;
}}

/* ===================================================================== */
/* 2. Cahaya Lembut: navy gelap, lengkung ungu bercahaya, label pil       */
/* ===================================================================== */

.slide[data-theme="cahaya-lembut"] {{
  --t-bg: linear-gradient(180deg, #121637 0%, #1a1d48 55%, #26226b 100%);
  --slide-text: #ffffff;
  --slide-heading: #c4bcff;
  --slide-people: #ffe08a;
  --slide-caption: #cfd3f5;
  --slide-accent: #b3a8ff;
}}
.slide[data-theme="cahaya-lembut"] .slide__decor i:nth-child(1) {{
  left: -22cqw;
  bottom: -70cqh;
  width: 70cqw;
  height: 120cqh;
  border-radius: 50%;
  background: radial-gradient(closest-side, #6f5cff 0%, #5242d8 55%, rgb(82 66 216 / 0) 100%);
  filter: blur(1.5cqh);
}}
.slide[data-theme="cahaya-lembut"] .slide__decor i:nth-child(2) {{
  right: -22cqw;
  bottom: -64cqh;
  width: 66cqw;
  height: 112cqh;
  border-radius: 50%;
  background: radial-gradient(closest-side, #7b61ff 0%, #4b3bc9 55%, rgb(75 59 201 / 0) 100%);
  filter: blur(1.5cqh);
}}
.slide[data-theme="cahaya-lembut"] .slide__decor::after {{
  left: 10%;
  right: 10%;
  bottom: -30cqh;
  height: 55cqh;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(150 140 255 / 0.55), transparent);
  filter: blur(3cqh);
}}
.slide[data-theme="cahaya-lembut"] .slide__decor::before {{
  inset: 0;
  background: radial-gradient(ellipse 60% 40% at 50% 0%, rgb(255 255 255 / 0.06), transparent 70%);
}}
.slide[data-theme="cahaya-lembut"][data-layout="content"] .slide__decor {{
  opacity: 0.75;
}}

/* ===================================================================== */
/* 3. Bingkai Emas: arang gelap dengan bingkai emas ganda yang bergeser   */
/* ===================================================================== */

.slide[data-theme="bingkai-emas"] {{
  --t-bg: radial-gradient(ellipse 80% 70% at 50% 40%, #24211c 0%, #121110 70%, #0a0a0a 100%);
  --slide-text: #fbf6ea;
  --slide-heading: #e4c47a;
  --slide-people: #f3d488;
  --slide-caption: #d8ccb2;
  --slide-accent: #d9b768;
  --slide-title-color: #f3e2b4;
  --t-title-font: "DM Serif Display", Georgia, serif;
  --t-title-weight: 400;
  --gold: rgb(217 183 104 / 0.9);
}}
.slide[data-theme="bingkai-emas"] .slide__decor::before {{
  inset: 7cqh 6cqw;
  border: 0.3cqh solid var(--gold);
}}
.slide[data-theme="bingkai-emas"] .slide__decor::after {{
  inset: 10cqh 4cqw 4cqh 8cqw;
  border: 0.3cqh solid rgb(217 183 104 / 0.45);
}}
.slide[data-theme="bingkai-emas"] .slide__decor i:nth-child(1) {{
  left: 50%;
  top: 2.5cqh;
  width: 7cqh;
  height: 7cqh;
  transform: translateX(-50%);
  background: {CROSS_LINE} center / contain no-repeat;
  opacity: 0.85;
  filter: sepia(1) saturate(3) hue-rotate(5deg) brightness(0.95);
}}
.slide[data-theme="bingkai-emas"] .slide__decor i:nth-child(2) {{
  inset: 0;
  background: radial-gradient(ellipse 40% 30% at 50% 45%, rgb(217 183 104 / 0.1), transparent 70%);
}}
.slide[data-theme="bingkai-emas"] .slide__kicker {{
  letter-spacing: 0.4em;
}}
.slide[data-theme="bingkai-emas"][data-layout="content"] .slide__decor::before {{
  inset: 4cqh 3cqw;
}}
.slide[data-theme="bingkai-emas"][data-layout="content"] .slide__decor::after {{
  inset: 6cqh 2cqw 2.5cqh 5cqw;
}}
.slide[data-theme="bingkai-emas"][data-layout="content"] .slide__decor i:nth-child(1) {{
  display: none;
}}
.slide[data-theme="bingkai-emas"][data-layout="content"] .slide__decor {{
  opacity: 0.8;
}}

/* ===================================================================== */
/* 4. Kaca Warna: gumpalan warna melayang di balik kartu kaca buram       */
/* ===================================================================== */

.slide[data-theme="kaca-warna"] {{
  --t-bg: linear-gradient(150deg, #0a0f24 0%, #121a3a 100%);
  --slide-text: #ffffff;
  --slide-heading: #9fd0ff;
  --slide-people: #ffe08a;
  --slide-caption: #d4dcf5;
  --slide-accent: #9fd0ff;
  --t-title-font: "Outfit", "Poppins", sans-serif;
}}
.slide[data-theme="kaca-warna"] .slide__decor i:nth-child(1),
.slide[data-theme="kaca-warna"] .slide__decor i:nth-child(2),
.slide[data-theme="kaca-warna"] .slide__decor::after {{
  border-radius: 50%;
  filter: blur(4cqh);
}}
.slide[data-theme="kaca-warna"] .slide__decor i:nth-child(1) {{
  left: 4cqw;
  top: 6cqh;
  width: 46cqh;
  height: 46cqh;
  background: radial-gradient(closest-side, #3b82f6, rgb(59 130 246 / 0));
}}
.slide[data-theme="kaca-warna"] .slide__decor i:nth-child(2) {{
  right: 6cqw;
  bottom: 4cqh;
  width: 54cqh;
  height: 54cqh;
  background: radial-gradient(closest-side, #ec4899, rgb(236 72 153 / 0));
}}
.slide[data-theme="kaca-warna"] .slide__decor::after {{
  left: 42%;
  top: -8cqh;
  width: 40cqh;
  height: 40cqh;
  background: radial-gradient(closest-side, #8b5cf6, rgb(139 92 246 / 0));
}}
.slide[data-theme="kaca-warna"] .slide__decor i:nth-child(3) {{
  inset: 12cqh 12cqw;
  border-radius: 3cqh;
  background: linear-gradient(135deg, rgb(255 255 255 / 0.14), rgb(255 255 255 / 0.05));
  border: 0.25cqh solid rgb(255 255 255 / 0.2);
  box-shadow: 0 2cqh 6cqh rgb(0 0 0 / 0.25);
  backdrop-filter: blur(3cqh);
}}
.slide[data-theme="kaca-warna"][data-layout="content"] .slide__decor i:nth-child(3) {{
  inset: 5cqh 4cqw;
}}
.slide[data-theme="kaca-warna"][data-layout="content"] .slide__decor {{
  opacity: 0.9;
}}
.slide[data-motion][data-theme="kaca-warna"] .slide__decor i:nth-child(1) {{
  animation: mdn-drift-a 40s ease-in-out var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="kaca-warna"] .slide__decor i:nth-child(2) {{
  animation: mdn-drift-b 30s ease-in-out var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="kaca-warna"] .slide__decor::after {{
  animation: mdn-drift-c 24s ease-in-out var(--md) infinite alternate;
}}
@keyframes mdn-drift-a {{
  to {{ transform: translate3d(18cqw, 14cqh, 0) scale(1.15); }}
}}
@keyframes mdn-drift-b {{
  to {{ transform: translate3d(-20cqw, -10cqh, 0) scale(0.9); }}
}}
@keyframes mdn-drift-c {{
  to {{ transform: translate3d(-14cqw, 30cqh, 0) scale(1.2); }}
}}

/* ===================================================================== */
/* 5. Gradien Mesh: perpaduan warna lembut kekinian                       */
/* ===================================================================== */

.slide[data-theme="gradien-mesh"] {{
  --t-bg: radial-gradient(circle at 12% 18%, #ff6a88 0%, transparent 42%),
    radial-gradient(circle at 88% 22%, #7b61ff 0%, transparent 45%),
    radial-gradient(circle at 70% 95%, #00b4ff 0%, transparent 45%),
    radial-gradient(circle at 18% 90%, #a12cff 0%, transparent 40%),
    linear-gradient(135deg, #2a0f52 0%, #1b0d3d 100%);
  --slide-text: #ffffff;
  --slide-heading: #ffe3f0;
  --slide-people: #fff09a;
  --slide-caption: #f2e8ff;
  --slide-accent: #ffffff;
  --t-title-font: "Outfit", "Poppins", sans-serif;
  --slide-shadow: 0 0.04em 0.18em rgb(20 0 50 / 0.55);
}}
.slide[data-theme="gradien-mesh"] .slide__decor::before {{
  inset: 0;
  background: {DOTS} 0 0 / 1.6cqh 1.6cqh;
  opacity: 0.07;
}}
.slide[data-theme="gradien-mesh"] .slide__decor::after {{
  inset: 0;
  background: linear-gradient(180deg, rgb(10 0 30 / 0) 40%, rgb(10 0 30 / 0.35) 100%);
}}
.slide[data-theme="gradien-mesh"][data-layout="content"] {{
  --slide-bg: linear-gradient(rgb(15 5 40 / 0.35), rgb(15 5 40 / 0.35)), var(--t-bg);
}}

/* ===================================================================== */
/* 6. Lampu Panggung: sorot lampu bergerak di atas panggung gelap         */
/* ===================================================================== */

.slide[data-theme="panggung"] {{
  --t-bg: radial-gradient(ellipse 90% 60% at 50% 110%, rgb(120 60 255 / 0.45), transparent 70%),
    linear-gradient(180deg, #05040c 0%, #0d0a22 60%, #160f36 100%);
  --slide-text: #ffffff;
  --slide-heading: #b9a6ff;
  --slide-people: #ffe08a;
  --slide-caption: #cfc8f0;
  --slide-accent: #8fd6ff;
  --t-title-font: "Bebas Neue", "Oswald", sans-serif;
  --t-title-weight: 400;
  --slide-title-spacing: 0.04em;
}}
.slide[data-theme="panggung"] .slide__decor i:nth-child(1),
.slide[data-theme="panggung"] .slide__decor i:nth-child(2),
.slide[data-theme="panggung"] .slide__decor i:nth-child(3) {{
  top: -10cqh;
  width: 36cqw;
  height: 130cqh;
  transform-origin: 50% 0;
  filter: blur(1cqh);
}}
.slide[data-theme="panggung"] .slide__decor i:nth-child(1) {{
  left: 2cqw;
  background: linear-gradient(180deg, rgb(160 120 255 / 0.55), transparent 85%);
  clip-path: polygon(46% 0, 54% 0, 100% 100%, 0 100%);
  transform: rotate(18deg);
}}
.slide[data-theme="panggung"] .slide__decor i:nth-child(2) {{
  left: 32cqw;
  background: linear-gradient(180deg, rgb(110 200 255 / 0.45), transparent 85%);
  clip-path: polygon(46% 0, 54% 0, 100% 100%, 0 100%);
}}
.slide[data-theme="panggung"] .slide__decor i:nth-child(3) {{
  right: 2cqw;
  background: linear-gradient(180deg, rgb(255 120 200 / 0.45), transparent 85%);
  clip-path: polygon(46% 0, 54% 0, 100% 100%, 0 100%);
  transform: rotate(-18deg);
}}
.slide[data-theme="panggung"] .slide__decor::after {{
  left: 0;
  right: 0;
  bottom: 0;
  height: 32cqh;
  background: {CROWD_BLUE} center bottom / 100% 100% no-repeat;
}}
.slide[data-theme="panggung"] .slide__decor::before {{
  left: 0;
  right: 0;
  bottom: 0;
  height: 40cqh;
  background: linear-gradient(0deg, rgb(140 110 255 / 0.25), transparent);
}}
.slide[data-theme="panggung"][data-layout="content"] .slide__decor::after {{
  height: 20cqh;
}}
.slide[data-theme="panggung"] .slide__title {{
  font-size: 1.35em;
}}
.slide[data-motion][data-theme="panggung"] .slide__decor i:nth-child(1) {{
  animation: mdn-sweep-l 12s ease-in-out var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="panggung"] .slide__decor i:nth-child(2) {{
  animation: mdn-sweep-c 15s ease-in-out var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="panggung"] .slide__decor i:nth-child(3) {{
  animation: mdn-sweep-r 10s ease-in-out var(--md) infinite alternate;
}}
@keyframes mdn-sweep-l {{
  from {{ transform: rotate(28deg); }}
  to {{ transform: rotate(4deg); }}
}}
@keyframes mdn-sweep-c {{
  from {{ transform: rotate(-14deg); }}
  to {{ transform: rotate(14deg); }}
}}
@keyframes mdn-sweep-r {{
  from {{ transform: rotate(-30deg); }}
  to {{ transform: rotate(-6deg); }}
}}

/* ===================================================================== */
/* 7. Editorial: putih gading, garis tipis, aksen merah bata (terang)     */
/* ===================================================================== */

.slide[data-theme="editorial"] {{
  --t-bg: linear-gradient(180deg, #f7f5f0 0%, #efebe2 100%);
  --slide-text: #16171b;
  --slide-heading: #c2412d;
  --slide-people: #a3321f;
  --slide-caption: #55565c;
  --slide-accent: #c2412d;
  --t-title-font: "Playfair Display", Georgia, serif;
  --role-leader-bg: #1f3a8a;
}}
.slide[data-theme="editorial"] .slide__decor::before {{
  left: 6cqw;
  right: 6cqw;
  top: 8cqh;
  height: 0;
  border-top: 0.3cqh solid #16171b;
}}
.slide[data-theme="editorial"] .slide__decor::after {{
  left: 6cqw;
  right: 6cqw;
  bottom: 8cqh;
  height: 0;
  border-top: 0.3cqh solid #16171b;
}}
.slide[data-theme="editorial"] .slide__decor i:nth-child(1) {{
  left: 6cqw;
  top: 10cqh;
  width: 14cqh;
  height: 1.2cqh;
  background: #c2412d;
}}
.slide[data-theme="editorial"] .slide__decor i:nth-child(2) {{
  right: 6cqw;
  bottom: 10cqh;
  width: 14cqh;
  height: 14cqh;
  border-radius: 50%;
  border: 0.3cqh solid rgb(22 23 27 / 0.25);
}}
.slide[data-theme="editorial"] .slide__decor i:nth-child(3) {{
  right: calc(6cqw + 4cqh);
  bottom: calc(10cqh + 4cqh);
  width: 6cqh;
  height: 6cqh;
  border-radius: 50%;
  background: #c2412d;
}}
.slide[data-theme="editorial"] .slide__kicker {{
  color: #c2412d;
}}
.slide[data-theme="editorial"][data-layout="content"] .slide__decor i:nth-child(2),
.slide[data-theme="editorial"][data-layout="content"] .slide__decor i:nth-child(3) {{
  display: none;
}}
.slide[data-theme="editorial"][data-layout="content"] .slide__decor {{
  opacity: 0.8;
}}

/* ===================================================================== */
/* 8. Lingkar Biru: biru elektrik dengan lingkaran konsentris             */
/* ===================================================================== */

.slide[data-theme="lingkar"] {{
  --t-bg: radial-gradient(ellipse 70% 80% at 80% 50%, #2b62ff 0%, transparent 70%),
    linear-gradient(135deg, #081650 0%, #0f2d9e 55%, #1c48d6 100%);
  --slide-text: #ffffff;
  --slide-heading: #9cc2ff;
  --slide-people: #ffe08a;
  --slide-caption: #d4e2ff;
  --slide-accent: #9cc2ff;
  --t-title-font: "Space Grotesk", "Poppins", sans-serif;
}}
.slide[data-theme="lingkar"] .slide__decor::before {{
  right: -28cqh;
  top: 50%;
  width: 120cqh;
  height: 120cqh;
  transform: translateY(-50%);
  background: {RINGS} center / contain no-repeat;
  opacity: 0.9;
}}
.slide[data-theme="lingkar"] .slide__decor::after {{
  left: 4cqw;
  bottom: 6cqh;
  width: 18cqh;
  height: 12cqh;
  background: {DOTS} 0 0 / 2cqh 2cqh;
  opacity: 0.45;
}}
.slide[data-theme="lingkar"] .slide__decor i:nth-child(1) {{
  left: -12cqh;
  top: -12cqh;
  width: 36cqh;
  height: 36cqh;
  border-radius: 50%;
  border: 0.35cqh solid rgb(156 194 255 / 0.35);
}}
.slide[data-theme="lingkar"][data-layout="content"] .slide__decor {{
  opacity: 0.45;
}}

/* ===================================================================== */
/* 9. Senja Krem: krem hangat dengan bentuk organik (terang)              */
/* ===================================================================== */

.slide[data-theme="senja-krem"] {{
  --t-bg: linear-gradient(160deg, #f7efe4 0%, #f1e4d3 100%);
  --slide-text: #2b2420;
  --slide-heading: #b4532c;
  --slide-people: #9a3f1d;
  --slide-caption: #6b5d52;
  --slide-accent: #c45e35;
  --t-title-font: "DM Serif Display", Georgia, serif;
  --t-title-weight: 400;
}}
.slide[data-theme="senja-krem"] .slide__decor::before {{
  left: -10cqh;
  top: -12cqh;
  width: 62cqh;
  height: 56cqh;
  background: {BLOBS_WARM} center / contain no-repeat;
  opacity: 0.85;
}}
.slide[data-theme="senja-krem"] .slide__decor::after {{
  right: -12cqh;
  bottom: -14cqh;
  width: 66cqh;
  height: 60cqh;
  background: {BLOBS_SAGE} center / contain no-repeat;
  opacity: 0.85;
}}
.slide[data-theme="senja-krem"] .slide__decor i:nth-child(1) {{
  right: 12cqw;
  top: 12cqh;
  width: 5cqh;
  height: 5cqh;
  border-radius: 50%;
  background: #e2a25a;
}}
.slide[data-theme="senja-krem"] .slide__decor i:nth-child(2) {{
  left: 14cqw;
  bottom: 14cqh;
  width: 16cqh;
  height: 0;
  border-top: 0.35cqh solid #2b2420;
  opacity: 0.5;
}}
.slide[data-theme="senja-krem"][data-layout="content"] .slide__decor::before {{
  left: -22cqh;
  top: -24cqh;
}}
.slide[data-theme="senja-krem"][data-layout="content"] .slide__decor::after {{
  right: -26cqh;
  bottom: -28cqh;
}}
.slide[data-theme="senja-krem"][data-layout="content"] .slide__decor i {{
  display: none;
}}
.slide[data-theme="senja-krem"][data-layout="content"] .slide__decor {{
  opacity: 0.7;
}}

/* ===================================================================== */
/* 10. Duotone: magenta-jingga tegas dengan lingkaran besar               */
/* ===================================================================== */

.slide[data-theme="duotone"] {{
  --t-bg: linear-gradient(125deg, #b0124f 0%, #e0325f 45%, #ff8a3d 100%);
  --slide-text: #ffffff;
  --slide-heading: #fff0c2;
  --slide-people: #fff3a8;
  --slide-caption: #ffe6dc;
  --slide-accent: #ffffff;
  --t-title-font: "Montserrat", "Poppins", sans-serif;
  --t-title-weight: 800;
  --slide-title-spacing: -0.02em;
  --slide-shadow: 0 0.04em 0.16em rgb(80 0 30 / 0.5);
}}
.slide[data-theme="duotone"] .slide__title {{
  text-transform: uppercase;
}}
.slide[data-theme="duotone"] .slide__decor::before {{
  right: -18cqh;
  top: -22cqh;
  width: 90cqh;
  height: 90cqh;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.1);
}}
.slide[data-theme="duotone"] .slide__decor::after {{
  left: -14cqh;
  bottom: -30cqh;
  width: 70cqh;
  height: 70cqh;
  border-radius: 50%;
  border: 0.5cqh solid rgb(255 255 255 / 0.28);
}}
.slide[data-theme="duotone"] .slide__decor i:nth-child(1) {{
  left: 0;
  top: 0;
  width: 46cqw;
  height: 100%;
  background: {DOTS} 0 0 / 1.8cqh 1.8cqh;
  opacity: 0.14;
  -webkit-mask-image: linear-gradient(90deg, #000, transparent);
  mask-image: linear-gradient(90deg, #000, transparent);
}}
.slide[data-theme="duotone"] .slide__decor i:nth-child(2) {{
  inset: 0;
  background: linear-gradient(0deg, rgb(60 0 30 / 0.3), transparent 50%);
}}
.slide[data-theme="duotone"][data-layout="content"] {{
  --slide-bg: linear-gradient(rgb(60 0 30 / 0.22), rgb(60 0 30 / 0.22)), var(--t-bg);
}}
"""

with open(out_path, "w") as f:
    f.write(CSS)
print("ok", len(CSS))
