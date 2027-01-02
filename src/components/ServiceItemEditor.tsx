import { useEffect, useMemo, useState } from "react";
import type { Deck } from "../lib/deck";
import { DeckPreview } from "./DeckPreview";
import { getLyricLines } from "../lib/deck";
import { buildSlides, unknownSequenceKeys } from "../lib/lyrics";
import { parseReferenceInput } from "../lib/reference";
import { lookupBibleReference, readingTextTemplate, type BibleLookup } from "../lib/service";
import type { Media, ServiceItem, ServiceItemInput, ServiceItemKind } from "../lib/types";
import { BackgroundPicker } from "./BackgroundPicker";
import { SlideStyleFields, cleanStyle } from "./SlideStyleFields";
import { DesignFields } from "./DesignFields";
import { ArrangementEditor } from "./ArrangementEditor";
import { RichTextEditor } from "./RichTextEditor";
import { t } from "../lib/i18n";

interface Props {
  /** Butir yang diubah, atau jenis butir baru. */
  /** Butir yang ada, atau butir baru (boleh dengan isian awal dari template). */
  item: ServiceItem | NewItemTemplate;
  media: Media[];
  onSave: (input: ServiceItemInput) => void;
  onClose: () => void;
  /** Membuat slide dari isian, sama seperti di susunan ibadah (untuk pratinjau langsung). */
  preview?: { deckOf: (input: ServiceItemInput, bibleDeck?: Deck | null) => Deck | null; theme: string; scale: number };
  /** Tombol "Impor Alkitab" bila komputer ini belum punya Alkitab. */
  onImportBible?: () => void;
}

export interface NewItemTemplate {
  kind: ServiceItemKind;
  title?: string;
  subtitle?: string;
  body?: string;
}

const TITLES: Record<ServiceItemKind, string> = { text: "Teks liturgi", song: "Lagu", bible: "Bacaan Alkitab", warta: "Warta Jemaat", media: "Foto/video" };

