# Generator src/themes-extra.css (pola, latar bergerak, Natal, Tahun Baru).
# Pakai: python3 scripts/gen-themes-extra.py src/themes-extra.css
import random, sys, urllib.parse

out_path = sys.argv[1]
R = random.Random(7)

def svg(body, w, h, extra=""):
    s = f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' viewBox='0 0 {w} {h}' {extra}>{body}</svg>"
    s = s.replace("#", "%23").replace("<", "%3C").replace(">", "%3E").replace('"', "'")
    return f'url("data:image/svg+xml,{s}")'

def dots(n, color, rmin, rmax, soft=0.4, margin=4, alpha=(1, 1)):
    """Titik-titik acak (radial-gradient) dalam satu ubin; jari-jari dalam cqh."""
    out = []
    for _ in range(n):
        x = R.uniform(margin, 100 - margin); y = R.uniform(margin, 100 - margin)
        r = R.uniform(rmin, rmax); a = R.uniform(*alpha)
        c = color.replace("A", f"{a:.2f}")
        out.append(f"radial-gradient(circle at {x:.1f}% {y:.1f}%, {c} 0 {r:.2f}cqh, transparent {r + soft:.2f}cqh)")
    return ",\n    ".join(out)

def trees(count, w, h, color, seed, base=None, minh=0.45, maxh=1.0):
    rr = random.Random(seed); paths = []
    xs = sorted(rr.uniform(0, w) for _ in range(count))
    for x in xs:
        th = rr.uniform(minh, maxh) * h; tw = th * 0.55; y0 = h
        p = f"M{x:.0f} {y0 - th:.0f}"
        tiers = 3
        pts_r = []; pts_l = []
        for k in range(tiers):
            ty = y0 - th + th * (k + 1) / tiers * 0.92
            half = tw / 2 * (0.55 + 0.45 * (k + 1) / tiers)
            inner = half * 0.55
            pts_r += [(x + half, ty), (x + inner, ty)] if k < tiers - 1 else [(x + half, ty)]
            pts_l = ([(x - inner, ty), (x - half, ty)] if k < tiers - 1 else [(x - half, ty)]) + pts_l
        trunk = tw * 0.08
        pts = pts_r + [(x + trunk, pts_r[-1][1]), (x + trunk, y0), (x - trunk, y0), (x - trunk, pts_r[-1][1])] + pts_l
        p += "".join(f"L{a:.0f} {b:.0f}" for a, b in pts) + "Z"
        paths.append(p)
    return f"<path d='{''.join(paths)}' fill='{color}'/>"

def confetti(n, w, h, colors, seed):
    rr = random.Random(seed); parts = []
    for _ in range(n):
        x = rr.uniform(6, w - 6); y = rr.uniform(6, h - 6); c = rr.choice(colors); a = rr.uniform(0, 180)
        kind = rr.random()
        if kind < 0.55:
            parts.append(f"<rect x='{x:.0f}' y='{y:.0f}' width='{rr.uniform(5,9):.0f}' height='{rr.uniform(2.5,4):.1f}' rx='1' fill='{c}' transform='rotate({a:.0f} {x:.0f} {y:.0f})'/>")
        elif kind < 0.8:
            parts.append(f"<circle cx='{x:.0f}' cy='{y:.0f}' r='{rr.uniform(1.8,3):.1f}' fill='{c}'/>")
        else:
            parts.append(f"<path d='M{x:.0f} {y:.0f}q3 -4 6 0t6 0' stroke='{c}' stroke-width='2' fill='none' stroke-linecap='round' transform='rotate({a:.0f} {x:.0f} {y:.0f})'/>")
    return "".join(parts)

HEX = svg("<path d='M13.856 8L27.713 16V32L13.856 40L0 32V16ZM13.856 0V8M13.856 40V48' fill='none' stroke='#5ee0c8' stroke-width='1.1'/>", 27.713, 48)
CROSS = svg("<path d='M18 8h4v6h6v4h-6v14h-4V18h-6v-4h6z' fill='#f0c987'/>", 40, 40)
STAR5 = svg("<path d='M30 18l3.5 7.2 7.9 1.1-5.7 5.6 1.3 7.9L30 36.1l-7 3.7 1.3-7.9-5.7-5.6 7.9-1.1z' fill='#f1c75b'/>", 60, 60)
BETHLEHEM = svg("<path d='M50 0L54 46 100 50 54 54 50 100 46 54 0 50 46 46Z' fill='#fff6d5'/><path d='M50 28L52.5 47.5 72 50 52.5 52.5 50 72 47.5 52.5 28 50 47.5 47.5Z' fill='#fff6d5' transform='rotate(45 50 50)'/><circle cx='50' cy='50' r='5' fill='#fff'/>", 100, 100)
FLAKE = svg("<g stroke='#c9dceb' stroke-width='1.6' stroke-linecap='round' fill='none'><path d='M20 6v28M8 13l24 14M8 27l24-14M16 8l4 4 4-4M16 32l4-4 4 4'/></g>", 40, 40)
DIAMOND = svg("<path d='M10 0L20 10 10 20 0 10Z' fill='none' stroke='#e7b04b' stroke-width='1.4'/><circle cx='10' cy='10' r='2' fill='#e7b04b'/>", 20, 20)

town_body = (
    "<path d='M0 300V215Q180 168 400 200T820 182T1240 205T1600 178V300Z' fill='#04071a'/>"
    "<path d='M520 300V214h46v-34l24-22 24 22v34h26v-58h16l14-16 14 16h16v58h40v-26a26 26 0 0 1 52 0v26h34v-40h50l22-20 22 20v40h30v86Z' fill='#030514'/>"
    "<g fill='#ffd88a' fill-opacity='.85'><rect x='582' y='196' width='8' height='12'/><rect x='648' y='176' width='7' height='11'/><rect x='668' y='176' width='7' height='11'/><rect x='738' y='206' width='9' height='13'/><rect x='828' y='196' width='8' height='11'/><rect x='852' y='196' width='8' height='11'/></g>"
)
TOWN = svg(f"<g transform='translate(-300 0)'>{town_body}</g>", 1000, 300, "preserveAspectRatio='xMidYMax slice'")
TREES_DARK = svg(trees(26, 1600, 260, "#04101f", 3, minh=0.35, maxh=1.0), 1600, 260, "preserveAspectRatio='none'")
TREES_GREEN = svg(trees(9, 600, 300, "#1f6b46", 5, minh=0.5, maxh=1.0), 600, 300, "preserveAspectRatio='xMidYMax meet'")
TREES_GREEN2 = svg(trees(7, 600, 300, "#2f8a5d", 9, minh=0.4, maxh=0.8), 600, 300, "preserveAspectRatio='xMidYMax meet'")
CONFETTI_LIGHT = svg(confetti(26, 220, 220, ["#ff6b6b", "#3d5afe", "#ffc93c", "#22c1a4", "#b15cff"], 11), 220, 220)
CONFETTI_DARK = svg(confetti(22, 240, 240, ["#ff8fb1", "#ffd36b", "#6be4ff", "#a7ff83", "#c99bff", "#ffffff"], 13), 240, 240)
CONFETTI_DARK2 = svg(confetti(12, 300, 300, ["#ff8fb1", "#ffd36b", "#6be4ff", "#ffffff"], 17), 300, 300)
WAVE = svg("<path d='M0 60C120 30 240 30 360 60S600 90 720 60V120H0Z' fill='#7fe0f0' fill-opacity='.28'/>", 720, 120, "preserveAspectRatio='none'")
WAVE2 = svg("<path d='M0 70C90 50 270 50 360 70S630 90 720 70V120H0Z' fill='#03182b' fill-opacity='.6'/>", 720, 120, "preserveAspectRatio='none'")
GARLAND = svg("<path d='M0 4Q50 34 100 4' stroke='#a8c9a0' stroke-opacity='.55' stroke-width='2' fill='none'/>", 100, 40, "preserveAspectRatio='none'")

