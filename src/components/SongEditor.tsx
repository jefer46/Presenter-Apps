import { useEffect, useMemo, useRef, useState } from "react";
import { buildSlides, unknownSequenceKeys } from "../lib/lyrics";
import type { Song, SongInput } from "../lib/types";
import { ArrangementEditor } from "./ArrangementEditor";
import { FormatToolbar, handleFormatKey } from "./FormatToolbar";
import { t } from "../lib/i18n";

interface Props {
  song: Song | null; // null = lagu baru
  maxLines: number;
  onSave: (input: SongInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onClose: () => void;
}

function toForm(song: Song | null): SongInput {
  return {
    id: song?.id,
    title: song?.title ?? "",
    book: song?.book ?? "",
    number: song?.number ?? "",
    author: song?.author ?? "",
    lyrics: song?.lyrics ?? "[V1]\n\n[C]\n",
    sequence: song?.sequence ?? "",
  };
}

export function SongEditor({ song, maxLines, onSave, onDelete, onClose }: Props) {
  const initial = useMemo(() => toForm(song), [song]);
  const [form, setForm] = useState<SongInput>(initial);
  const [saving, setSaving] = useState(false);
  const lyricsRef = useRef<HTMLTextAreaElement>(null);
  const setLyrics = (lyrics: string) => setForm((f) => ({ ...f, lyrics }));
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"delete" | "discard" | null>(null);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const slideCount = buildSlides(form.lyrics, form.sequence, maxLines).length;
  const unknown = unknownSequenceKeys(form.lyrics, form.sequence);

  const set = (field: keyof SongInput) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(form);
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const requestClose = () => (dirty ? setConfirm("discard") : onClose());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      } else if (e.key === "Escape") {
        requestClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <form
        className="modal editor"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <header className="panel__header">
          <h2 id="editor-title">{song ? t("Ubah Lagu") : t("Lagu Baru")}</h2>
        </header>

        <div className="editor__grid">
          <label className="field field--wide">
            {t("Judul")}
            <input value={form.title} onChange={set("title")} autoFocus required />
          </label>
          <label className="field">
            {t("Buku")}
            <input value={form.book ?? ""} onChange={set("book")} placeholder="KJ, PKJ, NKB…" />
          </label>
          <label className="field">
            {t("Nomor")}
            <input value={form.number ?? ""} onChange={set("number")} />
          </label>
          <label className="field field--wide">
            {t("Pencipta / sumber")}
            <input value={form.author ?? ""} onChange={set("author")} />
          </label>
          <div className="field field--full">
            {t("Urutan tampil (opsional)")}
            <ArrangementEditor
              lyrics={form.lyrics}
              sequence={form.sequence ?? ""}
              onChange={(sequence) => setForm((f) => ({ ...f, sequence }))}
            />
            <input value={form.sequence ?? ""} onChange={set("sequence")} placeholder="V1 C V2 C B C" />
            {unknown.length > 0 && (
              <small className="warn">{t("Tidak ada di lirik: {keys}", { keys: unknown.join(", ") })}</small>
            )}
          </div>
          <div className="field field--full">
            <span>{t("Lirik")}</span>
            <FormatToolbar target={lyricsRef} onChange={setLyrics} />
            <textarea ref={lyricsRef} aria-label={t("Lirik")} value={form.lyrics} onChange={set("lyrics")} onKeyDown={(e) => handleFormatKey(e, setLyrics)} rows={16} spellCheck={false} />
            <small>
              {t("Tulis penanda bagian seperti")} <code>[V1]</code>, <code>[C]</code>, <code>[B]</code>{t(". Baris kosong memisahkan slide. Jumlah slide:")} <strong>{slideCount}</strong>
            </small>
          </div>
        </div>

        {error && <p className="error">{error}</p>}

        <footer className="editor__footer">
          {confirm === "delete" && song ? (
            <>
              <span className="warn">{t("Hapus lagu ini secara permanen?")}</span>
              <button type="button" className="danger" onClick={() => void onDelete(song.id)}>
                {t("Ya, hapus")}
              </button>
              <button type="button" onClick={() => setConfirm(null)}>
                {t("Tidak")}
              </button>
            </>
          ) : confirm === "discard" ? (
            <>
              <span className="warn">{t("Perubahan belum disimpan.")}</span>
              <button type="button" className="danger" onClick={onClose}>
                {t("Buang perubahan")}
              </button>
              <button type="button" onClick={() => setConfirm(null)}>
                {t("Kembali mengedit")}
              </button>
            </>
          ) : (
            <>
              {song && (
                <button type="button" className="danger" onClick={() => setConfirm("delete")}>
                  {t("Hapus")}
                </button>
              )}
              <span className="spacer" />
              <button type="button" onClick={requestClose}>
                {t("Batal")}
              </button>
              <button type="submit" className="primary" disabled={saving}>
                {saving ? t("Menyimpan…") : t("Simpan (Ctrl+S)")}
              </button>
            </>
          )}
        </footer>
      </form>
    </div>
  );
}
