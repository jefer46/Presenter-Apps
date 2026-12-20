# Generator src/themes-galeri.css (kelompok tema "Galeri Latar", 14 tema).
# Pakai: python3 scripts/gen-themes-galeri.py src/themes-galeri.css
#
# Terinspirasi latar ibadah populer: bokeh, nebula, garis gelombang, salib dan
# merpati, malam Natal, nada pujian, langit dan awan. Semua gambar digambar
# ulang dengan CSS/SVG buatan sendiri; tidak ada foto yang disalin.
import math, random, sys

out_path = sys.argv[1]


def svg(body, w, h, par="none", defs=""):
    s = (
        f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' viewBox='0 0 {w} {h}' "
        f"preserveAspectRatio='{par}'>{('<defs>' + defs + '</defs>') if defs else ''}{body}</svg>"
    )
    s = s.replace("#", "%23").replace("<", "%3C").replace(">", "%3E").replace('"', "'")
    return f'url("data:image/svg+xml,{s}")'


BLUR = lambda i, d: f"<filter id='{i}' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='{d}'/></filter>"


# ---------------------------------------------------------------- bentuk dasar


def stars(seed, n, w, h, colors=("#ffffff",), rmin=0.6, rmax=2.0, ymax=1.0):
    rr = random.Random(seed)
    out = []
    for _ in range(n):
        x, y = rr.uniform(0, w), rr.uniform(0, h * ymax)
        r = rr.uniform(rmin, rmax)
        out.append(f"<circle cx='{x:.0f}' cy='{y:.0f}' r='{r:.1f}' fill='{rr.choice(colors)}' fill-opacity='{rr.uniform(0.35, 1):.2f}'/>")
    return "".join(out)


def bokeh(seed, n, w, h, colors, rmin, rmax, omin, omax):
    rr = random.Random(seed)
    out = []
    for _ in range(n):
        c = rr.choice(colors)
        x, y, r = rr.uniform(-40, w + 40), rr.uniform(-40, h + 40), rr.uniform(rmin, rmax)
        o = rr.uniform(omin, omax)
        out.append(
            f"<circle cx='{x:.0f}' cy='{y:.0f}' r='{r:.0f}' fill='{c}' fill-opacity='{o:.2f}' "
            f"stroke='{c}' stroke-opacity='{min(1, o * 1.8):.2f}' stroke-width='2.5'/>"
        )
    return "".join(out)


def line_waves(n, w, h, x0, y0, x1, y1, bend, twist, color, opacity, width=0.8):
    """Berkas garis tipis berliku dari (x0,y0) ke (x1,y1)."""
    out = []
    for k in range(n):
        t = k / (n - 1) - 0.5
        c1x, c1y = x0 + (x1 - x0) * 0.33 + twist * t, y0 + bend + 120 * t
        c2x, c2y = x0 + (x1 - x0) * 0.66 - twist * t, y1 - bend - 160 * t
        out.append(
            f"<path d='M{x0 + 6 * t:.0f} {y0 + 40 * t:.0f}C{c1x:.0f} {c1y:.0f} {c2x:.0f} {c2y:.0f} {x1 + 30 * t:.0f} {y1 + 50 * t:.0f}' "
            f"fill='none' stroke='{color}' stroke-opacity='{opacity}' stroke-width='{width}'/>"
        )
    return "".join(out)


def ribbon(n, cx, cy, length, amp, angle, color, opacity, width=1.6, periods=1.5):
    """Pita garis yang terpilin (garis bertemu di simpul)."""
    out = []
    for k in range(n):
        f = math.cos(math.pi * k / (n - 1))
        pts = []
        for i in range(41):
            u = i / 40
            x = (u - 0.5) * length
            y = amp * f * math.sin(u * math.pi * 2 * periods) + amp * 0.35 * math.sin(u * math.pi * 3 + k * 0.2)
            pts.append(f"{x:.0f} {y:.0f}")
        out.append(
            f"<polyline points='{' '.join(pts)}' fill='none' stroke='{color}' stroke-opacity='{opacity}' stroke-width='{width}' stroke-linejoin='round'/>"
        )
    return f"<g transform='translate({cx} {cy}) rotate({angle})'>{''.join(out)}</g>"


def puffs(seed, w, y, n, color="#ffffff", size=(120, 260), spread=40, opacity=1.0):
    """Awan bergumpal: tiap awan = beberapa lingkaran di atas alas datar."""
    rr = random.Random(seed)
    out = []
    step = (w + 200) / n
    for i in range(n):
        cw = rr.uniform(*size)
        cx = -100 + i * step + rr.uniform(-step * 0.3, step * 0.3)
        cy = y + rr.uniform(-spread, spread)
        parts = [f"<ellipse cx='{cx:.0f}' cy='{cy:.0f}' rx='{cw / 2:.0f}' ry='{cw * 0.16:.0f}'/>"]
        k = rr.randint(3, 5)
        for j in range(k):
            t = (j + 0.5) / k
            px = cx - cw / 2 + cw * t
            r = cw * rr.uniform(0.14, 0.24) * (1 - abs(t - 0.5) * 0.9)
            parts.append(f"<circle cx='{px:.0f}' cy='{cy - r * 0.55:.0f}' r='{r:.0f}'/>")
        out.append(f"<g fill='{color}' fill-opacity='{opacity}'>{''.join(parts)}</g>")
    return "".join(out)


def star4(cx, cy, r, color, thin=0.12):
    """Bintang empat sudut (bintang Betlehem)."""
    a = r * thin
    return (
        f"<path d='M{cx} {cy - r}L{cx + a} {cy - a}L{cx + r} {cy}L{cx + a} {cy + a}L{cx} {cy + r}L{cx - a} {cy + a}L{cx - r} {cy}L{cx - a} {cy - a}Z' fill='{color}'/>"
    )