def bulbs(colors, offset):
    # Lampu di sepanjang tali (ubin 20cqw): posisi mengikuti lengkung tali
    # Q(50,34) pada kotak 100x40, digantung sedikit di bawahnya.
    out = []
    for k, c in enumerate(colors):
        x = (k * 2 + 0.5 + offset * 2) / (len(colors) * 2) * 100
        t = x / 100
        y = (4 + 60 * t * (1 - t)) / 40 * 100 + 8
        out.append(f"radial-gradient(circle at {x:.1f}% {y:.1f}%, #fff 0 0.35cqh, {c} 0.7cqh 1.5cqh, transparent 1.7cqh)")
    return ", ".join(out)

css = []
A = css.append
A("""/*
 * Tema tambahan: Pola & Grafik, Latar Bergerak (looping), Natal, dan Tahun Baru.
 * JANGAN diedit langsung: dibuat oleh scripts/gen-themes-extra.py; semua gambar adalah CSS/SVG buatan sendiri (tanpa lisensi
 * pihak ketiga). Animasi hanya berjalan bila slide punya [data-motion]
 * (jendela proyektor dan pratinjau besar), bukan di thumbnail. Semua animasi
 * memakai jeda var(--md) dari jam dinding sehingga salinan slide yang sedang
 * ditransisikan tetap selaras (tidak melompat). Durasi membagi 3600 detik.
 * Daftar tema ada di src/lib/themes.ts.
 */

.slide:is([data-group="pola"], [data-group="loop"], [data-group="natal"], [data-group="tahunbaru"]) {
  --md: 0s;
  --slide-bg: var(--t-bg);
  --slide-font: "Poppins", "Segoe UI", sans-serif;
  --slide-title-font: var(--t-title-font, "Poppins", "Segoe UI", sans-serif);
  --slide-title-weight: var(--t-title-weight, 700);
}
.slide:is([data-group="pola"], [data-group="loop"], [data-group="natal"], [data-group="tahunbaru"]):is([data-layout="cover"], [data-layout="closing"]) {
  --slide-bg: var(--t-bg-cover, var(--t-bg));
}
/* Di slide isi, hiasan diredam agar teks tetap jelas. */
.slide:is([data-group="pola"], [data-group="loop"], [data-group="natal"], [data-group="tahunbaru"])[data-layout="content"] .slide__decor {
  opacity: var(--t-content, 0.55);
}
.slide:is([data-group="pola"], [data-group="loop"], [data-group="natal"], [data-group="tahunbaru"]):is([data-layout="cover"], [data-layout="closing"]) .slide__title::after {
  content: "";
  display: block;
  width: 12cqh;
  height: 0.7cqh;
  margin: 3cqh auto 0;
  border-radius: 1cqh;
  background: var(--slide-accent);
}
.slide[data-motion] .slide__decor::before,
.slide[data-motion] .slide__decor::after,
.slide[data-motion] .slide__decor i {
  will-change: transform, opacity;
}

/* Lapisan pola (kelompok Pola & Grafik): ::before berisi --t-pattern. */
.slide[data-group="pola"] {
  --t-mask: linear-gradient(90deg, #000 0, transparent 26%, transparent 74%, #000 100%);
}
.slide[data-group="pola"]:is([data-layout="cover"], [data-layout="closing"]) {
  --t-mask: radial-gradient(ellipse 60% 56% at 50% 50%, transparent 30%, #000 82%);
}
.slide[data-group="pola"] .slide__decor::before {
  inset: 0;
  background: var(--t-pattern);
  background-size: var(--t-tile, 12cqh 12cqh);
  opacity: var(--t-pattern-opacity, 0.5);
  -webkit-mask-image: var(--t-mask);
  mask-image: var(--t-mask);
}
.slide[data-group="pola"][data-layout="content"] .slide__decor {
  opacity: 0.85;
}

@keyframes th-fall {
  to { transform: translate3d(0, var(--t-tile-y), 0); }
}
@keyframes th-rise {
  to { transform: translate3d(0, calc(-1 * var(--t-tile-y)), 0); }
}
@keyframes th-left {
  to { transform: translate3d(calc(-1 * var(--t-tile-x)), 0, 0); }
}
@keyframes th-right {
  to { transform: translate3d(var(--t-tile-x), 0, 0); }
}
@keyframes th-spin {
  to { transform: rotate(1turn); }
}
@keyframes th-twinkle {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}
@keyframes th-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.09); }
}
@keyframes th-float {
  0%, 100% { transform: translate3d(0, 0, 0); }
  25% { transform: translate3d(3cqw, -4cqh, 0); }
  50% { transform: translate3d(-1cqw, -7cqh, 0); }
  75% { transform: translate3d(-3cqw, -2cqh, 0); }
}
@keyframes th-aurora {
  0%, 100% { transform: translate3d(-8cqw, 0, 0) rotate(-6deg) scale(1); }
  50% { transform: translate3d(8cqw, -4cqh, 0) rotate(5deg) scale(1.18); }
}
@keyframes th-burst {
  0% { transform: scale(0.15); opacity: 0; }
  6% { opacity: 1; }
  40% { transform: scale(1); opacity: 0.95; }
  58% { transform: scale(1.08); opacity: 0; }
  100% { transform: scale(1.08); opacity: 0; }
}
@keyframes th-ripple {
  0% { transform: scale(0.12); opacity: 0; }
  12% { opacity: 0.85; }
  100% { transform: scale(1); opacity: 0; }
}
@keyframes th-sweep {
  0% { transform: translate3d(-140cqw, 0, 0) rotate(20deg); }
  55%, 100% { transform: translate3d(140cqw, 0, 0) rotate(20deg); }
}
@keyframes th-streak {
  0% { transform: rotate(-24deg) translate3d(-90cqw, 0, 0); opacity: 0; }
  8% { opacity: 1; }
  45% { transform: rotate(-24deg) translate3d(130cqw, 0, 0); opacity: 1; }
  46%, 100% { transform: rotate(-24deg) translate3d(130cqw, 0, 0); opacity: 0; }
}
@keyframes th-blink {
  0%, 40% { opacity: 1; }
  50%, 90% { opacity: 0.2; }
  100% { opacity: 1; }
}
@keyframes th-shoot {
  0%, 82% { transform: rotate(-30deg) translate3d(0, 0, 0); opacity: 0; }
  84% { opacity: 1; }
  92%, 100% { transform: rotate(-30deg) translate3d(-60cqw, 0, 0); opacity: 0; }
}
""")

def block(title):
    A(f"\n/* {'=' * 69} */\n/* {title:<69} */\n/* {'=' * 69} */\n")

def theme(tid, props, rules):
    lines = [f'.slide[data-theme="{tid}"] {{'] + [f"  {k}: {v};" for k, v in props.items()] + ["}"]
    A("\n".join(lines))
    for sel, body in rules:
        sels = [f'.slide[data-theme="{tid}"]{" " if s.strip().startswith(".") else ""}{s.strip()}' for s in sel.split("|")]
        A(",\n".join(sels) + " {\n" + "\n".join(f"  {l.strip()}" for l in body.strip().split("\n")) + "\n}")

def colors(text, heading, people, caption, accent, **kw):
    d = {"--slide-text": text, "--slide-heading": heading, "--slide-people": people, "--slide-caption": caption, "--slide-accent": accent}
    d.update({k.replace("_", "-"): v for k, v in kw.items()})
    return d

COVER = '[data-layout="cover"] |[data-layout="closing"] '

# ---------------------------------------------------------------- POLA
block("POLA & GRAFIK")

theme("kawung", {
    "--t-bg": "radial-gradient(ellipse at 50% 40%, #4a2e18 0%, #2a1a10 70%, #1c1009 100%)",
    **colors("#fff7ea", "#f0c987", "#ffe08a", "#e9d2b0", "#e3b66b", __t_title_font='"DM Serif Display", Georgia, serif', __t_title_weight="400"),
    "--t-pattern": """radial-gradient(ellipse 19% 38% at 50% 0%, rgb(227 182 107 / 0.55) 0 66%, rgb(110 66 32 / 0.9) 68% 78%, transparent 80%),
    radial-gradient(ellipse 19% 38% at 50% 100%, rgb(227 182 107 / 0.55) 0 66%, rgb(110 66 32 / 0.9) 68% 78%, transparent 80%),
    radial-gradient(ellipse 38% 19% at 0% 50%, rgb(227 182 107 / 0.55) 0 66%, rgb(110 66 32 / 0.9) 68% 78%, transparent 80%),
    radial-gradient(ellipse 38% 19% at 100% 50%, rgb(227 182 107 / 0.55) 0 66%, rgb(110 66 32 / 0.9) 68% 78%, transparent 80%),
    radial-gradient(circle at 50% 50%, #f0c987 0 5%, transparent 6.5%),
    radial-gradient(circle at 0 0, #f0c987 0 4%, transparent 5.5%)""",
    "--t-tile": "17cqh 17cqh",
    "--t-pattern-opacity": "0.55",
}, [
    ('.slide__decor::after', """
inset: 2.6cqh;
border: 0.35cqh solid rgb(227 182 107 / 0.55);
border-radius: 1.2cqh;
"""),
])

