import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { SongSummary } from "../lib/types";
import { Icon } from "./Icon";
import { Modal } from "./Modal";
import { songCode } from "./SongLibrary";

interface Props {
  /** Daftar lagu pustaka (dipakai saat kotak cari masih kosong). */
  songs: SongSummary[];
  onAdd: (song: SongSummary) => void;
  /** Membuka pencarian lirik internet dengan kata kunci yang sudah diketik. */
  onSearchOnline: (query: string) => void;
  /** Menulis lagu sendiri (tanpa internet / lagu belum ada di database). */
  onManual: (title: string) => void;
  onClose: () => void;
}

/** "+ Lagu" di susunan ibadah: cari dari daftar lagu di database, atau langsung dari internet. */
export function AddSongDialog({ songs, onAdd, onSearchOnline, onManual, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<SongSummary[] | null>(null);
  const [selected, setSelected] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setFound(null);
      return;
    }
    const n = ++seq.current;
    const timer = window.setTimeout(() => {
      api
        .searchSongs(q)
        .then((list) => n === seq.current && setFound(list))
        .catch(() => n === seq.current && setFound([]));
    }, 150);
    return () => window.clearTimeout(timer);
  }, [query]);

  const list = (found ?? songs).slice(0, 200);
  useEffect(() => setSelected(0), [found]);
  const current = list[selected];

  return (
    <Modal
      title={t("Tambah lagu ke ibadah")}
      onClose={onClose}
      className="add-song"
      footer={
        <>
          <button type="button" onClick={() => onSearchOnline(query.trim())} title={t("Cari lirik lagu di internet lalu tambahkan ke ibadah")}>
            <Icon name="search" size={14} /> {t("Cari di internet")}
          </button>
          <button type="button" onClick={() => onManual(query.trim())} title={t("Ketik judul dan lirik sendiri, tanpa internet")}>
            <Icon name="edit" size={14} /> {t("Tulis lagu manual")}
          </button>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" disabled={!current} onClick={() => current && onAdd(current)}>
            {t("Tambahkan")}
          </button>
        </>
      }
    >
      <input
        className="search"
        type="search"
        autoFocus
        value={query}
        placeholder={t("Cari judul, nomor (mis. KJ 12), atau sepenggal lirik")}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelected((i) => Math.min(list.length - 1, i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelected((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter" && current) {
            e.preventDefault();
            onAdd(current);
          }
        }}
      />
      <p className="muted add-song__note">
        {found === null
          ? t("Daftar lagu di database ({n}). Ketik untuk mencari; klik dua kali untuk menambahkan.", { n: songs.length })
          : t("{n} lagu cocok di database.", { n: found.length })}
      </p>
      {list.length === 0 ? (
        <div className="add-song__empty">
          <p>{query.trim() ? t("Lagu “{q}” belum ada di database.", { q: query.trim() }) : t("Belum ada lagu di database.")}</p>
          <div className="row">
            <button type="button" className="primary" onClick={() => onManual(query.trim())}>
              <Icon name="edit" size={14} /> {t("Tulis lagu manual")}
            </button>
            <button type="button" onClick={() => onSearchOnline(query.trim())}>
              <Icon name="search" size={14} /> {t("Cari di internet")}
            </button>
          </div>
        </div>
      ) : (
        <ul className="add-song__list" role="listbox" aria-label={t("Daftar lagu")}>
          {list.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === selected}
                className={i === selected ? "is-selected" : undefined}
                onClick={() => setSelected(i)}
                onDoubleClick={() => onAdd(s)}
              >
                {songCode(s) && <span className="add-song__code">{songCode(s)}</span>}
                <span className="add-song__title">{s.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
