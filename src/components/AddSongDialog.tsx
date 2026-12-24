import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { pickSongParts, songParts, type SongPart } from "../lib/lyrics";
import type { SongSummary } from "../lib/types";
import { Icon } from "./Icon";
import { Modal } from "./Modal";
import { songCode } from "./SongLibrary";
import { SongPartPicker } from "./SongPartPicker";

/** Bait yang dipilih untuk ditambahkan; null = lagu utuh. */
export type SongPick = { sequence: string | null; body: string } | null;

interface Props {
  /** Daftar lagu pustaka (dipakai saat kotak cari masih kosong). */
  songs: SongSummary[];
  onAdd: (song: SongSummary, pick: SongPick) => void;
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

  // Bait lagu terpilih (dimuat dari database) untuk dipilih dengan Ctrl+klik.
  const [parts, setParts] = useState<{ id: number; parts: SongPart[] } | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  useEffect(() => {
    setPicked(new Set());
    if (!current) {
      setParts(null);
      return;
    }
    let alive = true;
    api
      .getSong(current.id)
      .then((song) => alive && setParts(song ? { id: song.id, parts: songParts(song.lyrics, song.sequence) } : null))
      .catch(() => alive && setParts(null));
    return () => {
      alive = false;
    };
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownParts = parts && parts.id === current?.id ? parts.parts : [];
  const pick = useMemo(() => pickSongParts(shownParts, picked), [shownParts, picked]);
  const add = (song: SongSummary | undefined) => song && onAdd(song, song.id === current?.id ? pick : null);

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
          <button type="button" className="primary" disabled={!current} onClick={() => add(current)}>
            {picked.size > 0 ? t("Tambahkan {n} bait", { n: picked.size }) : t("Tambahkan")}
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
            add(current);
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
        <div className="add-song__body">
        <ul className="add-song__list" role="listbox" aria-label={t("Daftar lagu")}>
          {list.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === selected}
                className={i === selected ? "is-selected" : undefined}
                onClick={() => setSelected(i)}
                onDoubleClick={() => add(s)}
              >
                {songCode(s) && <span className="add-song__code">{songCode(s)}</span>}
                <span className="add-song__title">{s.title}</span>
              </button>
            </li>
          ))}
        </ul>
          <div className="add-song__parts">
            {shownParts.length > 0 ? (
              <SongPartPicker parts={shownParts} selected={picked} onChange={setPicked} onConfirm={() => add(current)} />
            ) : (
              <p className="muted">{t("Pilih lagu untuk melihat baitnya.")}</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
