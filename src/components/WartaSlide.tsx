import { useState, type ReactNode } from "react";
import type { LiveMode } from "../lib/types";
import { parsePage, type WartaPage } from "../lib/warta";
import { mediaUrl } from "../lib/media";

interface Props {
  text: string;
  mode?: LiveMode;
  animate?: boolean;
  bare?: boolean;
  children?: ReactNode;
}

/** Logo gereja dari pengaturan; bila belum diunggah, lambang bawaan (lingkaran + salib) berwarna desain. */
function Logo({ path }: { path?: string | null }) {
  // File logo hilang (mis. warta dibuka di komputer lain): pakai lambang bawaan.
  const [broken, setBroken] = useState<string | null>(null);
  if (path && broken !== path)
    return <img className="warta__logo" src={mediaUrl(path)} alt="" draggable={false} onError={() => setBroken(path)} />;
  return (
    <svg className="warta__logo warta__logo--emblem" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" strokeWidth="7" />
      <circle cx="50" cy="50" r="34" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.55" />
      <path d="M45 24h10v17h15v10H55v25H45V51H30V41h15z" fill="currentColor" />
    </svg>
  );
}

/** Uang gaya akuntansi: "Rp" rata kiri, angka rata kanan, tanda (2x) sesudah angka.
    `slot`: kolom ini punya tanda, jadi sel tanpa tanda pun diberi ruang yang sama agar angka sejajar. */
function Amount({ text, x, slot }: { text: string; x?: number; slot?: boolean }) {
  const m = /^Rp\s+(.+)$/.exec(text);
  if (!m) return <>{text}</>;
  return (
    <span className="warta__money">
      <span className="warta__rp">Rp</span>
      <span className="warta__amt">
        {m[1]}
        {slot || x ? <span className="warta__xslot">{x ? <span className="warta__times">({x}x)</span> : null}</span> : null}
      </span>
    </span>
  );
}

function Ribbon({ text }: { text: string }) {
  return <div className="warta__ribbon">{text}</div>;
}

function Body({ page }: { page: WartaPage }) {
  if (page.k === "cover") {
    return (
      <div className="warta__cover">
        <Logo path={page.logo} />
        <div className="warta__cover-title">{page.title}</div>
        {page.date && <div className="warta__cover-date">{page.date}</div>}
        {page.church && <div className="warta__cover-church">{page.church}</div>}
      </div>
    );
  }
  if (page.k === "service") {
    return (
      <div className="warta__service">
        <Logo path={page.logo} />
        <Ribbon text={page.name} />
        {page.tile && (
          <div className="warta__tile" aria-hidden="true">
            <span>{page.tile.dow}</span>
            <b>{page.tile.day}</b>
            <span>{page.tile.month}</span>
          </div>
        )}
        <div className="warta__service-body">
          {page.date && <div className="warta__date">{page.date}</div>}
          {page.time && <div className="warta__time">{page.time}</div>}
          {page.note && <div className="warta__note">{page.note}</div>}
          {page.stacked && page.lines[0] ? (
            <div className="warta__places warta__places--stacked">
              <div className="warta__place-label">{page.lines[0].label} :</div>
              <div>
                <span>{page.lines[0].value}</span>
              </div>
            </div>
          ) : page.lines.length > 0 && (
            <div className="warta__places">
              {page.lines.map((l, i) => (
                <div key={i}>
                  {l.label && <>{l.label} : </>}
                  <span>{l.value || "–"}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }
  if (page.k === "announce") {
    return (
      <div className="warta__announce">
        <Ribbon text={page.title} />
        <ul className="warta__points">
          {page.lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="warta__table-page" style={{ fontSize: `${(4.5 * page.shrink).toFixed(2)}cqh` }}>
      <Ribbon text={page.title} />
      <table className="warta__table">
        <thead>
          <tr>
            {page.head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {page.rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, ci) => (
                <td key={ci} className={`warta__td--${page.align[ci] ?? "l"}`}>
                  {c.lines.map((l, li) => (
                    <span key={li} className="warta__line">
                      {/^Rp\s/.test(l) ? (
                        <Amount text={l} x={li === c.lines.length - 1 ? c.x : undefined} slot={page.marks?.[ci]} />
                      ) : (
                        <>
                          {l}
                          {c.x && li === c.lines.length - 1 ? <span className="warta__times">({c.x}x)</span> : null}
                        </>
                      )}
                    </span>
                  ))}
                </td>
              ))}
            </tr>
          ))}
          {page.total && (
            <tr className="warta__total">
              {page.total.map((c, i) => (
                <td key={i} className={`warta__td--${i === 0 ? "l" : page.align[i] ?? "r"}`}>
                  {i > 0 ? <Amount text={c} slot={page.marks?.[i]} /> : c}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
      {page.footnote && <div className="warta__footnote">{page.footnote}</div>}
      {page.page && <div className="warta__page">{page.page}</div>}
    </div>
  );
}

/** Slide Warta Jemaat (tema Pita: hijau, merah, biru langit). */
export function WartaSlide({ text, mode = "normal", animate = false, bare = false, children }: Props) {
  const page = parsePage(text);
  if (mode === "black") return <div className="slide slide--black">{children}</div>;
  const showContent = mode === "normal" && page;
  return (
    <div className="slide warta" data-warta={page?.theme ?? "hijau"} data-bare={bare ? "" : undefined}>
      {!bare && <div className="warta__foot">WARTA JEMAAT</div>}
      {showContent && (
        <div key={animate ? text : undefined} className={animate ? "warta__content slide__fade" : "warta__content"}>
          <Body page={page} />
        </div>
      )}
      {children}
    </div>
  );
}