def camel(x, y, s, color):
    """Unta berpenunggang, menghadap kanan; (x,y) = kaki belakang di tanah."""
    d = (
        "M0 0L4 -34L-2 -48C-6 -60 2 -72 16 -74C24 -92 46 -94 54 -76C62 -70 68 -66 74 -60"
        "L84 -84C86 -92 96 -96 104 -92L108 -86L100 -84L96 -64C94 -54 86 -46 78 -44L76 0L71 0L70 -38"
        "L56 -42L52 0L47 0L46 -42L26 -44L16 0L11 0L14 -40L8 -36L6 0Z"
        "M34 -84C30 -96 32 -108 40 -110C48 -108 50 -96 46 -84Z"
        "M40 -112C36 -112 35 -120 40 -122C45 -120 44 -112 40 -112Z"
    )
    return f"<path transform='translate({x} {y}) scale({s})' d='{d}' fill='{color}'/>"


def figure(x, y, s, color, staff=False, kneel=False):
    """Orang berjubah (gembala/majus), (x,y) = kaki di tanah."""
    if kneel:
        d = "M-14 0C-16 -14 -10 -26 -4 -32C-8 -38 -6 -48 2 -50C10 -50 12 -40 8 -34C16 -28 20 -14 22 0Z"
    else:
        d = "M-12 0C-12 -24 -10 -44 -4 -56C-9 -60 -9 -70 0 -72C9 -70 9 -60 4 -56C10 -44 12 -24 12 0Z"
    out = f"<path transform='translate({x} {y}) scale({s})' d='{d}' fill='{color}'/>"
    if staff:
        out += f"<path transform='translate({x} {y}) scale({s})' d='M14 0L14 -70C14 -78 22 -80 22 -72' stroke='{color}' stroke-width='3' fill='none'/>"
    return out


def stable(x, y, s, color):
    d = (
        "M-70 -60L0 -96L70 -60L66 -54L0 -86L-66 -54Z"
        "M-56 -58L-50 -58L-50 0L-56 0Z M50 -58L56 -58L56 0L50 0Z"
        "M-30 0C-30 -10 -20 -16 -10 -16L10 -16C20 -16 30 -10 30 0Z"
    )
    return f"<path transform='translate({x} {y}) scale({s})' d='{d}' fill='{color}'/>"


def palm(x, y, s, color):
    fronds = "".join(
        f"<path d='M0 -150C{40 * math.cos(a):.0f} {-150 + 40 * math.sin(a) - 20:.0f} {80 * math.cos(a):.0f} {-150 + 80 * math.sin(a):.0f} {95 * math.cos(a):.0f} {-140 + 95 * math.sin(a):.0f}"
        f"C{70 * math.cos(a):.0f} {-145 + 60 * math.sin(a):.0f} {30 * math.cos(a):.0f} {-150 + 20 * math.sin(a):.0f} 0 -150Z'/>"
        for a in [math.radians(v) for v in (-170, -140, -110, -70, -40, -10, 15, 160)]
    )
    trunk = "<path d='M-4 0C0 -60 6 -110 -2 -150L4 -150C12 -110 6 -60 6 0Z'/>"
    return f"<g transform='translate({x} {y}) scale({s})' fill='{color}'>{trunk}{fronds}</g>"


def dove(x, y, s, color):
    d = (
        "M0 0C-30 -6 -60 4 -80 22C-60 16 -40 16 -24 22C-40 30 -52 44 -56 58C-36 44 -16 36 4 34"
        "C24 34 40 26 48 12C56 10 62 6 66 0C58 -2 52 -4 46 -2C40 -14 28 -20 16 -18"
        "C10 -50 -6 -84 -34 -104C-24 -76 -22 -50 -26 -30C-36 -56 -60 -78 -96 -86C-70 -64 -52 -36 -42 -12C-28 -6 -12 -4 0 0Z"
    )
    return f"<path transform='translate({x} {y}) scale({s})' d='{d}' fill='{color}'/>"


def note(x, y, s, color, flags=1, angle=-12):
    out = (
        f"<ellipse cx='0' cy='0' rx='11' ry='8' transform='rotate(-25)'/>"
        f"<rect x='8' y='-56' width='3.2' height='56'/>"
    )
    if flags:
        out += "<path d='M11 -56C20 -46 30 -40 26 -24C24 -34 18 -40 11 -42Z'/>"
    return f"<g transform='translate({x} {y}) rotate({angle}) scale({s})' fill='{color}'>{out}</g>"


def staff_lines(w, y0, color, opacity):
    out = []
    for k in range(5):
        dy = k * 12
        out.append(
            f"<path d='M-20 {y0 + 120 + dy}C{w * 0.3:.0f} {y0 - 40 + dy} {w * 0.55:.0f} {y0 + 160 + dy} {w + 20} {y0 + 10 + dy}' fill='none' stroke='{color}' stroke-opacity='{opacity}' stroke-width='1.6'/>"
        )
    return "".join(out)


def torn_edge(seed, w, y, amp, step, color, edge="#f6f1e4"):
    rr = random.Random(seed)
    pts = [f"0 0", f"{w} 0"]
    edge_pts = []
    x = w
    while x > 0:
        edge_pts.append(f"{x:.0f} {y + rr.uniform(-amp, amp):.0f}")
        x -= rr.uniform(step * 0.4, step)
    edge_pts.append(f"0 {y:.0f}")
    paper = f"<polygon points='{' '.join(pts + edge_pts)}' fill='{color}'/>"
    lip = "".join(f"<circle cx='{p.split()[0]}' cy='{float(p.split()[1]) + 3:.0f}' r='{rr.uniform(2, 5):.0f}' fill='{edge}'/>" for p in edge_pts[::2])
    shade = f"<polyline points='{' '.join(edge_pts)}' fill='none' stroke='{edge}' stroke-width='5' stroke-linejoin='round'/>"
    return shade + lip + paper


