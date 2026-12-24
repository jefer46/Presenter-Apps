import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { getLyricLines } from "../lib/deck";
import { t } from "../lib/i18n";
import { buildSlides, pickSongParts, songParts } from "../lib/lyrics";
import type { SongPick } from "./AddSongDialog";
import { SongPartPicker } from "./SongPartPicker";
import { LYRICS_SOURCE, lyricsToSong, normalize, searchLyricsOnline, type OnlineSong } from "../lib/lyricsOnline";
import type { SongInput, SongSummary } from "../lib/types";
import { Modal } from "./Modal";
import { songCode } from "./SongLibrary";

interface Props {
  initialQuery: string;
  /** Nama ibadah yang terbuka, untuk tombol "pilih & tambahkan". */
  serviceTitle: string | null;
  /** `pick`: bait terpilih untuk butir ibadah (null = lagu utuh); lagu di pustaka tetap utuh. */
  onPick: (song: SongInput, addToService: boolean, pick: SongPick) => Promise<void>;
  onPickLocal: (id: number, addToService: boolean) => void;
  /** Dibuka dari "+ Lagu": tombol utama langsung menambahkan ke ibadah. */
  addMode?: boolean;
  onClose: () => void;
}

type Status = { kind: "idle" } | { kind: "loading" } | { kind: "done"; query: string } | { kind: "error"; message: string };

function highlight(text: string, query: string) {
  const wanted = new Set(normalize(query).split(" ").filter((w) => w.length > 1));
  return text.split(/(\s+)/).map((part, i) =>
    wanted.has(normalize(part)) ? <mark key={i}>{part}</mark> : <span key={i}>{part}</span>,
  );
}

