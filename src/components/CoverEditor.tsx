import { useRef, useState } from "react";
import { autoCoverText, DEFAULT_CLOSING_TEXT } from "../lib/themes";
import { closingText, coverText, formatDate } from "../lib/service";
import type { BackgroundScope } from "../lib/slideBackground";
import type { LiveMedia, Media, Service, SlideBackground, SlideStyle } from "../lib/types";
import { SlideBackgroundFields, previewLook } from "./SlideBackgroundFields";
import { FormatToolbar, handleFormatKey } from "./FormatToolbar";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
import { SlideStyleFields } from "./SlideStyleFields";
import { t } from "../lib/i18n";

export interface CoverEdit {
  /** null = teks otomatis/bawaan. */
  text: string | null;
  style: SlideStyle | null;
  /** Hanya diisi bila latar diubah. */
  background?: { value: SlideBackground | null; scope: BackgroundScope };
}

interface Props {
  service: Service;
  which: "cover" | "closing";
  theme: string;
  background: LiveMedia | null;
  scale: number;
  media: Media[];
  onMediaAdded: (media: Media) => void;
  onError: (message: string) => void;
  onSave: (edit: CoverEdit) => void;
  onClose: () => void;
  /** Buka editor slide bebas (kotak teks, gambar, bentuk) untuk slide ini. */
  onOpenFree?: () => void;
}

/** Mengubah teks dan huruf halaman sampul atau penutup, dengan pratinjau langsung. */
export function CoverEditor({ service, which, theme, background, scale, media, onMediaAdded, onError, onSave, onClose, onOpenFree }: Props) {
  const isCover = which === "cover";
  const automatic = isCover ? autoCoverText(service.title) : DEFAULT_CLOSING_TEXT;
  const [text, setText] = useState(isCover ? coverText(service) : closingText(service));
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [style, setStyle] = useState<SlideStyle | null>(isCover ? service.coverStyle : service.closingStyle);
  const isAuto = text.trim() === automatic.trim();
  const initialBg = (isCover ? service.coverBackground : service.closingBackground) ?? null;
  const [bg, setBg] = useState<SlideBackground | null>(initialBg);
  const [scope, setScope] = useState<BackgroundScope>("slide");
  const bgChanged = JSON.stringify(bg) !== JSON.stringify(initialBg) || scope !== "slide";
  // `background` = latar ibadah; dipakai bila "Bawaan" dipilih.
  const look = previewLook(bg, media, { background, style });

  return (
    <Modal
      title={t(isCover ? "Ubah halaman sampul" : "Ubah halaman penutup")}
      onClose={onClose}
      className="cover-editor"
      footer={
        <>
          {onOpenFree && (
            <button type="button" onClick={onOpenFree} title={t("Letakkan kotak teks, gambar/video, dan bentuk di mana saja")}>
              ⊞ {t("Editor bebas…")}
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() =>
              onSave({
                text: isAuto || !text.trim() ? null : text,
                style,
                background: bgChanged ? { value: bg, scope } : undefined,
              })
            }
          >
            {t("Simpan")}
          </button>
        </>
      }
    >
      <div className="cover-editor__grid">
        <div>
          <div className="field">
            <span>{t("Teks")}</span>
            <FormatToolbar target={textRef} onChange={setText} />
            <textarea
              ref={textRef}
              aria-label={t("Teks")}
              rows={7}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => handleFormatKey(e, setText)}
              spellCheck={false}
              autoFocus
            />
          </div>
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
          background={look.background}
          textStyle={look.style}
          scale={scale}
        />
      </div>
      <SlideStyleFields value={style} onChange={setStyle} />
      <SlideBackgroundFields
        media={media}
        value={bg}
        onChange={setBg}
        scope={scope}
        onScopeChange={setScope}
        isCover={isCover}
        onMediaAdded={onMediaAdded}
        onError={onError}
      />
    </Modal>
  );
}
