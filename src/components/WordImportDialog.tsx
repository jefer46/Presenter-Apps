import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api } from "../lib/api";
import { getLyricLines, songDisplayTitle } from "../lib/deck";
import { parseLiturgy, type ServiceDraft } from "../lib/liturgy";
import { buildSlides } from "../lib/lyrics";
import type { Service, ServiceItemInput, SongSummary } from "../lib/types";
import { t } from "../lib/i18n";

interface Props {
  /** File .docx yang sudah dipilih (tombol Import); tanpa ini dialog meminta file. */
  initialPath?: string | null;
  /** `songs`: jumlah lagu baru yang masuk pustaka dan yang sudah ada. */
  onImported: (service: Service, songs: { added: number; existing: number } | null) => void;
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

export function WordImportDialog({ initialPath, onImported, onClose }: Props) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [draft, setDraft] = useState<ServiceDraft | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async () => {
    setError(null);
    try {
      const path = await open({
        multiple: false,
        directory: false,
        filters: [{ name: t("Dokumen Word"), extensions: ["docx"] }],
      });
      if (typeof path === "string") await load(path);
    } catch (e) {
      setError(String(e));
    }
  };

  // File yang sudah dipilih lewat tombol Import langsung dibaca.
  useEffect(() => {
    if (initialPath) void load(initialPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  async function load(path: string) {
    setError(null);
    try {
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
  }

  const runImport = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      // Semua lagu yang berlirik dikirim ke pustaka sekaligus; yang sudah ada
      // (KJ/NNBT hasil impor, lagu yang pernah disimpan) dilewati dan dipakai ulang.
      const songIndexes = draft.items.flatMap((item, index) =>
        item.kind === "song" && item.body.trim() ? [index] : [],
      );
      const report = songIndexes.length
        ? await api.importSongs(
            songIndexes.map((index) => {
              const item = draft.items[index];
              return {
                title: songDisplayTitle(item.title),
                book: item.songBook ?? null,
                number: item.songNumber ?? null,
                lyrics: item.body,
                sequence: item.sequence,
                source: fileName,
              };
            }),
          )
        : null;
      const savedId = new Map(songIndexes.map((index, k) => [index, report?.ids[k] || null]));
      const items: ServiceItemInput[] = draft.items.map((item, index) => ({
        kind: item.kind,
        title: item.title,
        subtitle: item.subtitle,
        body: item.body,
        sequence: item.sequence,
        songId: matches[index]?.song?.id ?? savedId.get(index) ?? null,
      }));
      const service = await api.saveService({ title: draft.title, date: draft.date, items, source: fileName });
      onImported(service, report ? { added: report.added, existing: report.skipped } : null);
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  };

  const newSongs = draft
    ? draft.items.filter((i, idx) => i.kind === "song" && i.body.trim() && !matches[idx]?.song).length
    : 0;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="word-title">
      <div className="modal editor word-import">
        <header className="panel__header">
          <h2 id="word-title">{t("Impor tata ibadah dari Word")}</h2>
          {fileName && <span className="muted">{fileName}</span>}
        </header>

        {!draft ? (
          <div className="word-import__empty">
            <p className="muted">
              {t("Pilih file")} <code>.docx</code> {t("tata ibadah. Judul bagian, liturgi P/J, lagu beserta liriknya, dan bacaan Alkitab akan dikenali otomatis. Anda bisa memeriksa hasilnya sebelum disimpan.")}
            </p>
            <button type="button" className="primary" onClick={choose} disabled={busy}>
              {busy ? t("Membaca…") : t("Pilih file Word")}
            </button>
          </div>
        ) : (
          <>
            <div className="editor__grid">
              <label className="field field--full">
                {t("Nama ibadah")}
                <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </label>
              <label className="field">
                {t("Tanggal")}
                <input type="date" value={draft.date ?? ""} onChange={(e) => setDraft({ ...draft, date: e.target.value || null })} />
              </label>
            </div>
            <h3>{t("{n} butir ditemukan", { n: draft.items.length })}</h3>
            <ol className="item-list item-list--preview">
              {draft.items.map((item, i) => {
                const slides = item.kind === "bible" ? null : buildSlides(item.body, item.sequence, getLyricLines()).length;
                const match = matches[i]?.song;
                return (
                  <li key={i} className="item-row">
                    <span className="item-row__main">
                      <span className={`badge badge--${item.kind}`}>{t(KIND_LABEL[item.kind])}</span>
                      <span className="item-row__text">
                        <span className="item-row__title">{item.title}</span>
                        <span className="item-row__sub">
                          {[
                            item.subtitle,
                            slides !== null && (slides === 0 ? t("kosong, isi nanti") : t("{n} slide", { n: slides })),
                            item.kind === "bible" && t("ayat diambil dari Alkitab yang diimpor"),
                            item.kind === "song" && (match ? t("✓ ada di pustaka") : t("lirik dari dokumen")),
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
              <p className="muted">
                {t(
                  "{n} lagu belum ada di pustaka dan akan disimpan otomatis. Lagu yang sudah ada (mis. KJ/NNBT yang sudah diimpor atau lagu yang pernah disimpan) tidak ditambahkan lagi.",
                  { n: newSongs },
                )}
              </p>
            )}
          </>
        )}

        {error && <p className="error">{error}</p>}

        <footer className="editor__footer">
          {draft && (
            <button type="button" onClick={choose} disabled={busy}>
              {t("Pilih file lain")}
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose} disabled={busy && !!draft}>
            {t("Batal")}
          </button>
          {draft && (
            <button type="button" className="primary" onClick={runImport} disabled={busy || !draft.title.trim()}>
              {busy ? t("Menyimpan…") : t("Impor sebagai ibadah")}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
