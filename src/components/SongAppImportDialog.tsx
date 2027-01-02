import { useEffect, useMemo, useState } from "react";
import { api, type ForeignLibrary } from "../lib/api";
import { open as openDialog } from "../lib/dialog";
import { matchesWords } from "../lib/filter";
import { t } from "../lib/i18n";
import type { SongImportReport } from "../lib/types";
import { Modal } from "./Modal";

interface Props {
  /** File yang sudah dipilih (dijatuhkan ke jendela). */
  initialPaths?: string[] | null;
  /** `source` = nama kelompok lagu di pustaka. */
  onImported: (source: string, added: number) => void;
  onClose: () => void;
}

/** Lagu dikirim bertahap supaya pustaka besar tetap menampilkan kemajuan. */
const BATCH = 500;
/** Daftar di layar dibatasi; semua lagu terpilih tetap diimpor. */
const SHOWN = 400;

/** Impor pustaka lagu dari EasyWorship atau OpenLP. */
export function SongAppImportDialog({ initialPaths, onImported, onClose }: Props) {
  const [library, setLibrary] = useState<ForeignLibrary | null>(null);
  const [off, setOff] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Omit<SongImportReport, "ids"> | null>(null);

  const load = async (paths: string[]) => {
    setBusy(true);
    setError(null);
    setReport(null);
    setLibrary(null);
    setOff(new Set());
    setProgress(t("Membaca lagu…"));
    try {
      const found = await api.readSongLibrary(paths);
      setLibrary(found);
      if (found.songs.length === 0) setError(t("Tidak ada lagu berlirik di file ini."));
    } catch (e) {
      setError(String(e));
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };
  const choose = async () => {
    const picked = await openDialog({
      title: t("Pilih database lagu EasyWorship atau OpenLP"),
      multiple: true,
      filters: [{ name: t("Lagu EasyWorship / OpenLP"), extensions: ["db", "mb", "sqlite", "xml"] }],
    }).catch((e) => setError(String(e)));
    if (picked?.length) await load(picked);
  };
  useEffect(() => {
    if (initialPaths?.length) void load(initialPaths);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPaths]);

  const songs = library?.songs ?? [];
  const matches = useMemo(
    () => songs.map((song, index) => ({ song, index })).filter(({ song }) => matchesWords(query, song.title, song.book, song.number, song.author)),
    [songs, query],
  );
  const count = songs.length - off.size;
  const setMatches = (on: boolean) =>
    setOff((cur) => {
      const next = new Set(cur);
      for (const { index } of matches) {
        if (on) next.delete(index);
        else next.add(index);
      }
      return next;
    });

  const save = async () => {
    if (!library) return;
    const source = library.app;
    const chosen = songs.filter((_, i) => !off.has(i)).map((s) => ({ ...s, source }));
    setBusy(true);
    setError(null);
    const total = { added: 0, skipped: 0 };
    try {
      for (let i = 0; i < chosen.length; i += BATCH) {
        setProgress(t("Menyimpan {n} dari {total} lagu…", { n: Math.min(i + BATCH, chosen.length), total: chosen.length }));
        const r = await api.importSongs(chosen.slice(i, i + BATCH));
        total.added += r.added;
        total.skipped += r.skipped;
      }
      setReport(total);
    } catch (e) {
      setError(String(e));
    } finally {
      setProgress(null);
      setBusy(false);
      if (total.added) onImported(source, total.added);
    }
  };

  return (
    <Modal
      title={t("Import lagu dari EasyWorship / OpenLP")}
      onClose={onClose}
      className="songbook-import"
      footer={
        <>
          <span className="spacer" />
          {report ? (
            <button type="button" className="primary" onClick={onClose}>
              {t("Selesai")}
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose}>
                {t("Batal")}
              </button>
              <button type="button" className="primary" disabled={busy || count === 0} onClick={() => void save()}>
                {count ? t("Simpan {n} lagu ke pustaka", { n: count }) : t("Simpan ke pustaka")}
              </button>
            </>
          )}
        </>
      }
    >
      {!library && (
        <div className="song-app-guide">
          <section>
            <h3>EasyWorship</h3>
            <p>
              {t("Pilih")} <b>Songs.db</b> {t("(versi 6 dan 7: SongWords.db harus ada di folder yang sama; versi 2009: Songs.MB). Biasanya di:")}
            </p>
            <code>C:\Users\Public\Documents\Softouch\EasyWorship\Default\v6.1\Databases\Data</code>
          </section>
          <section>
            <h3>OpenLP</h3>
            <p>
              {t("Pilih")} <b>songs.sqlite</b>{t(", atau file ekspor OpenLyrics (.xml, boleh banyak sekaligus). Biasanya di:")}
            </p>
            <code>%APPDATA%\OpenLP\data\songs</code>
          </section>
        </div>
      )}
      <div className="row">
        <button type="button" onClick={() => void choose()} disabled={busy}>
          {t("Pilih file…")}
        </button>
        <span className="muted">{t("File asli hanya dibaca, tidak diubah.")}</span>
      </div>
      {progress && <p className="muted">{progress}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {report && (
        <p className="notice-inline" role="status">
          {t("{n} lagu baru disimpan.", { n: report.added })} {report.skipped > 0 && t("{n} lagu sudah ada, tidak ditambahkan.", { n: report.skipped })}
        </p>
      )}
      {songs.length > 0 && !report && (
        <>
          <h3>
            {library!.app} · {t("{n} dari {total} lagu dipilih", { n: count, total: songs.length })}
          </h3>
          {library!.empty > 0 && <p className="hint">{t("{n} lagu tanpa judul atau lirik dilewati.", { n: library!.empty })}</p>}
          <div className="row">
            <input type="search" className="search" value={query} placeholder={t("Cari di daftar ini")} aria-label={t("Cari di daftar ini")} onChange={(e) => setQuery(e.target.value)} />
            <button type="button" onClick={() => setMatches(true)}>
              {t("Pilih semua")}
            </button>
            <button type="button" onClick={() => setMatches(false)}>
              {t("Kosongkan pilihan")}
            </button>
          </div>
          <ul className="songbook-list song-app-list">
            {matches.slice(0, SHOWN).map(({ song, index }) => (
              <li key={index}>
                <label>
                  <input
                    type="checkbox"
                    checked={!off.has(index)}
                    onChange={() =>
                      setOff((cur) => {
                        const next = new Set(cur);
                        if (!next.delete(index)) next.add(index);
                        return next;
                      })
                    }
                  />
                  {song.book && (
                    <span className="song-item__code">
                      {song.book} {song.number}
                    </span>
                  )}
                  <span>{song.title}</span>
                  {song.author && <span className="muted">· {song.author}</span>}
                </label>
              </li>
            ))}
          </ul>
          {matches.length > SHOWN && <p className="hint">{t("Menampilkan {n} dari {total}. Ketik untuk mencari yang lain.", { n: SHOWN, total: matches.length })}</p>}
        </>
      )}
    </Modal>
  );
}
