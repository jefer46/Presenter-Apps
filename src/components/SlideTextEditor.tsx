import { useState } from "react";
import type { Slide } from "../lib/lyrics";
import type { BackgroundScope } from "../lib/slideBackground";
import type { LiveMedia, Media, SlideBackground, SlideDesign, SlideLayer, SlideStyle } from "../lib/types";
import { RichTextEditor } from "./RichTextEditor";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
import { SlideBackgroundFields, previewLook } from "./SlideBackgroundFields";
import { DesignFields } from "./DesignFields";
import type { LayerScope } from "../lib/slideLayer";
import { t } from "../lib/i18n";

interface Props {
  slide: Slide;
  /** Nomor slide (mulai 1) dan judul butir untuk judul dialog. */
  number: number;
  itemTitle: string;
  isSong: boolean;
  theme: string;
  background: LiveMedia | null;
  textStyle: SlideStyle | null;
  scale: number;
  media: Media[];
  /** Latar khusus slide ini saat dialog dibuka (null = bawaan). */
  slideBackground: SlideBackground | null;
  /** Lapisan slide ini (benda bebas dan tampilan pilihannya). */
  layer: SlideLayer | null;
  slideCount: number;
  onMediaAdded: (media: Media) => void;
  onError: (message: string) => void;
  onSave: (edit: SlideEdit) => void;
  onClose: () => void;
  /** Buka editor slide bebas (kotak teks, gambar, bentuk) untuk slide ini. */
  onOpenFree?: () => void;
}

export interface BackgroundEdit {
  value: SlideBackground | null;
  scope: BackgroundScope;
}

export interface SlideEdit {
  text: string;
  /** Hanya diisi bila latar diubah. */
  background?: BackgroundEdit;
  /** Hanya diisi bila template atau warna diubah. */
  design?: { value: SlideDesign | null; scope: LayerScope };
  /** Hanya diisi bila judul lagu diubah; berlaku untuk semua slide berjudul sama. */
  songTitle?: { from: string; to: string };
}

/** Mengubah teks satu slide dari tombol ✎ di pojok slide. */
export function SlideTextEditor(props: Props) {
  const { slide } = props;
  const [text, setText] = useState(slide.text);
  const [bg, setBg] = useState<SlideBackground | null>(props.slideBackground);
  const [scope, setScope] = useState<BackgroundScope>("slide");
  const bgChanged = JSON.stringify(bg) !== JSON.stringify(props.slideBackground) || scope !== "slide";
  const [songTitle, setSongTitle] = useState(slide.songTitle ?? "");
  const titleChanged = !!slide.songTitle && !!songTitle.trim() && songTitle.trim() !== slide.songTitle.trim();
  const [design, setDesign] = useState<SlideDesign | null>(props.layer?.design ?? null);
  const [designScope, setDesignScope] = useState<LayerScope>("slide");
  const designChanged = JSON.stringify(design) !== JSON.stringify(props.layer?.design ?? null) || designScope !== "slide";
  const changed = text.trim() !== slide.text.trim() || designChanged || bgChanged || titleChanged;
  const save = () =>
    props.onSave({
      text,
      background: bgChanged ? { value: bg, scope } : undefined,
      design: designChanged ? { value: design, scope: designScope } : undefined,
      songTitle: titleChanged ? { from: slide.songTitle!, to: songTitle.trim() } : undefined,
    });
  // Pratinjau: latar slide lain (bawaan) dipakai bila "Bawaan" dipilih.
  const fallback = { background: props.background, style: props.textStyle };
  const look = previewLook(bg, props.media, fallback);
  return (
    <Modal
      title={t("Ubah slide {n} — {title}", { n: props.number, title: props.itemTitle })}
      onClose={props.onClose}
      className="slide-editor"
      footer={
        <>
          {props.onOpenFree && (
            <button type="button" onClick={props.onOpenFree} title={t("Letakkan kotak teks, gambar/video, dan bentuk di mana saja")}>
              ⊞ {t("Editor bebas…")}
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={props.onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" disabled={!changed} onClick={save}>
            {t("Simpan")}
          </button>
        </>
      }
    >
      <div className="slide-editor__grid">
        <div>
          {slide.songTitle && (
            <label className="field">
              {t("Judul lagu")}
              <input
                value={songTitle}
                maxLength={200}
                onChange={(e) => setSongTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && changed) save();
                }}
              />
              <small>{t("Ikut berubah di semua slide yang berjudul sama.")}</small>
            </label>
          )}
          {/* Bukan <label>: klik di toolbar tidak boleh diteruskan ke tombol pertamanya. */}
          <div className="field">
            <span>{t("Teks slide")}</span>
            <RichTextEditor
              ariaLabel={t("Teks slide")}
              rows={10}
              value={text}
              onChange={setText}
              autoFocus
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && changed) {
                  e.preventDefault();
                  save();
                }
              }}
            />
          </div>
          <small className="hint">
            {t("Baris kosong = slide baru. Shift+Enter = jarak baris (tetap di slide ini). Kosongkan semua teks untuk menghapus slide.")}
            {props.isSong && <> {t("Perubahan hanya untuk ibadah ini; lagu di pustaka tidak berubah.")}</>}
          </small>
        </div>
        <SlideRenderer
          theme={props.theme}
          layout={slide.layout}
          text={text}
          caption={slide.caption}
          songTitle={slide.songTitle ? songTitle.trim() || slide.songTitle : undefined}
          songCode={slide.songCode}
          background={look.background}
          textStyle={look.style}
          scale={props.scale}
          layer={{ hideText: slide.layer?.hideText ?? false, elements: slide.layer?.elements ?? [], design }}
        />
      </div>
      <DesignFields
        value={design}
        onChange={setDesign}
        inherited={props.textStyle?.design}
        layout={slide.layout}
        parts={slide.songTitle ? ["template", "roles", "song"] : ["template", "roles"]}
        onError={props.onError}
      />
      {props.slideCount > 1 && (
        <label className="design-scope">
          <input type="checkbox" checked={designScope === "item"} onChange={(e) => setDesignScope(e.target.checked ? "item" : "slide")} />
          {t("Terapkan template dan warna ke semua slide di butir ini ({n})", { n: props.slideCount })}
        </label>
      )}
      <SlideBackgroundFields
        media={props.media}
        value={bg}
        onChange={setBg}
        scope={scope}
        onScopeChange={setScope}
        onMediaAdded={props.onMediaAdded}
        onError={props.onError}
      />
    </Modal>
  );
}
