import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import { api } from "../lib/api";
import { PdfCopyForbiddenError, readPdfLines } from "../lib/pdf";
import { parseSongbook, type BookSong } from "../lib/songbook";
import type { SongImportReport } from "../lib/types";
import { Modal } from "./Modal";

interface Props {
  onImported: () => void;
  onClose: () => void;
}

/**
 * Impor buku lagu dari PDF (mis. NNBT). Hanya nomor, judul, dan lirik yang
 * disimpan; lagu yang sudah ada di pustaka tidak ditambahkan lagi.
 */
export function SongbookImportDialog({ onImported, onClose }: Props) {
  const [file, setFile] = useState<string | null>(null);
  const [songs, setSongs] = useState<BookSong[] | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SongImportReport | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    const path = await openDialog({
      title: "Pilih PDF buku lagu",
      multiple: false,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (typeof path !== "string") return;
    setFile(path.split(/[\\/]/).pop() ?? path);
    setSongs(null);
    setReport(null);
    setError(null);
    setBusy(true);
    try {
      const data = await api.readDocument(path);
      const lines = await readPdfLines(data, (n, total) => setProgress(`Membaca halaman ${n} dari ${total}…`));
      const found = parseSongbook(lines);
      if (found.length === 0) {
        setError(
          'Tidak ada lagu yang dikenali. Setiap lagu harus diawali nomor buku, mis. "NNBT 1 JUDUL LAGU" atau "KJ 10 JUDUL".',
        );
      }
      setSongs(found);
    } catch (e) {
      setError(e instanceof PdfCopyForbiddenError ? e.message : `PDF tidak dapat dibaca: ${String(e)}`);
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };

  const save = async () => {
    if (!songs?.length) return;
    setBusy(true);
    try {
      const result = await api.importSongs(
        songs.map((s) => ({ title: s.title, book: s.book, number: s.number, lyrics: s.lyrics, sequence: s.sequence })),
      );
      setReport(result);
      onImported();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const books = songs ? [...new Set(songs.map((s) => s.book))].join(", ") : "";

  return (
    <Modal
      title="Impor buku lagu (PDF)"
      onClose={onClose}
      className="songbook-import"
      footer={
        <>
          <span className="spacer" />
          {report ? (
            <button type="button" className="primary" onClick={onClose}>
              Selesai
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose}>
                Batal
              </button>
              <button type="button" className="primary" disabled={busy || !songs?.length} onClick={() => void save()}>
                Simpan {songs?.length ? `${songs.length} lagu` : ""} ke pustaka
              </button>
            </>
          )}
        </>
      }
    >
      <p className="hint">
        Untuk PDF buku lagu seperti NNBT yang setiap lagunya diawali nomor (mis. <b>NNBT 1 JUDUL</b>). Yang disimpan hanya
        nomor, judul, dan lirik — nama pencipta, aransemen, nada dasar, dan referensi ayat dibuang. Lagu yang sudah ada di
        pustaka (nomor atau judul sama) tidak ditambahkan lagi. File diproses di komputer ini saja.
      </p>
      <div className="row">
        <button type="button" onClick={() => void choose()} disabled={busy}>
          Pilih file PDF…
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
          {report.added} lagu baru disimpan. {report.skipped > 0 && `${report.skipped} lagu sudah ada, tidak ditambahkan.`}
        </p>
      )}
      {songs && songs.length > 0 && !report && (
        <>
          <h3>
            {songs.length} lagu ditemukan ({books})
          </h3>
          <ol className="songbook-list">
            {songs.map((s) => (
              <li key={`${s.book}-${s.number}`}>
                <span className="song-item__code">
                  {s.book} {s.number}
                </span>{" "}
                {s.title} <span className="muted">· {(s.lyrics.match(/^\[/gm) ?? []).length} bagian</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Modal>
  );
}
