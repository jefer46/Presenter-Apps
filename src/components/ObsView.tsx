import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { obsContent, type ObsContent, type ObsLook } from "../lib/obs";
import { resolveDesign, roleVars } from "../lib/slideDesign";
import type { LiveState } from "../lib/types";
import { RichText } from "./RichText";

/** Tinggi terbesar kotak teks, bagian dari tinggi layar. */
const MAX_HEIGHT = 0.42;

/**
 * Pita teks untuk live streaming. Dipakai halaman OBS dan pratinjau di
 * Pengaturan; ukurannya mengikuti wadahnya.
 */
export function ObsView({ live, look, font }: { live: LiveState; look: ObsLook; font?: string }) {
  const content = obsContent(live, look);
  // Isi terakhir tetap terpasang selama memudar keluar.
  const [last, setLast] = useState<ObsContent | null>(content);
  const key = content ? JSON.stringify(content) : null;
  const lastKey = last ? JSON.stringify(last) : null;
  if (key && key !== lastKey) setLast(content);
  const shown = content ?? last;
  const shownKey = key ?? lastKey;

  const stage = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      if (!stage.current || !box.current) return;
      const h = stage.current.clientHeight;
      if (!h) return;
      let size = (h * look.size) / 100;
      const min = h * 0.018;
      box.current.style.fontSize = `${size}px`;
      while (size > min && box.current.offsetHeight > h * MAX_HEIGHT) {
        size = Math.max(min, size * 0.94);
        box.current.style.fontSize = `${size}px`;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    if (stage.current) observer.observe(stage.current);
    let alive = true;
    void document.fonts?.ready.then(() => alive && fit());
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [shownKey, look, font]);

  const vars = {
    ...roleVars(resolveDesign(live.slide?.style, live.slide?.layer).roles),
    "--obs-box": `color-mix(in srgb, ${look.boxColor} ${look.boxOpacity}%, transparent)`,
    "--obs-text": look.textColor,
    "--obs-accent": look.accentColor,
    "--obs-margin": `${look.margin}cqh`,
    ...(font ? { fontFamily: font } : {}),
  } as CSSProperties;

  return (
    <div ref={stage} className={`obs obs--${look.style} obs--${look.position} obs--${look.align}`} style={vars}>
      {shown && (
        <div ref={box} className={content ? "obs__box" : "obs__box is-hidden"}>
          <div key={shownKey} className="obs__content">
            {shown.title && <div className="obs__title">{shown.title}</div>}
            {shown.lines.map((l, i) => (
              <div key={i} className={l.heading ? "obs__line obs__line--heading" : "obs__line"}>
                {l.role && <span className={`stage__role slide__role--${l.role.kind}`}>{l.role.sign}</span>}
                <RichText text={l.text} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