def grass(seed, w, h, y, color, color2):
    rr = random.Random(seed)
    pts = [f"0 {h}"]
    x = 0
    while x < w:
        pts.append(f"{x:.0f} {y + rr.uniform(-4, 6):.0f}")
        x += rr.uniform(3, 7)
        pts.append(f"{x:.0f} {y - rr.uniform(6, 22):.0f}")
        x += rr.uniform(3, 7)
    pts.append(f"{w} {h}")
    return (
        f"<rect x='0' y='{y}' width='{w}' height='{h - y}' fill='{color}'/>"
        f"<polygon points='{' '.join(pts)}' fill='{color2}'/>"
    )


# ---------------------------------------------------------------- gambar tema

BOKEH_A = svg(
    bokeh(3, 26, 1600, 900, ["#ff4fb4", "#c23bff", "#ff7ad9", "#8b5cff"], 30, 95, 0.16, 0.38), 1600, 900, "xMidYMid slice"
)
BOKEH_B = svg(
    bokeh(9, 34, 1600, 900, ["#ff9be0", "#ffffff", "#b38bff", "#ff5fa8"], 14, 46, 0.12, 0.3), 1600, 900, "xMidYMid slice"
)

MAGENTA = ["#ff3fbf", "#c13cff", "#ff8de0", "#9a6bff", "#e04fff"]
DISC_DEFS = "".join(
    f"<radialGradient id='d{i}'><stop offset='0' stop-color='{c}' stop-opacity='0.45'/>"
    f"<stop offset='0.82' stop-color='{c}' stop-opacity='0.6'/><stop offset='0.93' stop-color='{c}' stop-opacity='0.85'/>"
    f"<stop offset='1' stop-color='{c}' stop-opacity='0'/></radialGradient>"
    for i, c in enumerate(MAGENTA)
)


def discs(seed, n, w, h, rmin, rmax, omin, omax):
    """Cakram bokeh berisi dengan tepi sedikit lebih terang, saling menumpuk."""
    rr = random.Random(seed)
    return "".join(
        f"<circle cx='{rr.uniform(-40, w + 40):.0f}' cy='{rr.uniform(-40, h + 40):.0f}' r='{rr.uniform(rmin, rmax):.0f}' "
        f"fill='url(#d{rr.randrange(len(MAGENTA))})' opacity='{rr.uniform(omin, omax):.2f}'/>"
        for _ in range(n)
    )


MAGENTA_FAR = svg(discs(31, 40, 1600, 900, 50, 120, 0.25, 0.55), 1600, 900, "xMidYMid slice", DISC_DEFS)
MAGENTA_NEAR = svg(discs(37, 55, 1600, 900, 18, 60, 0.35, 0.85), 1600, 900, "xMidYMid slice", DISC_DEFS)

NEBULA_DOTS = svg(
    stars(21, 260, 1600, 900, ("#ffffff", "#8ff6ff", "#46d9ff"), 0.6, 2.2)
    + "".join(
        f"<circle cx='{x}' cy='{y}' r='{r}' fill='#7ff7ff' filter='url(%23b)'/>"
        for x, y, r in [(80, 40, 6), (1460, 120, 5), (1180, 610, 4), (300, 760, 4), (1530, 520, 6), (720, 300, 3)]
    ),
    1600,
    900,
    "xMidYMid slice",
    BLUR("b", 3),
)
NEBULA_DUST = svg(
    stars(44, 420, 1600, 900, ("#ffffff", "#b8fbff"), 0.4, 1.3, 1.0), 1600, 900, "xMidYMid slice"
)


def particle_plane(seed, n, w, h, top, colors):
    """Bidang partikel bercahaya dengan kesan kedalaman: makin ke bawah makin besar."""
    rr = random.Random(seed)
    out = []
    for _ in range(n):
        t = rr.random() ** 1.6
        y = top + t * (h - top) + rr.uniform(-12, 12)
        r = 0.6 + t * 3.4 * rr.uniform(0.6, 1.2)
        out.append(
            f"<circle cx='{rr.uniform(0, w):.0f}' cy='{y:.0f}' r='{r:.1f}' fill='{rr.choice(colors)}' "
            f"fill-opacity='{rr.uniform(0.35, 1):.2f}'/>"
        )
    return "".join(out)


COSMIC_SMOKE = svg(
    "<g filter='url(%23s)'>"
    "<ellipse cx='1450' cy='150' rx='330' ry='210' fill='#19e3f0' fill-opacity='0.55'/>"
    "<ellipse cx='1530' cy='190' rx='120' ry='90' fill='#9ffcff' fill-opacity='0.8'/>"
    "<ellipse cx='1050' cy='330' rx='420' ry='170' fill='#0f8fa6' fill-opacity='0.4'/>"
    "<ellipse cx='620' cy='300' rx='260' ry='120' fill='#1f7fae' fill-opacity='0.35'/>"
    "<ellipse cx='250' cy='170' rx='300' ry='150' fill='#185a8c' fill-opacity='0.35'/>"
    "<ellipse cx='1250' cy='560' rx='380' ry='110' fill='#0b6f86' fill-opacity='0.3'/>"
    "<ellipse cx='900' cy='40' rx='260' ry='90' fill='#11a5b5' fill-opacity='0.35'/>"
    "</g>",
    1600,
    900,
    "xMidYMid slice",
    BLUR("s", 70),
)
COSMIC_PLANE = svg(
    particle_plane(71, 1100, 1600, 900, 450, ("#ffffff", "#bff9ff", "#5fe4ff"))
    + stars(73, 220, 1600, 900, ("#ffffff", "#9ff3ff", "#3fc4ff"), 0.4, 1.4, 0.55),
    1600,
    900,
    "xMidYMid slice",
)
COSMIC_BOKEH = svg(
    "".join(
        f"<circle cx='{x}' cy='{y}' r='{r}' fill='{c}' filter='url(%23k)'/>"
        for x, y, r, c in [
            (60, 40, 8, "#6ff8ff"), (430, 40, 5, "#43c8ff"), (1210, 40, 5, "#6ff8ff"), (1470, 120, 7, "#9ffcff"),
            (1380, 460, 6, "#43dfff"), (640, 330, 4, "#6ff8ff"), (230, 520, 4, "#2fb7ff"), (1180, 650, 5, "#6ff8ff"),
            (760, 820, 6, "#e6ffff"), (260, 850, 5, "#9ffcff"), (1500, 800, 7, "#43dfff"), (980, 560, 3, "#6ff8ff"),
        ]
    ),
    1600,
    900,
    "xMidYMid slice",
    BLUR("k", 2.5),
)

