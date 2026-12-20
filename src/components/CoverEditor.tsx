import { useState } from "react";
import { autoCoverText, DEFAULT_CLOSING_TEXT } from "../lib/themes";
import { closingText, coverText, formatDate } from "../lib/service";
import type { LiveMedia, Service, SlideStyle } from "../lib/types";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
import { SlideStyleFields } from "./SlideStyleFields";
import { t } from "../lib/i18n";

export interface CoverEdit {
  /** null = teks otomatis/bawaan. */
  text: string | null;
  style: SlideStyle | null;
}

interface Props {
  service: Service;
  which: "cover" | "closing";
  theme: string;
  background: LiveMedia | null;
  scale: number;
  onSave: (edit: CoverEdit) => void;
  onClose: () => void;
}

/** Mengubah teks dan huruf halaman sampul atau penutup, dengan pratinjau langsung. */
export function CoverEditor({ service, which, theme, background, scale, onSave, onClose }: Props) {
  const isCover = which === "cover";
  const automatic = isCover ? autoCoverText(service.title) : DEFAULT_CLOSING_TEXT;
  const [text, setText] = useState(isCover ? coverText(service) : closingText(service));
  const [style, setStyle] = useState<SlideStyle | null>(isCover ? service.coverStyle : service.closingStyle);
  const isAuto = text.trim() === automatic.trim();

  return (
    <Modal
      title={t(isCover ? "Ubah halaman sampul" : "Ubah halaman penutup")}
      onClose={onClose}
      className="cover-editor"
      footer={
        <>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => onSave({ text: isAuto || !text.trim() ? null : text, style })}
          >
            {t("Simpan")}
          </button>
        </>
      }
    >
      <div className="cover-editor__grid">
        <div>
          <label className="field">
            {t("Teks")}
            <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoFocus />
          </label>
          <small className="hint">
            <code># {t("teks")}</code> = {t("baris besar (judul)")}.{" "}
            {isCover ? t("Teks otomatis memakai nama ibadah.") : t("Kosongkan untuk teks penutup bawaan.")}
          </small>
          {!isAuto && (
            <p>
              <button type="button" className="linklike" onClick={() => setText(automatic)}>
                {t(isCover ? "Kembali ke teks otomatis" : "Kembali ke teks bawaan")}
              </button>
            </p>
          )}
        </div>
        <SlideRenderer
          theme={theme}
          layout={which}
          text={text}
          caption={isCover ? formatDate(service.date) || undefined : undefined}
          background={background}
          textStyle={style}
          scale={scale}
        />
      </div>
      <SlideStyleFields value={style} onChange={setStyle} />
    </Modal>
  );
}
