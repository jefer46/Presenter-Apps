import { useState } from "react";
import type { Slide } from "../lib/lyrics";
import type { LiveMedia, SlideStyle } from "../lib/types";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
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
  onSave: (text: string) => void;
  onClose: () => void;
}

/** Mengubah teks satu slide dari tombol ✎ di pojok slide. */
export function SlideTextEditor(props: Props) {
  const { slide } = props;
  const [text, setText] = useState(slide.text);
  const changed = text.trim() !== slide.text.trim();
  return (
    <Modal
      title={t("Ubah slide {n} — {title}", { n: props.number, title: props.itemTitle })}
      onClose={props.onClose}
      className="slide-editor"
      footer={
        <>
          <span className="spacer" />
          <button type="button" onClick={props.onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" disabled={!changed} onClick={() => props.onSave(text)}>
            {t("Simpan")}
          </button>
        </>
      }
    >
      <div className="slide-editor__grid">
        <div>
          <label className="field">
            {t("Teks slide")}
            <textarea
              rows={10}
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              autoFocus
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && changed) props.onSave(text);
              }}
            />
          </label>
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
          songTitle={slide.songTitle}
          songCode={slide.songCode}
          background={props.background}
          textStyle={props.textStyle}
          scale={props.scale}
        />
      </div>
    </Modal>
  );
}