GREEN_TOP = svg(line_waves(34, 1000, 600, 420, -20, 1020, 360, 90, 260, "#d6e6c4", 0.45), 1000, 600, "xMaxYMin meet")
GREEN_BOTTOM = svg(line_waves(30, 1000, 600, -20, 300, 360, 620, -40, 220, "#d6e6c4", 0.4), 1000, 600, "xMinYMax meet")

TEAL_RIBBON = svg(
    ribbon(14, 160, 150, 520, 95, -38, "#ffffff", 0.85, 1.6) + ribbon(14, 1450, 760, 560, 90, -22, "#ffffff", 0.8, 1.6, 1.3),
    1600,
    900,
    "xMidYMid slice",
)

DOVE_SCENE = svg(
    # sinar lembut dan bintik cahaya di sekitar merpati
    "<ellipse cx='1260' cy='760' rx='300' ry='130' fill='#ffd8f0' fill-opacity='.55' filter='url(%23s)'/>"
    + stars(7, 40, 300, 200, ("#ffffff",), 1, 3).replace("<circle cx='", "<circle transform='translate(1140 520)' cx='")
    + dove(1250, 660, 1.5, "#ffffff")
    # salib bercahaya di kiri
    + "<g filter='url(%23g)' fill='#ffffff'><rect x='212' y='560' width='26' height='330' rx='6'/>"
    "<rect x='140' y='630' width='170' height='24' rx='6' transform='rotate(12 225 642)'/></g>"
    "<g fill='#ffffff'><rect x='218' y='566' width='14' height='320' rx='5'/>"
    "<rect x='146' y='636' width='158' height='12' rx='5' transform='rotate(12 225 642)'/></g>",
    1600,
    900,
    "xMidYMax slice",
    BLUR("s", 40) + BLUR("g", 12),
)

PURPLE_NATIVITY = svg(
    stars(31, 220, 1600, 900, ("#ffffff", "#e9d8ff"), 0.5, 2.0, 0.7)
    # pancaran bintang besar
    + "<circle cx='1000' cy='150' r='160' fill='#ffffff' fill-opacity='.22' filter='url(%23s)'/>"
    + "".join(
        f"<path d='M1000 150L{1000 + 620 * math.cos(math.radians(a)):.0f} {150 + 620 * math.sin(math.radians(a)):.0f}' "
        f"stroke='#ffffff' stroke-opacity='{op}' stroke-width='{sw}'/>"
        for a, op, sw in [(0, 0.5, 3), (180, 0.5, 3), (90, 0.4, 3), (270, 0.4, 2), (35, 0.25, 2), (145, 0.25, 2), (60, 0.2, 1.5), (120, 0.2, 1.5), (-30, 0.2, 1.5), (210, 0.2, 1.5)]
    )
    + star4(1000, 150, 70, "#ffffff", 0.09)
    + "<circle cx='1000' cy='150' r='14' fill='#ffffff'/>"
    # bukit dan kandang
    + "<path d='M0 760C220 700 420 690 640 730S1080 700 1600 690L1600 900L0 900Z' fill='#3b1d63' fill-opacity='.9'/>"
    + "<path d='M0 820C300 780 520 790 760 810S1240 760 1600 740L1600 900L0 900Z' fill='#1a0b30'/>"
    + stable(1300, 800, 1.3, "#1a0b30")
    + figure(1160, 806, 1.25, "#1a0b30", staff=True)
    + figure(1215, 804, 1.2, "#1a0b30")
    + figure(1270, 800, 0.8, "#1a0b30", kneel=True)
    + figure(1395, 800, 1.25, "#1a0b30")
    + figure(1450, 798, 1.2, "#1a0b30", staff=True),
    1600,
    900,
    "xMidYMax slice",
    BLUR("s", 40),
)

MAGI_NIGHT = svg(
    stars(55, 160, 1600, 900, ("#ffffff", "#cfe6ff"), 0.6, 2.4, 0.75)
    + "<circle cx='1300' cy='170' r='120' fill='#9fd0ff' fill-opacity='.35' filter='url(%23s)'/>"
    + star4(1300, 170, 110, "#e8f4ff", 0.06)
    + star4(1300, 170, 60, "#ffffff", 0.1)
    + "<g transform='rotate(45 1300 170)'>" + star4(1300, 170, 40, "#ffffff", 0.12) + "</g>"
    # kota kecil dan bukit pasir
    + "".join(f"<rect x='{1180 + i * 24}' y='{820 - h}' width='20' height='{h}' fill='#123a7a' fill-opacity='.7'/>" for i, h in enumerate([18, 30, 22, 40, 26, 34, 20, 28]))
    + "<path d='M0 820C250 760 430 770 640 800S1100 830 1600 790L1600 900L0 900Z' fill='#06204d'/>"
    + camel(120, 790, 0.9, "#041733")
    + camel(250, 812, 0.78, "#041733")
    + camel(360, 828, 0.62, "#041733"),
    1600,
    900,
    "xMidYMax slice",
    BLUR("s", 30),
)

