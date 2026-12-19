import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api } from "../lib/api";
import { MAX_LYRIC_LINES } from "../lib/deck";
import { parseLiturgy, type ServiceDraft } from "../lib/liturgy";
import { buildSlides } from "../lib/lyrics";
import type { Service, ServiceItemInput, SongSummary } from "../lib/types";

interface Props {
  onImported: (service: Service) => void;
  onClose: () => void;
}

interface Match {
  song: SongSummary | null;
}

const KIND_LABEL = { song: "Lagu", text: "Liturgi", bible: "Alkitab" } as const;

/** Mencari lagu di pustaka dengan buku dan nomor yang sama persis. */
async function findLibrarySong(book?: string, number?: string): Promise<SongSummary | null> {
  if (!book || !number) return null;
  const results = await api.searchSongs(`${book}${number}`);
  return (
    results.find((s) => s.book?.toUpperCase().replace(/\.$/, "") === book && s.number?.trim() === number) ?? null
  );
}

export function WordImportDialog({ onImported, onClose }: Props) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [draft, setDraft] = useState<ServiceDraft | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [saveNewSongs, setSaveNewSongs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async () => {
    setError(null);
    try {
      const path = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "Dokumen Word", extensions: ["docx"] }],
      });
      if (typeof path !== "string") return;
      setBusy(true);
      const parsed = parseLiturgy(await api.readDocx(path));
      setFileName(path.split(/[\\/]/).pop() ?? path);
      setMatches(await Promise.all(parsed.items.map(async (i) => ({ song: await findLibrarySong(i.songBook, i.songNumber) }))));
      setDraft(parsed);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const runImport = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const items: ServiceItemInput[] = [];
      for (const [index, item] of draft.items.entries()) {
        let songId = matches[index]?.song?.id ?? null;
        if (item.kind === "song" && !songId && saveNewSongs && item.body.trim()) {
          const saved = await api.saveSong({
            title: item.title,
            book: item.songBook ?? null,
            number: item.songNumber ?? null,
            lyrics: item.body,
            sequence: item.sequence,
          });
          songId = saved.id;
        }
        items.push({
          kind: item.kind,
          title: item.title,
          subtitle: item.subtitle,
          body: item.body,
          sequence: item.sequence,
          songId,
        });
      }
      onImported(await api.saveService({ title: draft.title, date: draft.date, items }));
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  };

  const newSongs = draft ? draft.items.filter((i, idx) => i.kind === "song" && !matches[idx]?.song).length : 0;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="word-title">
      <div className="modal editor word-import">
        <header className="panel__header">
          <h2 id="word-title">Impor tata ibadah dari Word</h2>
          {fileName && <span className="muted">{fileName}</span>}
        </header>

        {!draft ? (
          <div className="word-import__empty">
            <p className="muted">
              Pilih file <code>.docx</code> tata ibadah. Judul bagian, liturgi P/J, lagu beserta liriknya, dan bacaan
              Alkitab akan dikenali otomatis. Anda bisa memeriksa hasilnya sebelum disimpan.
            </p>
            <button type="button" className="primary" onClick={choose} disabled={busy}>
              {busy ? "Membaca…" : "Pilih file Word"}
            </button>
          </div>
        ) : (
          <>
            <div className="editor__grid">
              <label className="field field--full">
                Nama ibadah
                <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </label>
              <label className="field">
                Tanggal
                <input type="date" value={draft.date ?? ""} onChange={(e) => setDraft({ ...draft, date: e.target.value || null })} />
              </label>
            </div>
            <h3>{draft.items.length} butir ditemukan</h3>
            <ol className="item-list item-list--preview">
              {draft.items.map((item, i) => {
                const slides = item.kind === "bible" ? null : buildSlides(item.body, item.sequence, MAX_LYRIC_LINES).length;
                const match = matches[i]?.song;
                return (
                  <li key={i} className="item-row">
                    <span className="item-row__main">
                      <span className={`badge badge--${item.kind}`}>{KIND_LABEL[item.kind]}</span>
                      <span className="item-row__text">
                        <span className="item-row__title">{item.title}</span>
                        <span className="item-row__sub">
                          {[
                            item.subtitle,
                            slides !== null && (slides === 0 ? "kosong, isi nanti" : `${slides} slide`),
                            item.kind === "bible" && "ayat diambil dari Alkitab yang diimpor",
                            item.kind === "song" && (match ? "✓ ada di pustaka" : "lirik dari dokumen"),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
            {newSongs > 0 && (
              <label className="checkbox">
                <input type="checkbox" checked={saveNewSongs} onChange={(e) => setSaveNewSongs(e.target.checked)} />
                Simpan juga {newSongs} lagu yang belum ada ke pustaka lagu (lirik sesuai dokumen; bisa jadi hanya
                bait yang dinyanyikan minggu ini)
              </label>
            )}
          </>
        )}

        {error && <p className="error">{error}</p>}

        <footer className="editor__footer">
          {draft && (
            <button type="button" onClick={choose} disabled={busy}>
              Pilih file lain
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose} disabled={busy && !!draft}>
            Batal
          </button>
          {draft && (
            <button type="button" className="primary" onClick={runImport} disabled={busy || !draft.title.trim()}>
              {busy ? "Menyimpan…" : "Impor sebagai ibadah"}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
