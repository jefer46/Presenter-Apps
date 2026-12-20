import { useEffect, useRef, useState } from "react";
import { t } from "../lib/i18n";
import type { ServiceSummary } from "../lib/types";

interface Props {
  /** Ibadah yang terbuka sebagai tab, berurutan. */
  tabs: ServiceSummary[];
  activeId: number | null;
  /** Ibadah asal slide yang sedang tampil di proyektor. */
  liveId: number | null;
  /** Ibadah tersimpan yang belum dibuka, untuk menu tab baru. */
  closed: ServiceSummary[];
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
  /** Tab baru langsung dibuat (ibadah kosong). */
  onNew: () => void;
  /** Impor Word atau PowerPoint sebagai tab baru. */
  onImport: () => void;
  /** Membuka pustaka tata ibadah. */
  onLibrary: () => void;
  /** Klik dua kali pada tab: ubah nama dan tanggal. */
  onRename: (id: number) => void;
}

function shortDate(date: string | null): string {
  if (!date) return "";
  const [, m, d] = date.split("-");
  return d && m ? `${Number(d)}/${Number(m)}` : date;
}

/** Lembar kerja: beberapa ibadah terbuka bersamaan, seperti tab di peramban. */
export function WorkTabs({ tabs, activeId, liveId, closed, onSelect, onClose, onNew, onImport, onLibrary, onRename }: Props) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const pick = (action: () => void) => () => {
    setMenu(false);
    action();
  };

  return (
    <nav className="worktabs" aria-label={t("Lembar kerja")}>
      <div className="worktabs__list" role="tablist">
        {tabs.map((s) => (
          <div
            key={s.id}
            role="tab"
            tabIndex={0}
            aria-selected={s.id === activeId}
            className={`worktab${s.id === activeId ? " is-active" : ""}`}
            title={s.date ? `${s.title} · ${s.date}` : s.title}
            onClick={() => onSelect(s.id)}
            onDoubleClick={() => onRename(s.id)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(s.id)}
            onAuxClick={(e) => e.button === 1 && onClose(s.id)}
          >
            {s.id === liveId && <span className="worktab__live" title={t("Sedang tampil di proyektor")} />}
            <span className="worktab__title">{s.title || t("(tanpa judul)")}</span>
            {s.date && <span className="worktab__date">{shortDate(s.date)}</span>}
            <button
              type="button"
              className="worktab__close"
              aria-label={t("Tutup tab {name}", { name: s.title })}
              title={t("Tutup tab (Ctrl+W)")}
              onClick={(e) => {
                e.stopPropagation();
                onClose(s.id);
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="worktabs__add" ref={menuRef}>
        <button type="button" className="worktabs__plus" title={t("Tab baru (Ctrl+T)")} aria-label={t("Tab baru")} onClick={onNew}>
          +
        </button>
        <button
          type="button"
          className="worktabs__more"
          title={t("Import atau buka ibadah tersimpan")}
          aria-label={t("Import atau buka ibadah tersimpan")}
          aria-expanded={menu}
          onClick={() => setMenu((v) => !v)}
        >
          ▾
        </button>
        {menu && (
          <div className="worktabs__menu" role="menu">
            <button type="button" role="menuitem" onClick={pick(onNew)}>
              {t("Tab baru (ibadah kosong)")}
            </button>
            <button type="button" role="menuitem" onClick={pick(onImport)}>
              {t("Import (Word / PowerPoint)…")}
            </button>
            <button type="button" role="menuitem" onClick={pick(onLibrary)}>
              {t("Pustaka tata ibadah… (Ctrl+L)")}
            </button>
            {closed.length > 0 && <div className="worktabs__sep">{t("Buka ibadah tersimpan")}</div>}
            <div className="worktabs__saved">
              {closed.map((s) => (
                <button key={s.id} type="button" role="menuitem" onClick={pick(() => onSelect(s.id))}>
                  <span>{s.title || t("(tanpa judul)")}</span>
                  {s.date && <span className="muted">{s.date}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