SUNRISE = svg(
    stars(71, 500, 1600, 900, ("#ffffff", "#ffe9d2"), 0.4, 1.6, 0.8)
    + "".join(
        f"<path d='M1180 700L{1180 + 1400 * math.cos(math.radians(a - 1.4)):.0f} {700 + 1400 * math.sin(math.radians(a - 1.4)):.0f}"
        f"L{1180 + 1400 * math.cos(math.radians(a + 1.4)):.0f} {700 + 1400 * math.sin(math.radians(a + 1.4)):.0f}Z' fill='#ffffff' fill-opacity='.16'/>"
        for a in range(185, 356, 13)
    )
    + "<circle cx='1180' cy='700' r='190' fill='#fff6e0' fill-opacity='.85' filter='url(%23s)'/>"
    + "<path d='M0 810C300 770 600 790 900 800S1400 770 1600 760L1600 900L0 900Z' fill='#2a1408'/>"
    + stable(1180, 800, 1.2, "#2a1408")
    + figure(1100, 804, 1.1, "#2a1408", kneel=True)
    + figure(1260, 802, 1.15, "#2a1408")
    + figure(1330, 800, 1.1, "#2a1408", staff=True)
    + palm(1480, 800, 1.4, "#2a1408")
    + "".join(figure(640 + i * 70, 808 - i * 2, 1.0 + 0.05 * (i % 2), "#2a1408", staff=i % 2 == 0) for i in range(5))
    + camel(260, 806, 0.85, "#2a1408")
    + camel(400, 808, 0.8, "#2a1408")
    + camel(530, 808, 0.75, "#2a1408"),
    1600,
    900,
    "xMidYMax slice",
    BLUR("s", 60),
)

MUSIC = svg(
    # sinar dari kiri atas
    "".join(
        f"<path d='M120 -40L{120 + 900 * math.cos(math.radians(a - 3)):.0f} {-40 + 900 * math.sin(math.radians(a - 3)):.0f}"
        f"L{120 + 900 * math.cos(math.radians(a + 3)):.0f} {-40 + 900 * math.sin(math.radians(a + 3)):.0f}Z' fill='#ffffff' fill-opacity='.07'/>"
        for a in (30, 48, 66, 84)
    )
    + "<g filter='url(%23g)' fill='#ffffff'><rect x='186' y='80' width='34' height='360' rx='6'/><rect x='110' y='170' width='186' height='30' rx='6'/></g>"
    + "<g fill='#ffffff'><rect x='194' y='88' width='18' height='344' rx='5'/><rect x='118' y='178' width='170' height='14' rx='5'/></g>"
    + staff_lines(720, 380, "#ffffff", 0.55)
    + note(250, 420, 1.1, "#ffffff")
    + note(340, 330, 0.95, "#ffffff", 0)
    + note(430, 300, 1.05, "#ffffff")
    + note(520, 360, 0.9, "#ffffff", 0)
    + note(600, 250, 0.8, "#ffffff")
    + note(160, 580, 0.9, "#ffffff")
    + note(410, 520, 0.75, "#ffffff", 0),
    1600,
    900,
    "xMinYMid slice",
    BLUR("g", 14),
)

TORN = svg(
    "<g filter='url(#c)'>"
    + puffs(5, 1600, 300, 6, "#ffffff", (220, 380), 60, 0.55)
    + puffs(8, 1600, 640, 7, "#ffffff", (260, 440), 50, 0.7)
    + "</g>"
    + torn_edge(13, 1600, 120, 18, 60, "#5b6b2c")
    + grass(17, 1600, 900, 800, "#4f7a2a", "#6f9b38"),
    1600,
    900,
    "xMidYMid slice",
    BLUR("c", 6),
)

GOSPEL = svg(
    "<g filter='url(#c)'>" + puffs(23, 1600, 850, 9, "#ffffff", (240, 420), 30, 0.95) + "</g>"
    + "<ellipse cx='1340' cy='850' rx='200' ry='60' fill='#9aa6b4'/><ellipse cx='1320' cy='830' rx='170' ry='44' fill='#c3ccd6'/>"
    + "<rect x='1318' y='380' width='40' height='460' fill='#7a4a28'/><rect x='1210' y='466' width='256' height='36' fill='#7a4a28'/>"
    + "<rect x='1318' y='380' width='10' height='460' fill='#a46a3f'/><rect x='1210' y='466' width='256' height='9' fill='#a46a3f'/>"
    + "<path d='M1340 470C1366 492 1392 526 1384 586C1376 552 1358 526 1332 510C1340 492 1337 480 1340 470Z' fill='#e8c6a8'/>"
    + grass(29, 1600, 900, 875, "#3f8a2e", "#58a83c"),
    1600,
    900,
    "xMidYMax slice",
    BLUR("c", 5),
)

SKY_CROSS = svg(
    "<g filter='url(#c)'>"
    + puffs(43, 1600, 800, 8, "#eef6ff", (200, 340), 30, 0.85)
    + puffs(41, 1600, 880, 9, "#ffffff", (260, 460), 20, 1.0)
    + "</g>"
    + "<path d='M-20 900C40 780 160 690 260 700S420 800 470 900Z' fill='#3e7d2d'/>"
    + "<path d='M-20 900C60 800 150 740 240 744S360 820 400 900Z' fill='#56a03b'/>"
    + "<rect x='190' y='430' width='34' height='290' fill='#4a5058'/><rect x='130' y='500' width='154' height='30' fill='#4a5058'/>"
    + "<rect x='170' y='700' width='74' height='30' fill='#5c636b'/>",
    1600,
    900,
    "xMidYMax slice",
    BLUR("c", 5),
)