theme("mozaik", {
    "--t-bg": "radial-gradient(ellipse at 50% 45%, #1b2350 0%, #101528 75%)",
    **colors("#ffffff", "#ffd27a", "#ffe08a", "#c9d0f0", "#e0a43a", __t_title_font='"Playfair Display", Georgia, serif'),
    "--t-pattern": """linear-gradient(90deg, #0a0d1a 0 0.45cqh, transparent 0.45cqh),
    linear-gradient(#0a0d1a 0 0.45cqh, transparent 0.45cqh),
    linear-gradient(45deg, transparent 49.4%, #0a0d1a 49.6% 50.4%, transparent 50.6%),
    conic-gradient(from 45deg, #2c3e8f 0 25%, #8e2b4f 0 50%, #2f7a5b 0 75%, #c8902e 0),
    conic-gradient(from 0deg, rgb(70 110 220 / 0.6) 0 25%, rgb(200 60 90 / 0.6) 0 50%, rgb(230 170 60 / 0.6) 0 75%, rgb(60 160 120 / 0.6) 0)""",
    "--t-tile": "11cqh 11cqh, 11cqh 11cqh, 11cqh 11cqh, 22cqh 22cqh, 33cqh 33cqh",
    "--t-pattern-opacity": "0.6",
}, [
    ('.slide__decor i:nth-child(1)', """
inset: 0;
background: radial-gradient(ellipse 52% 48% at 50% 50%, #101528 0 40%, rgb(16 21 40 / 0.6) 62%, transparent 85%);
"""),
])

theme("deko", {
    "--t-bg": "linear-gradient(180deg, #0c1a2e 0%, #14365e 100%)",
    **colors("#ffffff", "#e9cf8a", "#ffe08a", "#c9d6e8", "#d8b25a", __t_title_font='"Playfair Display", Georgia, serif'),
    "--t-pattern": """radial-gradient(circle at 50% 100%, transparent 0 18%, #d8b25a 18.5% 21%, transparent 21.5% 38%, #d8b25a 38.5% 41%, transparent 41.5% 58%, #d8b25a 58.5% 61%, transparent 61.5% 78%, #d8b25a 78.5% 81%, transparent 81.5%),
    radial-gradient(circle at 50% 100%, transparent 0 18%, #d8b25a 18.5% 21%, transparent 21.5% 38%, #d8b25a 38.5% 41%, transparent 41.5% 58%, #d8b25a 58.5% 61%, transparent 61.5% 78%, #d8b25a 78.5% 81%, transparent 81.5%)""",
    "--t-tile": "12cqh 6cqh",
    "--t-pattern-opacity": "0.32",
}, [
    ('.slide__decor::before', "background-position: 0 0, 6cqh 3cqh;"),
    ('.slide__decor::after', """
left: 50%;
top: 3cqh;
bottom: 3cqh;
width: calc(100% - 6cqh);
transform: translateX(-50%);
border-top: 0.3cqh solid rgb(216 178 90 / 0.7);
border-bottom: 0.3cqh solid rgb(216 178 90 / 0.7);
"""),
])

theme("heksagon", {
    "--t-bg": "radial-gradient(ellipse at 30% 30%, #0d4d46 0%, #06221f 70%)",
    **colors("#ffffff", "#5ee0c8", "#ffe08a", "#b9e6dc", "#5ee0c8", __t_title_font='"Space Grotesk", "Segoe UI", sans-serif'),
    "--t-pattern": HEX,
    "--t-tile": "5.2cqh 9cqh",
    "--t-pattern-opacity": "0.55",
}, [
    ('.slide__decor i:nth-child(1)', """
right: -20cqh;
bottom: -30cqh;
width: 90cqh;
height: 90cqh;
border-radius: 50%;
background: radial-gradient(circle, rgb(94 224 200 / 0.22), transparent 65%);
"""),
])

theme("titik", {
    "--t-bg": "#fbf3ea",
    **colors("#283044", "#d9503f", "#7a4b00", "#6b6f7d", "#ef6f5e"),
    "--t-pattern": "radial-gradient(circle, #ef6f5e 0 34%, transparent 36%)",
    "--t-tile": "3.2cqh 3.2cqh",
    "--t-pattern-opacity": "0.55",
    "--t-mask": "radial-gradient(circle at 0 0, #000 0, transparent 38%), radial-gradient(circle at 100% 100%, #000 0, transparent 42%)",
}, [
    (COVER.replace(" |", "|").strip(), '--t-mask: radial-gradient(circle at 0 0, #000 0, transparent 55%), radial-gradient(circle at 100% 100%, #000 0, transparent 60%);'),
    ('.slide__decor i:nth-child(1)', """
right: -10cqh;
top: -14cqh;
width: 40cqh;
height: 40cqh;
border-radius: 50%;
border: 1.6cqh solid #ef6f5e;
opacity: 0.22;
"""),
])

theme("diagonal", {
    "--t-bg": "linear-gradient(135deg, #14081f 0%, #241038 100%)",
    **colors("#ffffff", "#ff7ac6", "#ffe08a", "#d9c8ef", "#ff4fae", __t_title_font='"Outfit", "Segoe UI", sans-serif', __t_title_weight="700"),
    "--t-pattern": "repeating-linear-gradient(115deg, rgb(255 255 255 / 0.06) 0 0.35cqh, transparent 0.35cqh 2.2cqh)",
    "--t-tile": "auto",
    "--t-pattern-opacity": "1",
}, [
    ('.slide__decor::after', """
inset: -10cqh;
background: linear-gradient(115deg, transparent 0 74%, #c0267e 74% 80%, transparent 80% 82%, #7b5cff 82% 86%, transparent 86%);
"""),
    ('[data-layout="cover"] .slide__decor::after|[data-layout="closing"] .slide__decor::after', """
background:
  linear-gradient(115deg, #c0267e 0 9%, transparent 9% 11%, #7b5cff 11% 15%, transparent 15%),
  linear-gradient(115deg, transparent 0 70%, #c0267e 70% 78%, transparent 78% 80%, #7b5cff 80% 85%, transparent 85%);
"""),
])

theme("kontur", {
    "--t-bg": "linear-gradient(160deg, #0f2418 0%, #1f4a32 100%)",
    **colors("#ffffff", "#a7d7a0", "#ffe08a", "#c6dcc4", "#a7d7a0", __t_title_font='"Lora", Georgia, serif'),
    "--t-pattern": """repeating-radial-gradient(ellipse 120% 90% at 12% 112%, transparent 0 2.6cqh, rgb(167 215 160 / 0.5) 2.6cqh 2.85cqh),
    repeating-radial-gradient(ellipse 110% 80% at 96% -18%, transparent 0 3.1cqh, rgb(167 215 160 / 0.4) 3.1cqh 3.35cqh)""",
    "--t-tile": "100% 100%",
    "--t-pattern-opacity": "0.55",
}, [])

