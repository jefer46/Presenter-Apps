import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PdfCopyForbiddenError, readPdfLines } from "../lib/pdf";
import { parseSongbook, type BookSong } from "../lib/songbook";
import type { SongImportReport } from "../lib/types";
import { Modal } from "./Modal";
import { t } from "../lib/i18n";

interface Props {
  /** PDF yang sudah dipilih (tombol Import di tab Lagu). */
  initialPath?: string | null;
  /** `source`: nama file, dipakai sebagai tab kelompok lagu di pustaka. */
  onImported: (source: string) => void;
  onClose: () => void;
}

/**
 * Impor buku lagu dari PDF (mis. NNBT). Hanya nomor, judul, dan lirik yang
 * disimpan; lagu yang sudah ada di pustaka tidak ditambahkan lagi.
 */
export function SongbookImportDialog({ initialPath, onImported, onClose }: Props) {
  const [file, setFile] = useState<string | null>(null);
  const [songs, setSongs] = useState<BookSong[] | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SongImportReport | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    const path = await openDialog({
      title: t("Pilih PDF buku lagu"),
      multiple: false,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (typeof path === "string") await load(path);
  };

  useEffect(() => {
    if (initialPath) void load(initialPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  async function load(path: string) {
    setFile(path.split(/[\\/]/).pop() ?? path);
    setSongs(null);
    setReport(null);
    setError(null);
    setBusy(true);
    try {
      const data = await api.readDocument(path);
      const lines = await readPdfLines(data, (n, total) => setProgress(t("Membaca halaman {n} dari {total}…", { n, total })));
      const found = parseSongbook(lines);
      if (found.length === 0) {
        setError(
          t('Tidak ada lagu yang dikenali. Setiap lagu harus diawali nomor buku, mis. "NNBT 1 JUDUL LAGU" atau "KJ 10 JUDUL".'),
        );
      }
      setSongs(found);
    } catch (e) {
      setError(e instanceof PdfCopyForbiddenError ? t(e.message) : t("PDF tidak dapat dibaca: {error}", { error: String(e) }));
    } finally {
      setProgress(null);
      setBusy(false);
    }
  }

  const save = async () => {
    if (!songs?.length) return;
    setBusy(true);
    try {
      const result = await api.importSongs(
        songs.map((s) => ({ title: s.title, book: s.book, number: s.number, lyrics: s.lyrics, sequence: s.sequence, source: file })),
      );
      setReport(result);
      onImported(file ?? "");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const books = songs ? [...new Set(songs.map((s) => s.book))].join(", ") : "";

  return (
    <Modal
      title={t("Impor buku lagu (PDF)")}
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
              <button type="button" className="primary" disabled={busy || !songs?.length} onClick={() => void save()}>
                {songs?.length ? t("Simpan {n} lagu ke pustaka", { n: songs.length }) : t("Simpan ke pustaka")}
              </button>
            </>
          )}
        </>
      }
    >
      <p className="hint">
        {t("Untuk PDF buku lagu seperti NNBT yang setiap lagunya diawali nomor (mis.")} <b>NNBT 1 JUDUL</b>{t("). Yang disimpan hanya nomor, judul, dan lirik — nama pencipta, aransemen, nada dasar, dan referensi ayat dibuang. Lagu yang sudah ada di pustaka (nomor atau judul sama) tidak ditambahkan lagi. File diproses di komputer ini saja.")}
      </p>
      <div className="row">
        <button type="button" onClick={() => void choose()} disabled={busy}>
          {t("Pilih file PDF…")}
        </button>
        {file && <span className="muted">{file}</span>}
      </div>
      {progress && <p className="muted">{progress}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {report && (
        <p className="notice-inline" role="status">
          {t("{n} lagu baru disimpan.", { n: report.added })}{" "}
          {report.skipped > 0 && t("{n} lagu sudah ada, tidak ditambahkan.", { n: report.skipped })}
        </p>
      )}
      {songs && songs.length > 0 && !report && (
        <>
          <h3>
            {t("{n} lagu ditemukan ({books})", { n: songs.length, books })}
          </h3>
          <ol className="songbook-list">
            {songs.map((s) => (
              <li key={`${s.book}-${s.number}`}>
                <span className="song-item__code">
                  {s.book} {s.number}
                </span>{" "}
                {s.title} <span className="muted">· {t("{n} bagian", { n: (s.lyrics.match(/^\[/gm) ?? []).length })}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Modal>
  );
}
