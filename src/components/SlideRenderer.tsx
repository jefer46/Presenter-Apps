import type { LiveMode } from "../lib/types";

interface Props {
  text?: string;
  caption?: string | null;
  mode?: LiveMode;
}

/** Penanda pembicara di liturgi berbalas: "P: …", "J: …", "P+J: …". */
const ROLE = /^(P\s*\+\s*J|P|J|Pnt|Pemimpin|Jemaat|Semua)\s*:\s*(.*)$/i;
const PEOPLE = /^(J|Jemaat|P\s*\+\s*J|Semua)$/i;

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
 * membungkus, muat di slide. Lebar slide 16:9 = 177,8cqh; rata-rata lebar
 * huruf ~0,55em.
 */
function fitSize(lines: Line[], availableHeight: number): number {
  const usableWidth = 0.92 * 177.8;
  for (let size = 9; size > 2; size -= 0.25) {
    const charsPerRow = usableWidth / (0.55 * size);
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
 * Satu komponen untuk semua tampilan slide: proyektor, pratinjau, dan
 * thumbnail. Ukuran huruf memakai satuan container (cqh) sehingga tata
 * letaknya identik di layar sebesar apa pun.
 */
export function SlideRenderer({ text = "", caption, mode = "normal" }: Props) {
  const lines = text ? text.split("\n").map(parseLine) : [];
  const size = fitSize(lines, caption ? 70 : 80);

  return (
    <div className={`slide slide--${mode}`}>
      {mode === "normal" && lines.length > 0 && (
        <div className="slide__text" style={{ fontSize: `${size.toFixed(2)}cqh` }}>
          {lines.map((line, i) => (
            <div
              key={i}
              className={
                line.heading ? "slide__heading" : line.people ? "slide__line slide__line--people" : "slide__line"
              }
            >
              {line.role && <span className="slide__role">{line.role}</span>}
              {line.text}
            </div>
          ))}
        </div>
      )}
      {mode === "normal" && caption && <div className="slide__caption">{caption}</div>}
    </div>
  );
}