/** Cari lirik di internet: hasil langsung tampil, pilih untuk memuat ke slide dan menyimpannya. */
export function LyricsSearchDialog({ initialQuery, serviceTitle, onPick, onPickLocal, addMode, onClose }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [results, setResults] = useState<OnlineSong[]>([]);
  const [local, setLocal] = useState<SongSummary[]>([]);
  const [selected, setSelected] = useState(0);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const search = async (q = query) => {
    const text = q.trim();
    if (text.length < 2) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setStatus({ kind: "loading" });
    api.searchSongs(text).then((songs) => !controller.signal.aborted && setLocal(songs.slice(0, 4))).catch(() => setLocal([]));
    try {
      const found = await searchLyricsOnline(text, controller.signal);
      if (controller.signal.aborted) return;
      setResults(found);
      setSelected(0);
      setStatus({ kind: "done", query: text });
    } catch (e) {
      if (controller.signal.aborted) return;
      setResults([]);
      setStatus({
        kind: "error",
        message: t("Tidak dapat terhubung ke {source}. Periksa koneksi internet lalu coba lagi. ({error})", {
          source: LYRICS_SOURCE,
          error: e instanceof Error ? e.message : String(e),
        }),
      });
    }
  };

  useEffect(() => {
    if (initialQuery.trim().length >= 2) void search(initialQuery);
    return () => abort.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = results[selected];
  useEffect(() => setTitle(current?.title ?? ""), [current]);
  const formatted = useMemo(() => (current ? lyricsToSong(current.lyrics) : null), [current]);
  const parts = useMemo(() => (formatted ? songParts(formatted.lyrics, formatted.sequence) : []), [formatted]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  useEffect(() => setPicked(new Set()), [formatted]);
  const slideCount = useMemo(
    () => (formatted ? buildSlides(formatted.lyrics, formatted.sequence, getLyricLines()).length : 0),
    [formatted],
  );

  const pick = async (addToService: boolean) => {
    if (!current || !formatted || !title.trim()) return;
    setSaving(true);
    try {
      await onPick(
        { title: title.trim(), author: current.artist || null, lyrics: formatted.lyrics, sequence: formatted.sequence },
        addToService,
        addToService ? pickSongParts(parts, picked, true) : null,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t("Cari lirik di internet")}
      onClose={onClose}
      className="lyrics-search"
      footer={
        <>
          <span className="muted lyrics-search__note">
            {t("Sumber: {source} (lirik sumbangan komunitas). Pastikan gereja berizin menayangkan lirik berhak cipta, mis. lisensi CCLI.", {
              source: LYRICS_SOURCE,
            })}
          </span>
          {addMode ? (
            <button type="button" className="primary" disabled={!current || saving} onClick={() => void pick(true)}>
              {saving
                ? t("Menyimpan…")
                : picked.size > 0
                  ? t("Tambahkan {n} bait ke ibadah", { n: picked.size })
                  : t("Pilih & tambahkan ke ibadah")}
            </button>
          ) : (
            <>
              {serviceTitle && (
                <button type="button" disabled={!current || saving} onClick={() => void pick(true)}>
                  {picked.size > 0 ? t("Tambahkan {n} bait ke ibadah", { n: picked.size }) : t("Pilih & tambahkan ke ibadah")}
                </button>
              )}
              <button type="button" className="primary" disabled={!current || saving} onClick={() => void pick(false)}>
                {saving ? t("Menyimpan…") : t("Pilih")}
              </button>
            </>
          )}
        </>
      }
    >
      <form
        className="row lyrics-search__bar"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input
          className="search"
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Judul lagu, penyanyi, atau sepenggal lirik")}
        />
        <button type="submit" className="primary" disabled={status.kind === "loading" || query.trim().length < 2}>
          {status.kind === "loading" ? t("Mencari…") : t("Cari")}
        </button>
      </form>

      <div className="lyrics-search__body">
        <div className="lyrics-search__results">
          {local.length > 0 && (
            <section>
              <h4>{t("Sudah ada di pustaka")}</h4>
              {local.map((s) => (
                <div key={s.id} className="lyrics-hit lyrics-hit--local">
                  <span className="lyrics-hit__title">
                    {s.title} {songCode(s) && <span className="muted">{songCode(s)}</span>}
                  </span>
                  <span className="lyrics-hit__actions">
                    {!addMode && (
                      <button type="button" onClick={() => onPickLocal(s.id, false)}>
                        {t("Tampilkan")}
                      </button>
                    )}
                    {serviceTitle && (
                      <button type="button" onClick={() => onPickLocal(s.id, true)}>
                        {t("+ ke Ibadah")}
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </section>
          )}
          {status.kind === "loading" && <p className="muted">{t("Mencari di internet…")}</p>}
          {status.kind === "error" && <p className="error-text">{status.message}</p>}
          {status.kind === "done" && results.length === 0 && (
            <p className="muted">{t("Tidak ada lirik untuk “{q}”. Coba judul lagu atau nama penyanyinya.", { q: status.query })}</p>
          )}
          {results.length > 0 && (
            <section>
              <h4>{t("Hasil internet ({n})", { n: results.length })}</h4>
              <ul className="lyrics-hits" role="listbox" aria-label={t("Hasil pencarian lirik")}>
                {results.map((r, i) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={i === selected}
                      className={`lyrics-hit${i === selected ? " is-selected" : ""}`}
                      onClick={() => setSelected(i)}
                      onDoubleClick={() => void pick(!!addMode)}
                    >
                      <span className="lyrics-hit__title">{r.title}</span>
                      <span className="lyrics-hit__artist">{r.artist}</span>
                      <span className="lyrics-hit__snippet">{highlight(r.snippet, status.kind === "done" ? status.query : query)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {status.kind === "idle" && results.length === 0 && local.length === 0 && (
            <p className="muted">{t("Ketik judul lagu, nama penyanyi, atau sepenggal lirik lalu tekan Enter.")}</p>
          )}
        </div>

        <div className="lyrics-search__preview">
          {current && formatted ? (
            <>
              <label className="field">
                {t("Judul di pustaka")}
                <input value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <p className="muted">
                {[current.artist, current.album].filter(Boolean).join(" · ")} ·{" "}
                {t("{n} slide", { n: slideCount })}
                {formatted.sequence && ` · ${t("urutan")} ${formatted.sequence}`}
              </p>
              <SongPartPicker parts={parts} selected={picked} onChange={setPicked} />
            </>
          ) : (
            <p className="muted lyrics-search__empty">{t("Pilih hasil untuk melihat liriknya.")}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