theme("origami", {
    "--t-bg": "linear-gradient(160deg, #0a1e3c 0%, #0f2d57 100%)",
    **colors("#ffffff", "#9cc9ff", "#ffe08a", "#c3d6ee", "#9cc9ff", __t_title_font='"Outfit", "Segoe UI", sans-serif'),
    "--t-mask": "linear-gradient(#000, #000)",
}, [
    ('.slide__decor::before', """
inset: 0;
background:
  linear-gradient(150deg, #2a64a8 0 14%, transparent 14.2%),
  linear-gradient(120deg, #1e4f8a 0 22%, transparent 22.2%),
  linear-gradient(200deg, #163f72 0 12%, transparent 12.2%),
  linear-gradient(330deg, #2a64a8 0 13%, transparent 13.2%),
  linear-gradient(300deg, #1a4a82 0 21%, transparent 21.2%),
  linear-gradient(20deg, #12355f 0 16%, transparent 16.2%);
opacity: 0.75;
"""),
    ('[data-layout="content"] .slide__decor::before', "opacity: 0.45;"),
    ('.slide__decor::after', """
inset: 0;
background:
  linear-gradient(150deg, transparent 13.9%, rgb(156 201 255 / 0.5) 14% 14.2%, transparent 14.3%),
  linear-gradient(330deg, transparent 12.9%, rgb(156 201 255 / 0.5) 13% 13.2%, transparent 13.3%);
"""),
])

theme("salib-pola", {
    "--t-bg": "radial-gradient(ellipse at 50% 40%, #5c1528 0%, #2a0a14 75%)",
    **colors("#fff6ee", "#f0c987", "#ffe08a", "#e6c7c9", "#f0c987", __t_title_font='"DM Serif Display", Georgia, serif', __t_title_weight="400"),
    "--t-pattern": CROSS,
    "--t-tile": "7cqh 7cqh",
    "--t-pattern-opacity": "0.22",
    "--t-mask": "linear-gradient(#000, #000)",
}, [
    ('.slide__decor i:nth-child(1)', """
inset: 0;
background: radial-gradient(ellipse 45% 40% at 50% 50%, #2a0a14 0 40%, transparent 75%);
opacity: 0.85;
"""),
])

theme("tenun", {
    "--t-bg": "linear-gradient(180deg, #1a0d0a 0%, #2a1410 100%)",
    **colors("#fff4e6", "#e7b04b", "#ffe08a", "#e2c9b0", "#e7b04b"),
    "--t-pattern-opacity": "1",
    "--t-mask": "linear-gradient(#000, #000)",
}, [
    ('.slide__decor::before|.slide__decor::after', """
top: 0;
bottom: 0;
width: 8cqw;
background:
  DIAMOND center / 3.2cqh 3.2cqh,
  repeating-linear-gradient(180deg, #8e2a1e 0 2.2cqh, #120806 2.2cqh 3cqh, #e7b04b 3cqh 3.5cqh, #120806 3.5cqh 4.3cqh, #5a1a12 4.3cqh 6cqh, #120806 6cqh 6.8cqh);
""".replace("DIAMOND", DIAMOND)),
    ('.slide__decor::before', "left: 0;\nborder-right: 0.6cqh solid #e7b04b;\n-webkit-mask-image: none;\nmask-image: none;\nopacity: 1;"),
    ('.slide__decor::after', "right: 0;\nborder-left: 0.6cqh solid #e7b04b;"),
    ('[data-layout="content"] .slide__decor::before|[data-layout="content"] .slide__decor::after', "width: 4cqw;"),
])

# ---------------------------------------------------------------- LOOP
block("LATAR BERGERAK (LOOPING)")