export function ServiceItemEditor({ item, media, onSave, onClose, preview, onImportBible }: Props) {
  const existing = "id" in item ? item : null;
  const template = "id" in item ? null : item;
  const [form, setForm] = useState<ServiceItemInput>({
    id: existing?.id ?? null,
    kind: item.kind,
    title: existing?.title ?? template?.title ?? "",
    subtitle: existing?.subtitle ?? template?.subtitle ?? "",
    body: existing?.body ?? template?.body ?? (item.kind === "text" ? "# JUDUL BAGIAN\n\nP: \nJ: " : ""),
    songId: existing?.songId ?? null,
    sequence: existing?.sequence ?? "",
    backgroundId: existing?.backgroundId ?? null,
    style: existing?.style ?? null,
  });
  const setBody = (body: string) => setForm((f) => ({ ...f, body }));
  const set = (field: keyof ServiceItemInput) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const linkedSong = existing?.song ?? null;
  const usesLibrary = form.kind === "song" && !form.body.trim() && !!linkedSong;
  const slideCount =
    form.kind === "bible"
      ? null
      : buildSlides(usesLibrary ? linkedSong!.lyrics : form.body, form.sequence || (usesLibrary ? linkedSong!.sequence : null), getLyricLines()).length;
  const reference = form.kind === "bible" ? parseReferenceInput(form.body) : null;
  const unknown = form.kind === "song" && form.body.trim() ? unknownSequenceKeys(form.body, form.sequence) : [];
  const valid = form.title.trim() !== "" && (form.kind !== "bible" || reference?.kind === "reference");

  // Bacaan Alkitab: ayat dicari langsung dari Alkitab di komputer ini setiap kali referensi berubah.
  const [lookup, setLookup] = useState<BibleLookup | null>(null);
  const bibleRef = form.kind === "bible" ? form.body.trim() : "";
  useEffect(() => {
    if (!bibleRef) {
      setLookup(null);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      lookupBibleReference(bibleRef)
        .then((result) => alive && setLookup(result))
        .catch(() => alive && setLookup({ status: "no-bible" }));
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [bibleRef]);

  const deckOf = preview?.deckOf;
  const bibleDeck = lookup?.status === "ok" ? lookup.deck : null;
  const previewDeck = useMemo(
    () => (deckOf ? (form.kind === "bible" ? (bibleDeck ? deckOf(form, bibleDeck) : null) : deckOf(form)) : null),
    [deckOf, form, bibleDeck],
  );

  /** Belum ada Alkitab / ayat tidak ada: ketik ayatnya sendiri sebagai teks liturgi. */
  const typeVersesManually = () =>
    setForm((f) => ({ ...f, kind: "text", subtitle: f.subtitle?.trim() ? f.subtitle : f.body, body: readingTextTemplate(f.body || f.title) }));

  const bibleEmpty =
    form.kind !== "bible" ? undefined : (
      <div className="hint bible-missing">
        {!bibleRef || !lookup ? (
          <p>{t("Tulis referensi, mis. Yohanes 3:16-18.")}</p>
        ) : lookup.status === "no-bible" ? (
          <p>{t("Belum ada Alkitab di komputer ini, jadi ayatnya belum bisa ditampilkan. Impor Alkitab (.ewb) sekali saja, atau ketik ayatnya sendiri.")}</p>
        ) : lookup.status === "invalid" ? (
          <p>{t("Referensi tidak dikenali.")}</p>
        ) : lookup.status === "not-found" ? (
          <p>{t("Ayat ini tidak ditemukan di Alkitab {name}. Periksa referensinya, atau ketik ayatnya sendiri.", { name: lookup.bibleName })}</p>
        ) : null}
        {lookup && (lookup.status === "no-bible" || lookup.status === "not-found") && (
          <div className="row">
            {lookup.status === "no-bible" && onImportBible && (
              <button type="button" className="primary" onClick={onImportBible}>
                {t("Impor Alkitab (.ewb)…")}
              </button>
            )}
            <button type="button" onClick={typeVersesManually}>
              {t("Ketik ayat sendiri")}
            </button>
          </div>
        )}
      </div>
    );

  const save = () => valid && onSave({ ...form, title: form.title.trim() });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="item-editor-title">
      <form
        className={preview ? "modal editor editor--preview" : "modal editor"}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <header className="panel__header">
          <h2 id="item-editor-title">
            {t(existing ? "Ubah {what}" : "Tambah {what}", { what: t(TITLES[form.kind]).toLowerCase() })}
          </h2>
        </header>
        <div className="editor__body">
        <div className="editor__grid">
          <label className="field field--wide">
            {t("Judul")}
            <input value={form.title} onChange={set("title")} autoFocus required />
          </label>
          <label className="field field--wide">
            {t("Keterangan")}
            <input value={form.subtitle ?? ""} onChange={set("subtitle")} placeholder={t("mis. Jemaat berdiri, KJ 54")} />
          </label>

          {form.kind === "bible" ? (
            <label className="field field--full">
              {t("Referensi")}
              <input
                value={form.body}
                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value, title: f.title || e.target.value }))}
                placeholder={t("mis. Yeremia 31:1-14")}
              />
              {form.body && reference?.kind !== "reference" && <small className="warn">{t("Referensi tidak dikenali.")}</small>}
            </label>
          ) : (
            <>
              {form.kind === "song" && (
                <div className="field field--full">
                  {t("Urutan tampil (opsional)")}
                  <ArrangementEditor
                    lyrics={form.body.trim() ? form.body : (linkedSong?.lyrics ?? "")}
                    sequence={form.sequence ?? ""}
                    onChange={(sequence) => setForm((f) => ({ ...f, sequence }))}
                  />
                  <input value={form.sequence ?? ""} onChange={set("sequence")} placeholder="V1 C V2 C" />
                  {unknown.length > 0 && <small className="warn">{t("Tidak ada di lirik: {keys}", { keys: unknown.join(", ") })}</small>}
                </div>
              )}
              <div className="field field--full">
                <span>{form.kind === "song" ? t("Lirik untuk ibadah ini") : t("Isi slide")}</span>
                <RichTextEditor
                  ariaLabel={form.kind === "song" ? t("Lirik untuk ibadah ini") : t("Isi slide")}
                  value={form.body}
                  onChange={setBody}
                  rows={16}
                  placeholder={form.kind === "song" && linkedSong ? linkedSong.lyrics : undefined}
                />
                {form.kind === "song" && linkedSong && !form.body.trim() && (
                  <button type="button" className="rte__adopt" onClick={() => setBody(linkedSong.lyrics)}>
                    {t("Ubah lirik ini khusus untuk ibadah ini")}
                  </button>
                )}
                <small>
                  {form.kind === "song" ? (
                    linkedSong ? (
                      <>{t("Kosongkan untuk memakai lirik dari pustaka ({title}).", { title: linkedSong.title })} </>
                    ) : (
                      <>{t("Penanda bagian: [V1], [C], [B].")} </>
                    )
                  ) : (
                    <>
                      <code># JUDUL</code> = {t("judul bagian")}, <code>P:</code> / <code>J:</code> / <code>P+J:</code> ={" "}
                      {t("pemimpin / jemaat / bersama. Baris kosong = slide baru. Shift+Enter = jarak baris di slide yang sama.")}{" "}
                    </>
                  )}
                  {t("Jumlah slide:")} <strong>{slideCount}</strong>
                </small>
              </div>
            </>
          )}
          <div className="field field--full">
            {t("Huruf butir ini")}
            <SlideStyleFields value={form.style} onChange={(style) => setForm((f) => ({ ...f, style }))} />
          </div>
          <div className="field field--full">
            {t("Template dan warna butir ini")}
            <DesignFields
              value={form.style?.design}
              onChange={(design) => setForm((f) => ({ ...f, style: cleanStyle({ ...(f.style ?? {}), design }) }))}
              layout={form.kind === "bible" ? "reading" : previewDeck?.slides[0]?.layout}
              parts={form.kind === "song" ? ["template", "roles", "song"] : ["template", "roles"]}
            />
          </div>
          <div className="field field--full">
            {t("Latar butir ini")}
            <BackgroundPicker
              media={media}
              value={form.backgroundId ?? null}
              onChange={(id) => setForm((f) => ({ ...f, backgroundId: id }))}
              noneLabel={t("Ikuti ibadah")}
            />
          </div>
        </div>
        {preview && <DeckPreview deck={previewDeck} theme={preview.theme} scale={preview.scale} empty={bibleEmpty} />}
        </div>
        <footer className="editor__footer">
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button type="submit" className="primary" disabled={!valid}>
            {t("Simpan (Ctrl+S)")}
          </button>
        </footer>
      </form>
    </div>
  );
}
