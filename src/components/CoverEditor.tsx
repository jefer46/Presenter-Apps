import { useState } from "react";
import { autoCoverText, DEFAULT_CLOSING_TEXT } from "../lib/themes";
import { closingText, coverCaption, coverText, formatDate } from "../lib/service";
import type { BackgroundScope } from "../lib/slideBackground";
import type { LiveMedia, Media, Service, SlideBackground, SlideDesign, SlideStyle } from "../lib/types";
import { SlideBackgroundFields, previewLook } from "./SlideBackgroundFields";
import { RichTextEditor } from "./RichTextEditor";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
import { SlideStyleFields } from "./SlideStyleFields";
import { DesignFields } from "./DesignFields";
import { t } from "../lib/i18n";

export interface CoverEdit {
  /** null = teks otomatis/bawaan. */
  text: string | null;
  /** Sampul saja: null = tanggal otomatis, "" = disembunyikan. */
  caption?: string | null;
  style: SlideStyle | null;
  /** Template dan warna P/J/P+J halaman ini. */
  design: SlideDesign | null;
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
  const [style, setStyle] = useState<SlideStyle | null>(isCover ? service.coverStyle : service.closingStyle);
  // Disimpan di lapisan slide, sama dengan pilihan di editor bebas.
  const [design, setDesign] = useState<SlideDesign | null>((isCover ? service.coverLayer : service.closingLayer)?.design ?? null);
  const isAuto = text.trim() === automatic.trim();
  const autoCaption = formatDate(service.date);
  const [caption, setCaption] = useState(coverCaption(service));
  const [showCaption, setShowCaption] = useState(service.coverCaption !== "");
  const captionValue = !showCaption ? "" : caption.trim() === autoCaption.trim() ? null : caption.trim() || "";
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
                caption: isCover ? captionValue : undefined,
                style,
                design,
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
            <RichTextEditor ariaLabel={t("Teks")} rows={7} value={text} onChange={setText} autoFocus />
          </div>
          <small className="hint">
            <code># {t("teks")}</code> = {t("baris besar (judul)")}.{" "}
            {isCover ? t("Teks otomatis memakai nama ibadah.") : t("Kosongkan untuk teks penutup bawaan.")}
          </small>
          {isCover && (
            <div className="field cover-editor__caption">
              <span>{t("Tanggal / teks kecil di bawah")}</span>
              <span className="cover-editor__caption-row">
                <input
                  value={showCaption ? caption : ""}
                  disabled={!showCaption}
                  placeholder={showCaption ? t("mis. Minggu, 27 Desember 2026") : t("(disembunyikan)")}
                  onChange={(e) => setCaption(e.target.value)}
                  aria-label={t("Tanggal / teks kecil di bawah")}
                />
                <label>
                  <input type="checkbox" checked={showCaption} onChange={(e) => setShowCaption(e.target.checked)} /> {t("Tampilkan")}
                </label>
              </span>
              {showCaption && autoCaption && caption.trim() !== autoCaption.trim() && (
                <button type="button" className="linklike" onClick={() => setCaption(autoCaption)}>
                  {t("Pakai tanggal ibadah")}
                </button>
              )}
            </div>
          )}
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
          caption={isCover && showCaption ? caption.trim() || undefined : undefined}
          background={look.background}
          textStyle={look.style}
          scale={scale}
          layer={design ? { hideText: false, elements: [], design } : null}
        />
      </div>
      <SlideStyleFields value={style} onChange={setStyle} />
      <DesignFields
        value={design}
        onChange={setDesign}
        layout={which}
        parts={["template", "roles"]}
        onError={onError}
      />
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