theme("bokeh", {
    "--t-bg": "radial-gradient(ellipse at 50% 60%, #3a1d5e 0%, #120c24 75%)",
    **colors("#ffffff", "#ffc78a", "#ffe08a", "#e2d3f2", "#ffc78a"),
    "--t-content": "0.7",
}, [
    ('.slide__decor::before|.slide__decor::after', "inset: -10cqh;"),
    ('.slide__decor::before', "background:\n    " + dots(9, "rgb(255 199 138 / A)", 3, 7, soft=3, alpha=(0.12, 0.3)) + ";"),
    ('.slide__decor::after', "background:\n    " + dots(8, "rgb(214 140 255 / A)", 4, 9, soft=4, alpha=(0.1, 0.22)) + ";"),
    ('.slide__decor i', "inset: -10cqh;"),
    ('.slide__decor i:nth-child(1)', "background:\n    " + dots(6, "rgb(255 240 200 / A)", 1.5, 3, soft=1.5, alpha=(0.25, 0.45)) + ";"),
    ('[data-motion] .slide__decor::before', "animation: th-float 30s ease-in-out var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-float 40s ease-in-out calc(var(--md) - 13s) infinite reverse;"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-float 24s ease-in-out calc(var(--md) - 7s) infinite, th-twinkle 6s ease-in-out var(--md) infinite;"),
])

theme("aurora-gerak", {
    "--t-bg": "linear-gradient(180deg, #050b1a 0%, #0a1530 100%)",
    **colors("#ffffff", "#7ff0d8", "#ffe08a", "#c4d2ea", "#7ff0d8"),
    "--t-content": "0.75",
}, [
    ('.slide__decor i', "border-radius: 50%;"),
    ('.slide__decor i:nth-child(1)', "left: -20cqw;\ntop: -30cqh;\nwidth: 90cqw;\nheight: 80cqh;\nbackground: radial-gradient(ellipse at center, rgb(20 184 166 / 0.55), transparent 65%);"),
    ('.slide__decor i:nth-child(2)', "right: -25cqw;\ntop: -20cqh;\nwidth: 80cqw;\nheight: 75cqh;\nbackground: radial-gradient(ellipse at center, rgb(139 92 246 / 0.5), transparent 65%);"),
    ('.slide__decor i:nth-child(3)', "left: 15cqw;\nbottom: -45cqh;\nwidth: 80cqw;\nheight: 70cqh;\nbackground: radial-gradient(ellipse at center, rgb(56 189 248 / 0.35), transparent 65%);"),
    ('.slide__decor::before', "inset: 0;\nbackground:\n    " + dots(30, "rgb(255 255 255 / A)", 0.08, 0.22, soft=0.12, alpha=(0.4, 0.9)) + ";"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-aurora 24s ease-in-out var(--md) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(2)', "animation: th-aurora 30s ease-in-out calc(var(--md) - 11s) infinite reverse;"),
    ('[data-motion] .slide__decor i:nth-child(3)', "animation: th-aurora 36s ease-in-out calc(var(--md) - 5s) infinite;"),
])

stars_a = dots(26, "rgb(255 255 255 / A)", 0.1, 0.26, soft=0.14, alpha=(0.6, 1))
stars_b = dots(18, "rgb(220 228 255 / A)", 0.14, 0.34, soft=0.2, alpha=(0.5, 0.9))
theme("bintang-kelip", {
    "--t-bg": "radial-gradient(ellipse at 50% 110%, #1c2560 0%, #070b2a 55%, #03061a 100%)",
    **colors("#ffffff", "#c7d2fe", "#ffe08a", "#c7cde8", "#a5b4fc"),
    "--t-content": "0.8",
}, [
    ('.slide__decor::before', f"--t-tile-x: 36cqh;\ninset: 0 -36cqh 0 0;\nbackground:\n    {stars_a};\nbackground-size: 36cqh 36cqh;"),
    ('.slide__decor::after', f"--t-tile-x: 52cqh;\ninset: 0 -52cqh 0 0;\nbackground:\n    {stars_b};\nbackground-size: 52cqh 52cqh;"),
    ('.slide__decor i:nth-child(1)', "right: 8cqw;\ntop: 8cqh;\nwidth: 9cqh;\nheight: 9cqh;\nborder-radius: 50%;\nbackground: radial-gradient(circle at 35% 35%, #fffbe8, #e8e4cc 60%, #cfc9a8);\nbox-shadow: 0 0 6cqh rgb(255 250 220 / 0.35);"),
    ('[data-layout="content"] .slide__decor i:nth-child(1)', "display: none;"),
    ('.slide__decor i:nth-child(2)', "left: 70cqw;\ntop: 18cqh;\nwidth: 16cqw;\nheight: 0.25cqh;\nbackground: linear-gradient(90deg, #fff, transparent);\nopacity: 0;"),
    ('[data-motion] .slide__decor::before', "animation: th-left 120s linear var(--md) infinite, th-twinkle 5s ease-in-out var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-left 180s linear var(--md) infinite, th-twinkle 8s ease-in-out calc(var(--md) - 3s) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(2)', "animation: th-shoot 12s ease-out var(--md) infinite;"),
])

cloud = lambda x, y, s, a: f"radial-gradient(ellipse {s*1.6:.0f}% {s:.0f}% at {x}% {y}%, rgb(255 255 255 / {a}) 0 45%, transparent 70%)"
clouds_a = ", ".join([cloud(10, 30, 14, 0.95), cloud(18, 26, 10, 0.95), cloud(26, 32, 11, 0.9), cloud(58, 20, 12, 0.85), cloud(66, 16, 9, 0.85), cloud(85, 34, 13, 0.9)])
clouds_b = ", ".join([cloud(20, 70, 10, 0.6), cloud(50, 62, 14, 0.55), cloud(80, 74, 11, 0.6)])
theme("awan", {
    "--t-bg": "linear-gradient(180deg, #8fcaf7 0%, #c8e6fd 55%, #eef7ff 100%)",
    **colors("#16324f", "#0b5fa5", "#7a4b00", "#3f5b78", "#1f6fb5"),
    "--slide-shadow": "0 0 0.5em rgb(255 255 255 / 0.9)",
    "--t-content": "0.7",
}, [
    ('.slide__decor::before', f"--t-tile-x: 100cqw;\ninset: 0 -100cqw 0 0;\nbackground: {clouds_a};\nbackground-size: 100cqw 60cqh;\nbackground-repeat: repeat-x;"),
    ('.slide__decor::after', f"--t-tile-x: 100cqw;\ninset: 0 -100cqw 0 0;\nbackground: {clouds_b};\nbackground-size: 100cqw 100%;\nbackground-repeat: repeat-x;"),
    ('.slide__decor i:nth-child(1)', "left: 6cqw;\ntop: -8cqh;\nwidth: 34cqh;\nheight: 34cqh;\nborder-radius: 50%;\nbackground: radial-gradient(circle, #fff6c9 0 30%, rgb(255 236 160 / 0.5) 45%, transparent 70%);"),
    ('[data-motion] .slide__decor::before', "animation: th-left 90s linear var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-left 150s linear var(--md) infinite;"),
])

theme("ombak", {
    "--t-bg": "linear-gradient(180deg, #041c33 0%, #0a3f66 60%, #0b5d8a 100%)",
    **colors("#ffffff", "#7fe0f0", "#ffe08a", "#b7d9ea", "#7fe0f0"),
}, [
    ('.slide__decor::before|.slide__decor::after', "--t-tile-x: 60cqw;\nbottom: 0;\nleft: 0;\nright: -60cqw;\nbackground-size: 60cqw 100%;\nbackground-repeat: repeat-x;"),
    ('.slide__decor::before', f"height: 22cqh;\nbackground-image: {WAVE};"),
    ('.slide__decor::after', f"height: 16cqh;\nbackground-image: {WAVE2};"),
    ('[data-layout="cover"] .slide__decor::before|[data-layout="closing"] .slide__decor::before', "height: 38cqh;"),
    ('[data-layout="cover"] .slide__decor::after|[data-layout="closing"] .slide__decor::after', "height: 28cqh;"),
    ('.slide__decor i:nth-child(1)', "top: -40cqh;\nleft: 50%;\nwidth: 150cqh;\nheight: 80cqh;\nmargin-left: -75cqh;\nbackground: radial-gradient(ellipse at center, rgb(127 224 240 / 0.16), transparent 70%);"),
    ('[data-motion] .slide__decor::before', "animation: th-left 12s linear var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-left 8s linear var(--md) infinite reverse;"),
])

theme("sinar", {
    "--t-bg": "radial-gradient(ellipse at 50% 0%, #7a5414 0%, #2e1f08 55%, #1a1206 100%)",
    **colors("#fffaf0", "#ffe7a3", "#ffe08a", "#ead9b6", "#ffd36b", __t_title_font='"Playfair Display", Georgia, serif'),
}, [
    ('.slide__decor i:nth-child(1)', """left: 50%;
top: -110cqh;
width: 220cqh;
height: 220cqh;
margin-left: -110cqh;
border-radius: 50%;
background: repeating-conic-gradient(from 0deg, rgb(255 231 163 / 0.16) 0 6deg, transparent 6deg 15deg);
-webkit-mask-image: radial-gradient(circle, #000 0, transparent 68%);
mask-image: radial-gradient(circle, #000 0, transparent 68%);"""),
    ('.slide__decor i:nth-child(2)', "left: 50%;\ntop: -30cqh;\nwidth: 80cqh;\nheight: 60cqh;\nmargin-left: -40cqh;\nbackground: radial-gradient(ellipse at center, rgb(255 236 180 / 0.45), transparent 65%);"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-spin 120s linear var(--md) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(2)', "animation: th-pulse 8s ease-in-out var(--md) infinite;"),
])

theme("partikel", {
    "--t-bg": "radial-gradient(ellipse at 50% 100%, #3a2a10 0%, #15100a 60%, #0d0a05 100%)",
    **colors("#fffaf0", "#f5c45a", "#ffe08a", "#e3d3b0", "#f5c45a"),
    "--t-content": "0.7",
}, [
    ('.slide__decor::before', "--t-tile-y: 40cqh;\ninset: 0 0 -40cqh 0;\nbackground:\n    " + dots(16, "rgb(245 196 90 / A)", 0.12, 0.35, soft=0.25, alpha=(0.5, 1)) + ";\nbackground-size: 40cqh 40cqh;"),
    ('.slide__decor::after', "--t-tile-y: 60cqh;\ninset: 0 0 -60cqh 0;\nbackground:\n    " + dots(10, "rgb(255 225 150 / A)", 0.3, 0.6, soft=0.5, alpha=(0.25, 0.6)) + ";\nbackground-size: 60cqh 60cqh;"),
    ('.slide__decor i:nth-child(1)', "left: 50%;\nbottom: -40cqh;\nwidth: 160cqh;\nheight: 70cqh;\nmargin-left: -80cqh;\nbackground: radial-gradient(ellipse at center, rgb(245 196 90 / 0.25), transparent 65%);"),
    ('[data-motion] .slide__decor::before', "animation: th-rise 20s linear var(--md) infinite, th-twinkle 4s ease-in-out var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-rise 30s linear var(--md) infinite;"),
])

theme("gradien", {
    "--t-bg": "#1a0f33",
    **colors("#ffffff", "#ffd1e8", "#ffe08a", "#e6dcf5", "#ffd1e8", __t_title_font='"Outfit", "Segoe UI", sans-serif'),
    "--t-content": "1",
}, [
    ('.slide__decor i:nth-child(1)', "left: 50%;\ntop: 50%;\nwidth: 150cqw;\nheight: 150cqw;\nmargin: -75cqw 0 0 -75cqw;\nborder-radius: 50%;\nbackground: radial-gradient(circle at 36% 40%, #d53369 0, transparent 26%), radial-gradient(circle at 64% 41%, #2a9df4 0, transparent 26%), radial-gradient(circle at 44% 62%, #7b2ff7 0, transparent 28%), radial-gradient(circle at 62% 60%, #f08a4b 0, transparent 22%), #2b1055;"),
    ('.slide__decor::after', "inset: 0;\nbackground: radial-gradient(ellipse at 50% 50%, rgb(10 5 25 / 0.35), rgb(10 5 25 / 0.65));"),
    ('[data-layout="content"] .slide__decor::after', "background: rgb(10 5 25 / 0.6);"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-spin 60s linear var(--md) infinite;"),
])

theme("neon", {
    "--t-bg": "radial-gradient(ellipse at 50% 50%, #12062a 0%, #05010f 80%)",
    **colors("#ffffff", "#22e3ff", "#ffe08a", "#cfc6ee", "#ff2fb4", __t_title_font='"Outfit", "Segoe UI", sans-serif', __t_title_weight="700"),
    "--slide-shadow": "0 0 0.4em rgb(255 47 180 / 0.45), 0 0.04em 0.14em rgb(0 0 0 / 0.6)",
}, [
    ('.slide__decor::before', "inset: 0;\nbackground: linear-gradient(rgb(34 227 255 / 0.07) 0 0.15cqh, transparent 0.15cqh) 0 0 / 100% 6cqh, linear-gradient(90deg, rgb(255 47 180 / 0.07) 0 0.15cqh, transparent 0.15cqh) 0 0 / 6cqh 100%;"),
    ('.slide__decor i', "left: 0;\ntop: 50%;\nwidth: 60cqw;\nheight: 0.5cqh;\nborder-radius: 1cqh;\nopacity: 0;"),
    ('.slide__decor i:nth-child(1)', "top: 22cqh;\nbackground: linear-gradient(90deg, transparent, #ff2fb4, transparent);\nbox-shadow: 0 0 2cqh #ff2fb4;"),
    ('.slide__decor i:nth-child(2)', "top: 62cqh;\nbackground: linear-gradient(90deg, transparent, #22e3ff, transparent);\nbox-shadow: 0 0 2cqh #22e3ff;"),
    ('.slide__decor i:nth-child(3)', "top: 88cqh;\nbackground: linear-gradient(90deg, transparent, #b46bff, transparent);\nbox-shadow: 0 0 2cqh #b46bff;"),
    (':not([data-motion]) .slide__decor i', "opacity: 0.8;\ntransform: rotate(-24deg) translate3d(30cqw, 0, 0);"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-streak 6s ease-in var(--md) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(2)', "animation: th-streak 6s ease-in calc(var(--md) - 2s) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(3)', "animation: th-streak 6s ease-in calc(var(--md) - 4s) infinite;"),
])

theme("riak", {
    "--t-bg": "radial-gradient(ellipse at 50% 50%, #0e5160 0%, #04202a 75%)",
    **colors("#ffffff", "#9ee7f0", "#ffe08a", "#bfe0e6", "#9ee7f0", __t_title_font='"Lora", Georgia, serif'),
}, [
    ('.slide__decor i', "left: 50%;\ntop: 50%;\nwidth: 150cqh;\nheight: 150cqh;\nmargin: -75cqh 0 0 -75cqh;\nborder-radius: 50%;\nborder: 0.4cqh solid rgb(158 231 240 / 0.6);\nbox-shadow: 0 0 3cqh rgb(158 231 240 / 0.25), inset 0 0 3cqh rgb(158 231 240 / 0.2);"),
    (':not([data-motion]) .slide__decor i:nth-child(1)', "transform: scale(0.35);\nopacity: 0.6;"),
    (':not([data-motion]) .slide__decor i:nth-child(2)', "transform: scale(0.65);\nopacity: 0.4;"),
    (':not([data-motion]) .slide__decor i:nth-child(3)', "transform: scale(0.95);\nopacity: 0.2;"),
    ('.slide__decor::before', "inset: 0;\nbackground: radial-gradient(circle at 50% 50%, rgb(158 231 240 / 0.18), transparent 40%);"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-ripple 9s ease-out var(--md) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(2)', "animation: th-ripple 9s ease-out calc(var(--md) - 3s) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(3)', "animation: th-ripple 9s ease-out calc(var(--md) - 6s) infinite;"),
])

# ---------------------------------------------------------------- NATAL
block("NATAL")

def ornament(color, hl="#fff"):
    return (f"radial-gradient(circle at 42% calc(100% - 4.4cqh), rgb(255 255 255 / 0.7) 0 0.6cqh, transparent 0.9cqh),"
            f" radial-gradient(circle at 50% calc(100% - 3.5cqh), {color} 0 3.4cqh, transparent 3.55cqh),"
            f" linear-gradient(#f1c75b, #f1c75b) 50% 0 / 0.3cqh calc(100% - 6.4cqh) no-repeat,"
            f" linear-gradient(#f1c75b, #f1c75b) 50% calc(100% - 6.6cqh) / 1.6cqh 1cqh no-repeat")

theme("natal-klasik", {
    "--t-bg": "radial-gradient(ellipse at 50% 40%, #8e1b22 0%, #4a0d12 75%, #33080c 100%)",
    **colors("#fff8ec", "#f1c75b", "#ffe08a", "#f0cfc6", "#f1c75b", __t_title_font='"DM Serif Display", Georgia, serif', __t_title_weight="400"),
}, [
    ('.slide__decor::before', f"inset: 0;\nbackground: {STAR5} 0 0 / 9cqh 9cqh;\nopacity: 0.7;\n-webkit-mask-image: radial-gradient(ellipse 62% 62% at 50% 50%, transparent 55%, #000 95%);\nmask-image: radial-gradient(ellipse 62% 62% at 50% 50%, transparent 55%, #000 95%);"),
    ('.slide__decor::after', "inset: 2.6cqh;\nborder: 0.35cqh solid rgb(241 199 91 / 0.65);\nborder-radius: 1cqh;\nbox-shadow: inset 0 0 0 0.9cqh transparent, inset 0 0 0 1.15cqh rgb(241 199 91 / 0.35);"),
    ('.slide__decor i', "top: 0;\nwidth: 8cqh;"),
    ('.slide__decor i:nth-child(1)', f"left: 10cqw;\nheight: 26cqh;\nbackground: {ornament('#d4a017')};"),
    ('.slide__decor i:nth-child(2)', f"left: 19cqw;\nheight: 16cqh;\nbackground: {ornament('#2f7a4b')};"),
    ('.slide__decor i:nth-child(3)', f"right: 11cqw;\nheight: 22cqh;\nbackground: {ornament('#d4a017')};"),
    ('[data-layout="content"] .slide__decor i', "transform: scale(0.6);\ntransform-origin: top center;"),
])

theme("malam-kudus", {
    "--t-bg": "radial-gradient(ellipse at 70% 10%, #2a3a80 0%, #18245a 35%, #060c26 100%)",
    **colors("#ffffff", "#ffe9a8", "#ffe08a", "#c9d0ee", "#ffe9a8", __t_title_font='"Playfair Display", Georgia, serif'),
    "--t-content": "0.7",
}, [
    ('.slide__decor::before', "inset: 0;\nbackground:\n    " + dots(30, "rgb(255 255 255 / A)", 0.08, 0.22, soft=0.12, alpha=(0.4, 0.95)) + ";"),
    ('.slide__decor::after', f"left: 0;\nright: 0;\nbottom: 0;\nheight: 34cqh;\nbackground: {TOWN} bottom / cover no-repeat;"),
    ('[data-layout="content"] .slide__decor::after', "height: 18cqh;"),
    ('.slide__decor i:nth-child(1)', f"right: 9cqw;\ntop: 4cqh;\nwidth: 26cqh;\nheight: 26cqh;\nbackground: {BETHLEHEM} center / 70% 70% no-repeat, radial-gradient(circle, rgb(255 246 213 / 0.55) 0, rgb(255 233 168 / 0.15) 35%, transparent 65%);"),
    ('[data-layout="content"] .slide__decor i:nth-child(1)', "width: 16cqh;\nheight: 16cqh;"),
    ('.slide__decor i:nth-child(2)', "right: calc(9cqw + 12cqh);\ntop: 17cqh;\nwidth: 0.25cqh;\nheight: 60cqh;\ntransform-origin: top;\ntransform: rotate(28deg);\nbackground: linear-gradient(rgb(255 240 200 / 0.35), transparent);"),
    ('[data-layout="content"] .slide__decor i:nth-child(2)', "display: none;"),
])

theme("natal-putih", {
    "--t-bg": "linear-gradient(180deg, #ffffff 0%, #eef5fa 60%, #e1edf5 100%)",
    **colors("#1d3b2f", "#c8202f", "#8a1020", "#4f6b62", "#c8202f", __t_title_font='"DM Serif Display", Georgia, serif', __t_title_weight="400"),
    "--t-content": "0.8",
}, [
    ('.slide__decor::before', f"inset: 0;\nbackground: {FLAKE} 0 0 / 8cqh 8cqh;\nopacity: 0.55;\n-webkit-mask-image: linear-gradient(#000, transparent 45%);\nmask-image: linear-gradient(#000, transparent 45%);"),
    ('.slide__decor::after', f"left: 0;\nright: 0;\nbottom: 0;\nheight: 34cqh;\nbackground: {TREES_GREEN} left bottom / auto 100% no-repeat, {TREES_GREEN2} right bottom / auto 80% no-repeat, linear-gradient(transparent 82%, #ffffff 82%);"),
    ('[data-layout="content"] .slide__decor::after', "height: 20cqh;"),
    ('.slide__decor i:nth-child(1)', "left: 0;\nright: 0;\ntop: 0;\nheight: 1.2cqh;\nbackground: repeating-linear-gradient(90deg, #c8202f 0 3cqh, #ffffff 3cqh 6cqh);"),
    ('.slide__decor i:nth-child(2)', "left: 0;\nright: 0;\nbottom: 0;\nheight: 1.2cqh;\nbackground: repeating-linear-gradient(90deg, #1f6b46 0 3cqh, #ffffff 3cqh 6cqh);"),
])

snow_a = dots(22, "rgb(255 255 255 / A)", 0.15, 0.35, soft=0.18, alpha=(0.6, 1))
snow_b = dots(12, "rgb(255 255 255 / A)", 0.4, 0.8, soft=0.5, alpha=(0.35, 0.7))
theme("salju", {
    "--t-bg": "linear-gradient(180deg, #071a33 0%, #123b66 75%, #1d5288 100%)",
    **colors("#ffffff", "#bfe3ff", "#ffe08a", "#c9daea", "#bfe3ff", __t_title_font='"DM Serif Display", Georgia, serif', __t_title_weight="400"),
    "--t-content": "0.75",
}, [
    ('.slide__decor::before', f"--t-tile-y: 34cqh;\ninset: -34cqh 0 0 0;\nbackground:\n    {snow_a};\nbackground-size: 34cqh 34cqh;"),
    ('.slide__decor::after', f"--t-tile-y: 56cqh;\ninset: -56cqh 0 0 0;\nbackground:\n    {snow_b};\nbackground-size: 56cqh 56cqh;"),
    ('.slide__decor i:nth-child(1)', f"left: 0;\nright: 0;\nbottom: 0;\nheight: 24cqh;\nbackground: {TREES_DARK} bottom / 100% 100% no-repeat;"),
    ('[data-layout="content"] .slide__decor i:nth-child(1)', "height: 13cqh;"),
    ('.slide__decor i:nth-child(2)', "left: -5cqw;\nright: -5cqw;\nbottom: -4cqh;\nheight: 8cqh;\nborder-radius: 50% 50% 0 0;\nbackground: #e6f0fa;\nopacity: 0.9;"),
    ('[data-motion] .slide__decor::before', "animation: th-fall 12s linear var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-fall 18s linear var(--md) infinite;"),
])

theme("bintang-betlehem", {
    "--t-bg": "radial-gradient(ellipse at 50% 0%, #2a1f5c 0%, #120d33 55%, #090720 100%)",
    **colors("#ffffff", "#ffd56b", "#ffe08a", "#d4cdee", "#ffd56b", __t_title_font='"Playfair Display", Georgia, serif'),
    "--t-content": "0.65",
}, [
    ('.slide__decor::before', "inset: 0;\nbackground:\n    " + dots(34, "rgb(255 255 255 / A)", 0.08, 0.24, soft=0.12, alpha=(0.4, 1)) + ";"),
    ('.slide__decor i:nth-child(1)', """left: 50%;
top: -60cqh;
width: 140cqh;
height: 140cqh;
margin-left: -70cqh;
border-radius: 50%;
background: repeating-conic-gradient(from 0deg, rgb(255 213 107 / 0.14) 0 4deg, transparent 4deg 12deg);
-webkit-mask-image: radial-gradient(circle, #000 0, transparent 65%);
mask-image: radial-gradient(circle, #000 0, transparent 65%);"""),
    ('.slide__decor i:nth-child(2)', f"left: 50%;\ntop: 0;\nwidth: 22cqh;\nheight: 22cqh;\nmargin-left: -11cqh;\nbackground: {BETHLEHEM} center / 80% 80% no-repeat, radial-gradient(circle, rgb(255 246 213 / 0.6) 0, rgb(255 213 107 / 0.2) 40%, transparent 68%);"),
    ('[data-layout="content"] .slide__decor i:nth-child(2)', "top: -4cqh;\nwidth: 15cqh;\nheight: 15cqh;\nmargin-left: -7.5cqh;"),
    ('[data-layout="cover"] .slide__cover|[data-layout="closing"] .slide__cover', "margin-top: 14cqh;"),
    ('[data-motion] .slide__decor::before', "animation: th-twinkle 6s ease-in-out var(--md) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-spin 90s linear var(--md) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(2)', "animation: th-pulse 4s ease-in-out var(--md) infinite;"),
])

theme("lampu-natal", {
    "--t-bg": "radial-gradient(ellipse at 50% 50%, #0f4a33 0%, #06241a 80%)",
    **colors("#fffaf0", "#ffd36b", "#ffe08a", "#cfe3d6", "#ff7070", __t_title_font='"DM Serif Display", Georgia, serif', __t_title_weight="400"),
    "--t-content": "0.9",
}, [
    ('.slide__decor::before', f"left: 0;\nright: 0;\ntop: 0;\nheight: 12cqh;\nbackground: {GARLAND} 0 0 / 20cqw 100% repeat-x;"),
    ('.slide__decor i:nth-child(1)|.slide__decor i:nth-child(2)', "left: 0;\nright: 0;\ntop: 0;\nheight: 12cqh;\nbackground-size: 20cqw 100%;\nbackground-repeat: repeat-x;"),
    ('.slide__decor i:nth-child(1)', f"background-image: {bulbs(['#ff4d4d', '#ffd23f'], 0)};"),
    ('.slide__decor i:nth-child(2)', f"background-image: {bulbs(['#3ddc84', '#4da6ff'], 0.5)};"),
    ('.slide__decor::after', "inset: 0;\nbackground:\n    " + dots(9, "rgb(255 210 120 / A)", 2, 5, soft=3, alpha=(0.05, 0.12)) + ";"),
    ('[data-layout="cover"] .slide__decor i:nth-child(3)|[data-layout="closing"] .slide__decor i:nth-child(3)', f"left: 0;\nright: 0;\nbottom: 0;\nheight: 30cqh;\nbackground: {TREES_DARK.replace('%2304101f', '%23041a12')} bottom / 100% 100% no-repeat;"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-blink 2s steps(1, end) var(--md) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(2)', "animation: th-blink 2s steps(1, end) calc(var(--md) - 1s) infinite;"),
])

# ---------------------------------------------------------------- TAHUN BARU
block("TAHUN BARU")

glitter = dots(40, "rgb(242 201 76 / A)", 0.08, 0.3, soft=0.15, alpha=(0.4, 1))
theme("tahun-emas", {
    "--t-bg": "radial-gradient(ellipse at 50% 50%, #1e1a12 0%, #0a0a0a 75%)",
    **colors("#ffffff", "#f2c94c", "#ffe08a", "#d9d1bd", "#f2c94c", __t_title_font='"Outfit", "Segoe UI", sans-serif', __t_title_weight="700"),
}, [
    ('.slide__decor::before', f"inset: 0;\nbackground:\n    {glitter};\nbackground-size: 50cqh 50cqh;\n-webkit-mask-image: radial-gradient(ellipse 62% 60% at 50% 50%, transparent 40%, #000 85%);\nmask-image: radial-gradient(ellipse 62% 60% at 50% 50%, transparent 40%, #000 85%);"),
    ('.slide__decor::after', "inset: 0;\nbackground:\n  radial-gradient(circle at 0 0, transparent 0 26cqh, rgb(242 201 76 / 0.7) 26cqh 26.5cqh, transparent 26.8cqh 29cqh, rgb(242 201 76 / 0.35) 29cqh 29.3cqh, transparent 29.6cqh),\n  radial-gradient(circle at 100% 100%, transparent 0 26cqh, rgb(242 201 76 / 0.7) 26cqh 26.5cqh, transparent 26.8cqh 29cqh, rgb(242 201 76 / 0.35) 29cqh 29.3cqh, transparent 29.6cqh);"),
    ('.slide__decor i:nth-child(1)', "left: 50%;\ntop: 50%;\nwidth: 120cqh;\nheight: 70cqh;\nmargin: -35cqh 0 0 -60cqh;\nbackground: radial-gradient(ellipse at center, rgb(242 201 76 / 0.12), transparent 65%);"),
])

theme("fajar-baru", {
    "--t-bg": "linear-gradient(180deg, #1b1f4a 0%, #4b3a78 40%, #e86a5c 78%, #ffb37a 100%)",
    **colors("#ffffff", "#ffe2b8", "#ffe08a", "#ffe0d6", "#ffd59e", __t_title_font='"Outfit", "Segoe UI", sans-serif'),
    "--t-content": "0.6",
}, [
    ('.slide__decor i:nth-child(1)', "left: 50%;\nbottom: -22cqh;\nwidth: 48cqh;\nheight: 48cqh;\nmargin-left: -24cqh;\nborder-radius: 50%;\nbackground: radial-gradient(circle, #fff4dc 0 46%, rgb(255 213 158 / 0.6) 54%, transparent 70%);"),
    ('.slide__decor i:nth-child(2)', """left: 50%;
bottom: -100cqh;
width: 200cqh;
height: 200cqh;
margin-left: -100cqh;
border-radius: 50%;
background: repeating-conic-gradient(from 0deg, rgb(255 236 200 / 0.16) 0 5deg, transparent 5deg 14deg);
-webkit-mask-image: radial-gradient(circle, #000 0, transparent 60%);
mask-image: radial-gradient(circle, #000 0, transparent 60%);"""),
    ('.slide__decor::before', "left: 0;\nright: 0;\nbottom: 0;\nheight: 10cqh;\nbackground: repeating-linear-gradient(to bottom, transparent 0 1.6cqh, rgb(27 31 74 / 0.45) 1.6cqh 2.4cqh), linear-gradient(transparent, rgb(27 31 74 / 0.6));"),
    ('[data-layout="cover"] .slide__cover|[data-layout="closing"] .slide__cover', "margin-bottom: 18cqh;"),
    ('[data-layout="cover"] .slide__caption', "top: 5cqh;\nbottom: auto;"),
])

theme("konfeti", {
    "--t-bg": "radial-gradient(ellipse at 50% 50%, #ffffff 0%, #fff6e8 100%)",
    **colors("#232946", "#e8435a", "#7a4b00", "#5c6178", "#3d5afe", __t_title_font='"Outfit", "Segoe UI", sans-serif', __t_title_weight="700"),
}, [
    ('.slide__decor::before', f"inset: 0;\nbackground: {CONFETTI_LIGHT} 0 0 / 30cqh 30cqh;\n-webkit-mask-image: linear-gradient(90deg, #000, transparent 24% 76%, #000);\nmask-image: linear-gradient(90deg, #000, transparent 24% 76%, #000);"),
    ('[data-layout="cover"] .slide__decor::before|[data-layout="closing"] .slide__decor::before', "-webkit-mask-image: radial-gradient(ellipse 58% 55% at 50% 50%, transparent 40%, #000 80%);\nmask-image: radial-gradient(ellipse 58% 55% at 50% 50%, transparent 40%, #000 80%);"),
])

def burst(x, y, size, color):
    return f"""left: calc({x} - {size} / 2);
top: calc({y} - {size} / 2);
width: {size};
height: {size};
border-radius: 50%;
background:
  radial-gradient(circle, rgb(255 255 255 / 0.9) 0 4%, transparent 9%),
  repeating-conic-gradient(from 0deg, {color} 0 2.5deg, transparent 2.5deg 15deg);
-webkit-mask-image: radial-gradient(circle, #000 0 10%, transparent 14% 30%, #000 46% 58%, transparent 70%);
mask-image: radial-gradient(circle, #000 0 10%, transparent 14% 30%, #000 46% 58%, transparent 70%);"""

theme("kembang-api", {
    "--t-bg": "radial-gradient(ellipse at 50% 110%, #1b1240 0%, #0a0620 55%, #05030f 100%)",
    **colors("#ffffff", "#ffcf4a", "#ffe08a", "#d0c8ea", "#ffcf4a", __t_title_font='"Outfit", "Segoe UI", sans-serif', __t_title_weight="700"),
    "--t-content": "0.4",
}, [
    ('.slide__decor::before', burst("16cqw", "24cqh", "40cqh", "#ffcf4a")),
    ('.slide__decor::after', burst("84cqw", "20cqh", "46cqh", "#ff5fa2")),
    ('.slide__decor i:nth-child(1)', burst("68cqw", "70cqh", "34cqh", "#5fe1ff")),
    ('.slide__decor i:nth-child(2)', burst("28cqw", "76cqh", "30cqh", "#9dff6b")),
    ('.slide__decor i:nth-child(3)', burst("50cqw", "14cqh", "28cqh", "#ffffff")),
    (':not([data-motion]) .slide__decor i:nth-child(2)|:not([data-motion]) .slide__decor i:nth-child(3)', "opacity: 0;"),
    ('[data-motion] .slide__decor::before', "animation: th-burst 5s ease-out var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-burst 5s ease-out calc(var(--md) - 1.5s) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-burst 5s ease-out calc(var(--md) - 3s) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(2)', "animation: th-burst 6s ease-out calc(var(--md) - 0.8s) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(3)', "animation: th-burst 6s ease-out calc(var(--md) - 3.8s) infinite;"),
])

glitter_a = dots(30, "rgb(255 217 119 / A)", 0.08, 0.28, soft=0.15, alpha=(0.5, 1))
glitter_b = dots(24, "rgb(255 240 200 / A)", 0.1, 0.3, soft=0.18, alpha=(0.4, 0.9))
theme("kilau-emas", {
    "--t-bg": "radial-gradient(ellipse at 50% 40%, #3b2e12 0%, #16110a 65%, #0c0a06 100%)",
    **colors("#fffaf0", "#ffd977", "#ffe08a", "#e4d6b4", "#ffd977", __t_title_font='"Playfair Display", Georgia, serif'),
    "--t-content": "0.7",
}, [
    ('.slide__decor::before', f"inset: 0;\nbackground:\n    {glitter_a};\nbackground-size: 44cqh 44cqh;"),
    ('.slide__decor::after', f"inset: 0;\nbackground:\n    {glitter_b};\nbackground-size: 60cqh 60cqh;\nbackground-position: 20cqh 13cqh;"),
    ('.slide__decor i:nth-child(1)', "left: 0;\ntop: -40cqh;\nbottom: -40cqh;\nwidth: 30cqw;\nbackground: linear-gradient(90deg, transparent, rgb(255 230 160 / 0.16), transparent);\ntransform: translate3d(30cqw, 0, 0) rotate(20deg);"),
    ('.slide__decor i:nth-child(2)', "inset: 0;\nbackground: radial-gradient(ellipse 50% 45% at 50% 50%, rgb(255 217 119 / 0.12), transparent 70%);"),
    ('[data-motion] .slide__decor::before', "animation: th-twinkle 3s ease-in-out var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-twinkle 4s ease-in-out calc(var(--md) - 2s) infinite;"),
    ('[data-motion] .slide__decor i:nth-child(1)', "animation: th-sweep 9s ease-in-out var(--md) infinite;"),
])

theme("konfeti-jatuh", {
    "--t-bg": "radial-gradient(ellipse at 50% 30%, #24307a 0%, #121a4a 60%, #0b1030 100%)",
    **colors("#ffffff", "#ffd36b", "#ffe08a", "#cdd3f0", "#ff8fb1", __t_title_font='"Outfit", "Segoe UI", sans-serif', __t_title_weight="700"),
    "--t-content": "0.55",
}, [
    ('.slide__decor::before', f"--t-tile-y: 36cqh;\ninset: -36cqh 0 0 0;\nbackground: {CONFETTI_DARK} 0 0 / 36cqh 36cqh;"),
    ('.slide__decor::after', f"--t-tile-y: 60cqh;\ninset: -60cqh 0 0 0;\nbackground: {CONFETTI_DARK2} 0 0 / 60cqh 60cqh;\nopacity: 0.7;"),
    ('[data-motion] .slide__decor::before', "animation: th-fall 15s linear var(--md) infinite;"),
    ('[data-motion] .slide__decor::after', "animation: th-fall 24s linear var(--md) infinite;"),
])

text = "\n\n".join(css) + "\n"
open(out_path, "w").write(text)
print(len(text.splitlines()), "lines")