CSS = f"""/*
 * Tema Galeri Latar (14 tema). JANGAN diedit langsung: dibuat oleh
 * scripts/gen-themes-galeri.py. Gambar adalah CSS/SVG buatan sendiri.
 * Animasi hanya berjalan bila slide punya [data-motion] dan memakai jeda
 * var(--md). Durasi membagi 3600 detik. Daftar tema ada di src/lib/themes.ts.
 */

.slide[data-group="galeri"] {{
  --md: 0s;
  --slide-bg: var(--t-bg);
  --slide-font: var(--t-font, "Montserrat", "Segoe UI", sans-serif);
  --slide-title-font: var(--t-title-font, "Montserrat", "Segoe UI", sans-serif);
  --slide-title-weight: var(--t-title-weight, 800);
  --slide-shadow: 0 0.04em 0.18em rgb(0 0 0 / 0.55), 0 0 0.6em rgb(0 0 0 / 0.25);
}}
.slide[data-group="galeri"] .slide__decor::before,
.slide[data-group="galeri"] .slide__decor::after,
.slide[data-group="galeri"] .slide__decor i {{
  inset: 0;
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center bottom;
}}
.slide[data-group="galeri"][data-layout="content"] .slide__decor {{
  opacity: var(--t-content, 0.75);
}}
.slide[data-motion][data-group="galeri"] .slide__decor i {{
  will-change: transform, opacity;
}}

/* 1. Bokeh Malam ------------------------------------------------------- */
.slide[data-theme="bokeh-malam"] {{
  --t-bg: radial-gradient(ellipse 80% 70% at 60% 40%, #3a0b3e 0%, #14041a 70%, #07020a 100%);
  --slide-text: #ffffff;
  --slide-heading: #ffb3e6;
  --slide-people: #ffe08a;
  --slide-caption: #f2d4ec;
  --slide-accent: #ff8fd6;
  --t-content: 0.9;
}}
.slide[data-theme="bokeh-malam"] .slide__decor i:nth-child(1) {{
  inset: -8%;
  background-image: {BOKEH_A};
  filter: blur(0.7cqh);
}}
.slide[data-theme="bokeh-malam"] .slide__decor i:nth-child(2) {{
  inset: -8%;
  background-image: {BOKEH_B};
  filter: blur(0.25cqh);
}}
.slide[data-motion][data-theme="bokeh-malam"] .slide__decor i:nth-child(1) {{
  animation: gal-float-a 40s ease-in-out var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="bokeh-malam"] .slide__decor i:nth-child(2) {{
  animation: gal-float-b 24s ease-in-out var(--md) infinite alternate;
}}

/* 2. Nebula Toska ------------------------------------------------------ */
.slide[data-theme="nebula-toska"] {{
  --t-bg: radial-gradient(ellipse 40% 35% at 92% 18%, rgb(70 255 255 / 0.65), transparent 70%),
    radial-gradient(ellipse 55% 40% at 70% 30%, rgb(20 170 190 / 0.45), transparent 70%),
    radial-gradient(ellipse 45% 35% at 25% 40%, rgb(30 110 150 / 0.4), transparent 70%),
    radial-gradient(ellipse 70% 40% at 50% 70%, rgb(10 80 110 / 0.35), transparent 70%),
    linear-gradient(180deg, #021821 0%, #032532 60%, #020f16 100%);
  --slide-text: #ffffff;
  --slide-heading: #8ff6ff;
  --slide-people: #ffe08a;
  --slide-caption: #c9f3fa;
  --slide-accent: #5fe8ff;
  --t-content: 0.9;
}}
.slide[data-theme="nebula-toska"] .slide__decor i:nth-child(1) {{
  background-image: {NEBULA_DOTS};
}}
.slide[data-theme="nebula-toska"] .slide__decor i:nth-child(2) {{
  background-image: {NEBULA_DUST};
  opacity: 0.7;
}}
.slide[data-motion][data-theme="nebula-toska"] .slide__decor i:nth-child(1) {{
  animation: gal-drift 60s linear var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="nebula-toska"] .slide__decor i:nth-child(2) {{
  animation: gal-twinkle 6s ease-in-out var(--md) infinite alternate;
}}

/* 3. Garis Hijau ------------------------------------------------------- */
.slide[data-theme="garis-hijau"] {{
  --t-bg: radial-gradient(ellipse 70% 60% at 50% 45%, #0d6a52 0%, #0a5844 70%, #084a39 100%);
  --slide-text: #ffffff;
  --slide-heading: #e7f1c8;
  --slide-people: #ffe08a;
  --slide-caption: #d6e9dc;
  --slide-accent: #cfe3a8;
  --t-font: "Poppins", "Segoe UI", sans-serif;
  --t-title-font: "Playfair Display", Georgia, serif;
  --t-title-weight: 700;
}}
.slide[data-theme="garis-hijau"] .slide__decor::before {{
  left: auto;
  width: 62%;
  height: 72%;
  background-image: {GREEN_TOP};
  background-size: contain;
  background-position: right top;
}}
.slide[data-theme="garis-hijau"] .slide__decor::after {{
  top: auto;
  right: auto;
  width: 40%;
  height: 60%;
  background-image: {GREEN_BOTTOM};
  background-size: contain;
  background-position: left bottom;
}}

/* 4. Garis Samudra ----------------------------------------------------- */
.slide[data-theme="garis-samudra"] {{
  --t-bg: linear-gradient(90deg, #0b4562 0%, #146c88 45%, #1f9bb8 100%);
  --slide-text: #ffffff;
  --slide-heading: #d3f6ff;
  --slide-people: #ffe08a;
  --slide-caption: #d9f1f8;
  --slide-accent: #bff0ff;
  --t-font: "Outfit", "Segoe UI", sans-serif;
  --t-title-font: "Outfit", "Segoe UI", sans-serif;
  --t-title-weight: 700;
}}
.slide[data-theme="garis-samudra"] .slide__decor::before {{
  background-image: {TEAL_RIBBON};
}}

/* 5. Salib & Merpati --------------------------------------------------- */
.slide[data-theme="salib-merpati"] {{
  --t-bg: radial-gradient(ellipse 60% 30% at 70% 92%, rgb(255 210 235 / 0.5), transparent 70%),
    linear-gradient(180deg, #c8cff0 0%, #8b95d6 32%, #4553ad 62%, #24308a 100%);
  --slide-text: #ffffff;
  --slide-heading: #fff3c4;
  --slide-people: #ffe08a;
  --slide-caption: #eef0ff;
  --slide-accent: #ffffff;
  --slide-title-color: #ffffff;
  --t-title-font: "DM Serif Display", Georgia, serif;
  --t-title-weight: 400;
  --slide-shadow: 0 0.04em 0.2em rgb(20 25 90 / 0.75), 0 0 0.8em rgb(20 25 90 / 0.35);
}}
.slide[data-theme="salib-merpati"] .slide__decor::before {{
  background-image: {DOVE_SCENE};
}}

/* 6. Bintang Betlehem (ungu) ------------------------------------------- */
.slide[data-theme="bintang-ungu"] {{
  --t-bg: linear-gradient(180deg, #24094f 0%, #4a1f8f 45%, #8457d1 78%, #a27ae0 100%);
  --slide-text: #ffffff;
  --slide-heading: #ffe9a8;
  --slide-people: #ffe08a;
  --slide-caption: #eadcff;
  --slide-accent: #fff1c2;
  --t-title-font: "Playfair Display", Georgia, serif;
  --t-title-weight: 700;
}}
.slide[data-theme="bintang-ungu"] .slide__decor::before {{
  background-image: {PURPLE_NATIVITY};
}}

/* 7. Malam Majus ------------------------------------------------------- */
.slide[data-theme="malam-majus"] {{
  --t-bg: radial-gradient(ellipse 45% 40% at 82% 20%, rgb(120 190 255 / 0.4), transparent 70%),
    linear-gradient(180deg, #06204f 0%, #0b3b84 55%, #1a63b8 85%, #2a7bd0 100%);
  --slide-text: #ffffff;
  --slide-heading: #cfe8ff;
  --slide-people: #ffe08a;
  --slide-caption: #d4e6ff;
  --slide-accent: #e8f4ff;
  --t-title-font: "Lora", Georgia, serif;
  --t-title-weight: 700;
}}
.slide[data-theme="malam-majus"] .slide__decor::before {{
  background-image: {MAGI_NIGHT};
}}
.slide[data-motion][data-theme="malam-majus"] .slide__decor::after {{
  background: radial-gradient(circle at 81% 19%, rgb(255 255 255 / 0.5), transparent 9%);
  animation: gal-twinkle 5s ease-in-out var(--md) infinite alternate;
}}

/* 8. Fajar Natal ------------------------------------------------------- */
.slide[data-theme="fajar-natal"] {{
  --t-bg: radial-gradient(ellipse 60% 50% at 74% 78%, rgb(255 236 200 / 0.9), transparent 70%),
    linear-gradient(180deg, #3d4f9c 0%, #6f66a8 30%, #c48aa0 58%, #f0b48a 80%, #f59b5c 100%);
  --slide-text: #ffffff;
  --slide-heading: #fff1c9;
  --slide-people: #ffe08a;
  --slide-caption: #fff0e2;
  --slide-accent: #ffe3b0;
  --t-title-font: "Playfair Display", Georgia, serif;
  --t-title-weight: 700;
  --slide-shadow: 0 0.04em 0.2em rgb(60 20 40 / 0.7), 0 0 0.8em rgb(60 20 40 / 0.35);
}}
.slide[data-theme="fajar-natal"] .slide__decor::before {{
  background-image: {SUNRISE};
}}

/* 9. Nada Pujian ------------------------------------------------------- */
.slide[data-theme="nada-pujian"] {{
  --t-bg: radial-gradient(ellipse 50% 60% at 10% 10%, rgb(255 255 255 / 0.35), transparent 70%),
    linear-gradient(120deg, #2f6fd6 0%, #3d7fe0 45%, #5c97ea 100%);
  --slide-text: #ffffff;
  --slide-heading: #fff6c9;
  --slide-people: #ffe08a;
  --slide-caption: #e6f0ff;
  --slide-accent: #ffffff;
  --t-font: "Poppins", "Segoe UI", sans-serif;
  --t-title-font: "Poppins", "Segoe UI", sans-serif;
  --t-title-weight: 700;
  --slide-shadow: 0 0.04em 0.18em rgb(10 30 90 / 0.6), 0 0 0.6em rgb(10 30 90 / 0.3);
}}
.slide[data-theme="nada-pujian"] .slide__decor::before {{
  background-image: {MUSIC};
  background-position: left center;
}}
.slide[data-theme="nada-pujian"]:is([data-layout="cover"], [data-layout="closing"]) .slide__cover {{
  margin-left: 22cqw;
}}

/* 10. Kertas Sobek ----------------------------------------------------- */
.slide[data-theme="kertas-sobek"] {{
  --t-bg: linear-gradient(180deg, #3f86c6 0%, #6aa8dc 50%, #9cc8ea 80%, #b9dbf2 100%);
  --slide-text: #fffaf0;
  --slide-heading: #fff1c4;
  --slide-people: #ffe08a;
  --slide-caption: #fff8ea;
  --slide-accent: #fff1c4;
  --slide-title-color: #fff4dc;
  --t-title-font: "Kaushan Script", "Segoe Script", cursive;
  --t-title-weight: 400;
  --slide-shadow: 0 0.04em 0.2em rgb(20 50 90 / 0.75), 0 0 0.8em rgb(20 50 90 / 0.4);
}}
.slide[data-theme="kertas-sobek"] .slide__decor::before {{
  background-image: {TORN};
}}
.slide[data-theme="kertas-sobek"] .slide__subtitle {{
  font-family: "Montserrat", "Segoe UI", sans-serif;
  font-weight: 800;
}}

/* 11. Langit Injil ----------------------------------------------------- */
.slide[data-theme="langit-injil"] {{
  --t-bg: linear-gradient(180deg, #0f4fb3 0%, #2c7be0 45%, #79b7f2 80%, #bfe0fb 100%);
  --slide-text: #ffffff;
  --slide-heading: #ffffff;
  --slide-people: #ffe08a;
  --slide-caption: #eaf4ff;
  --slide-accent: #ffffff;
  --t-title-font: "Bebas Neue", "Impact", sans-serif;
  --t-title-weight: 400;
  --slide-shadow: 0 0.04em 0.2em rgb(5 30 90 / 0.7), 0 0 0.8em rgb(5 30 90 / 0.35);
}}
.slide[data-theme="langit-injil"] .slide__decor::before {{
  background-image: {GOSPEL};
}}
.slide[data-theme="langit-injil"] .slide__title {{
  font-size: 1.45em;
  letter-spacing: 0.02em;
  background: linear-gradient(180deg, #ffffff 0%, #e4f3ff 50%, #9fd2ff 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 0.03em 0.02em rgb(0 25 90 / 0.85)) drop-shadow(0 0 0.25em rgb(0 25 90 / 0.4));
}}

/* 12. Salib di Atas Awan ----------------------------------------------- */
.slide[data-theme="salib-awan"] {{
  --t-bg: radial-gradient(ellipse 40% 40% at 95% 0%, rgb(255 255 255 / 0.55), transparent 70%),
    linear-gradient(180deg, #1666c9 0%, #3a8ee6 50%, #7fc0f5 85%, #a9d6fa 100%);
  --slide-text: #ffffff;
  --slide-heading: #ffffff;
  --slide-people: #ffe08a;
  --slide-caption: #eaf5ff;
  --slide-accent: #ffffff;
  --t-title-font: "Lora", Georgia, serif;
  --t-title-weight: 700;
  --slide-shadow: 0 0.04em 0.2em rgb(5 40 100 / 0.65), 0 0 0.8em rgb(5 40 100 / 0.3);
}}
.slide[data-theme="salib-awan"] .slide__decor::before {{
  background-image: {SKY_CROSS};
}}

/* Tanggal sampul di atas awan putih: pakai biru tua agar tetap terbaca. */
.slide:is([data-theme="langit-injil"], [data-theme="salib-awan"])[data-layout="cover"] .slide__caption {{
  color: #0d3f86;
  text-shadow: 0 0 0.6em rgb(255 255 255 / 0.9);
  font-weight: 700;
}}

/* 14. Bokeh Magenta ---------------------------------------------------- */
.slide[data-theme="bokeh-magenta"] {{
  --t-bg: radial-gradient(ellipse 55% 50% at 65% 45%, rgb(120 20 110 / 0.45), transparent 75%),
    radial-gradient(ellipse 50% 45% at 25% 60%, rgb(80 20 120 / 0.35), transparent 75%), #050208;
  --slide-text: #ffffff;
  --slide-heading: #ffb8ec;
  --slide-people: #ffe08a;
  --slide-caption: #f5d6f0;
  --slide-accent: #ff7fd8;
  --t-content: 0.85;
}}
.slide[data-theme="bokeh-magenta"] .slide__decor i:nth-child(1) {{
  inset: -8%;
  background-image: {MAGENTA_FAR};
  filter: blur(1.1cqh);
}}
.slide[data-theme="bokeh-magenta"] .slide__decor i:nth-child(2) {{
  inset: -8%;
  background-image: {MAGENTA_NEAR};
  filter: blur(0.3cqh);
}}
.slide[data-motion][data-theme="bokeh-magenta"] .slide__decor i:nth-child(1) {{
  animation: gal-float-b 36s ease-in-out var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="bokeh-magenta"] .slide__decor i:nth-child(2) {{
  animation: gal-float-a 22s ease-in-out var(--md) infinite alternate;
}}

/* 13. Partikel Kosmik ------------------------------------------------- */
.slide[data-theme="partikel-kosmik"] {{
  --t-bg: radial-gradient(ellipse 60% 45% at 50% 75%, rgb(10 60 90 / 0.45), transparent 70%),
    linear-gradient(180deg, #031422 0%, #041a2c 55%, #02101b 100%);
  --t-font: "Montserrat", "Segoe UI", sans-serif;
  --slide-text: #ffffff;
  --slide-heading: #7ff3ff;
  --slide-people: #ffe08a;
  --slide-caption: #c4f1fb;
  --slide-accent: #4fe3ff;
  --t-content: 0.9;
}}
.slide[data-theme="partikel-kosmik"] .slide__decor::before {{
  background-image: {COSMIC_SMOKE};
}}
.slide[data-theme="partikel-kosmik"] .slide__decor i:nth-child(1) {{
  background-image: {COSMIC_PLANE};
}}
.slide[data-theme="partikel-kosmik"] .slide__decor i:nth-child(2) {{
  background-image: {COSMIC_BOKEH};
}}
.slide[data-motion][data-theme="partikel-kosmik"] .slide__decor::before {{
  animation: gal-glow 9s ease-in-out var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="partikel-kosmik"] .slide__decor i:nth-child(1) {{
  animation: gal-drift 50s linear var(--md) infinite alternate;
}}
.slide[data-motion][data-theme="partikel-kosmik"] .slide__decor i:nth-child(2) {{
  animation: gal-float-a 24s ease-in-out var(--md) infinite alternate;
}}
@keyframes gal-glow {{
  from {{ opacity: 0.75; }}
  to {{ opacity: 1; }}
}}

@keyframes gal-float-a {{
  to {{ transform: translate3d(4cqw, -3cqh, 0) scale(1.06); }}
}}
@keyframes gal-float-b {{
  to {{ transform: translate3d(-5cqw, 4cqh, 0) scale(0.96); }}
}}
@keyframes gal-drift {{
  to {{ transform: translate3d(-3cqw, 1.5cqh, 0) scale(1.04); }}
}}
@keyframes gal-twinkle {{
  from {{ opacity: 0.35; }}
  to {{ opacity: 1; }}
}}
"""

with open(out_path, "w") as f:
    f.write(CSS)
print("wrote", out_path, len(CSS))
