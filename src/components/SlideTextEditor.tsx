import { useRef, useState } from "react";
import type { Slide } from "../lib/lyrics";
import type { BackgroundScope } from "../lib/slideBackground";
import type { LiveMedia, Media, SlideBackground, SlideStyle } from "../lib/types";
import { FormatToolbar, handleFormatKey } from "./FormatToolbar";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
import { SlideBackgroundFields, previewLook } from "./SlideBackgroundFields";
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
  /** Hanya diisi bila judul lagu diubah; berlaku untuk semua slide berjudul sama. */
  songTitle?: { from: string; to: string };
}

/** Mengubah teks satu slide dari tombol ✎ di pojok slide. */
export function SlideTextEditor(props: Props) {
  const { slide } = props;
  const [text, setText] = useState(slide.text);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [bg, setBg] = useState<SlideBackground | null>(props.slideBackground);
  const [scope, setScope] = useState<BackgroundScope>("slide");
  const bgChanged = JSON.stringify(bg) !== JSON.stringify(props.slideBackground) || scope !== "slide";
  const [songTitle, setSongTitle] = useState(slide.songTitle ?? "");
  const titleChanged = !!slide.songTitle && !!songTitle.trim() && songTitle.trim() !== slide.songTitle.trim();
  const changed = text.trim() !== slide.text.trim() || bgChanged || titleChanged;
  const save = () =>
    props.onSave({
      text,
      background: bgChanged ? { value: bg, scope } : undefined,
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
            <FormatToolbar target={textRef} onChange={setText} />
            <textarea
              ref={textRef}
              aria-label={t("Teks slide")}
              rows={10}
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              autoFocus
              onKeyDown={(e) => {
                if (handleFormatKey(e, setText)) return;
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && changed) save();
              }}
            />
          </div>
          <small className="hint">
            {t("Baris kosong = slide baru. Kosongkan semua teks untuk menghapus slide.")}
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
        />
      </div>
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
