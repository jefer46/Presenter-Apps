import type { LiveMode } from "../lib/types";

interface Props {
  text?: string;
  mode?: LiveMode;
}

/**
 * Satu komponen untuk semua tampilan slide: proyektor, pratinjau, dan
 * thumbnail. Ukuran huruf memakai satuan container (cqh) sehingga tata
 * letaknya identik di layar sebesar apa pun.
 */
export function SlideRenderer({ text = "", mode = "normal" }: Props) {
  const lines = text ? text.split("\n") : [];
  const longest = Math.max(1, ...lines.map((l) => l.length));
  // Batas: tinggi (jumlah baris), lebar (baris terpanjang), dan ukuran maksimum.
  const size = Math.min(9, 68 / Math.max(lines.length, 1), 290 / longest);

  return (
    <div className={`slide slide--${mode}`}>
      {mode === "normal" && lines.length > 0 && (
        <div className="slide__text" style={{ fontSize: `${size.toFixed(2)}cqh` }}>
          {lines.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}
