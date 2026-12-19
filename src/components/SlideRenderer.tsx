import type { LiveMode, SlideLayout } from "../lib/types";
import { parseCoverText, themeById } from "../lib/themes";

interface Props {
  text?: string;
  caption?: string | null;
  mode?: LiveMode;
  /** Id tema; tanpa nilai = tema bawaan. */
  theme?: string | null;
  /** Bagian template: sampul, isi (bawaan), atau penutup. */
  layout?: SlideLayout | null;
}

/** Penanda pembicara di liturgi berbalas: "P: …", "J: …", "P+J: …". */
const ROLE = /^(P\s*\+\s*J|P|J|Pnt|Pemimpin|Jemaat|Semua)\s*:\s*(.*)$/i;
const PEOPLE = /^(J|Jemaat|P\s*\+\s*J|Semua)$/i;

/** Lebar slide 16:9 dalam cqh. */
const SLIDE_WIDTH = 177.8;

interface Line {
  text: string;
  role?: string;
  people?: boolean;
  heading?: boolean;
}

function parseLine(raw: string): Line {
  if (raw.startsWith("# ")) return { text: raw.slice(2), heading: true };
  const m = ROLE.exec(raw);
  if (m) {
    const role = m[1].replace(/\s+/g, "").toUpperCase();
    return { text: m[2], role, people: PEOPLE.test(m[1]) };
  }
  return { text: raw };
}

/**
 * Mencari ukuran huruf terbesar (dalam cqh) agar semua baris, termasuk yang
 * membungkus, muat di area isi (88% lebar slide).
 */
function fitSize(lines: Line[], availableHeight: number, charWidth: number): number {
  const usableWidth = 0.88 * SLIDE_WIDTH;
  for (let size = 9; size > 2; size -= 0.25) {
    const charsPerRow = usableWidth / (charWidth * size);
    let height = 0;
    for (const line of lines) {
      const scale = line.heading ? 1.2 : 1;
      const length = line.text.length + (line.role ? 4 : 0);
      height += Math.max(1, Math.ceil((length * scale) / charsPerRow)) * 1.25 * size * scale;
    }
    if (height <= availableHeight) return size;
  }
  return 2;
}

/**
 * Ukuran judul sampul: sebesar mungkin, maksimal 3 baris. Tinggi yang
 * tersedia dikurangi baris label dan subjudul agar tidak menabrak tanggal.
 */
function fitTitle(title: string, charWidth: number, width: number, otherLines: number): number {
  const budget = Math.max(18, 42 - 6.5 * otherLines);
  for (let size = 15; size > 4; size -= 0.5) {
    const rows = Math.max(1, Math.ceil((title.length * charWidth * size) / width));
    if (rows <= 3 && rows * 1.1 * size <= budget) return size;
  }
  return 4;
}

function ContentText({ text, caption, charWidth }: { text: string; caption?: string | null; charWidth: number }) {
  const lines = text.split("\n").map(parseLine);
  const size = fitSize(lines, caption ? 68 : 78, charWidth);
  return (
    <div className="slide__text" style={{ fontSize: `${size.toFixed(2)}cqh` }}>
      {lines.map((line, i) => (
        <div
          key={i}
          className={line.heading ? "slide__heading" : line.people ? "slide__line slide__line--people" : "slide__line"}
        >
          {line.role && <span className="slide__role">{line.role}</span>}
          {line.text}
        </div>
      ))}
    </div>
  );
}

function CoverText({ text, charWidth, width }: { text: string; charWidth: number; width: number }) {
  const { kicker, title, subtitle } = parseCoverText(text);
  const size = fitTitle(title, charWidth, (width / 100) * SLIDE_WIDTH, kicker.length + subtitle.length);
  const subtitleSize = Math.min(4.6, 16 / Math.max(subtitle.length, 1));
  return (
    <div className="slide__cover">
      {kicker.map((k, i) => (
        <div key={i} className="slide__kicker">
          {k}
        </div>
      ))}
      <div className="slide__title" style={{ fontSize: `${size.toFixed(2)}cqh` }}>
        {title}
      </div>
      {subtitle.map((s, i) => (
        <div key={i} className="slide__subtitle" style={{ fontSize: `${subtitleSize.toFixed(2)}cqh` }}>
          {s}
        </div>
      ))}
    </div>
  );
}

/**
 * Satu komponen untuk semua tampilan slide: proyektor, pratinjau, dan
 * thumbnail. Ukuran huruf memakai satuan container (cqh) sehingga tata
 * letaknya identik di layar sebesar apa pun.
 */
export function SlideRenderer({ text = "", caption, mode = "normal", theme, layout }: Props) {
  const t = themeById(theme);
  const kind: SlideLayout = layout ?? "content";
  const showText = mode === "normal" && text.trim() !== "";

  return (
    <div
      className={`slide slide--${mode}`}
      data-theme={mode === "black" ? undefined : t.id}
      data-layout={kind}
      data-tone={t.tone}
    >
      {mode !== "black" && (
        <div className="slide__decor" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
      {showText &&
        (kind === "content" ? (
          <ContentText text={text} caption={caption} charWidth={t.charWidth} />
        ) : (
          <CoverText text={text} charWidth={t.titleCharWidth} width={t.coverWidth} />
        ))}
      {mode === "normal" && caption && <div className="slide__caption">{caption}</div>}
    </div>
  );
}
