import type { Slide } from "../lib/lyrics";
import { SlideRenderer } from "./SlideRenderer";
import { sectionGroup } from "../lib/lyrics";
import { t } from "../lib/i18n";

interface Props {
  slides: Slide[];
  liveIndex: number | null;
  onShow: (index: number) => void;
  emptyText?: string;
  theme?: string | null;
  background?: import("../lib/types").LiveMedia | null;
  textStyle?: import("../lib/types").SlideStyle | null;
  /** Tombol ✎ di sudut kanan atas slide (tidak tampil bila tidak diisi). */
  onEdit?: (index: number) => void;
  /** Tombol × di sudut kanan atas slide (tidak tampil bila tidak diisi). */
  onDelete?: (index: number) => void;
}

export function SlideGrid({ slides, liveIndex, onShow, emptyText = t("Tidak ada slide."), theme, background, textStyle, onEdit, onDelete }: Props) {
  if (slides.length === 0) {
    return <p className="empty">{emptyText}</p>;
  }
  return (
    <ol className="slide-grid">
      {slides.map((slide) => (
        <li key={slide.index} className="slide-grid__item">
          <button
            type="button"
            className={slide.index === liveIndex ? "slide-card is-live" : "slide-card"}
            data-group={sectionGroup(slide.sectionKey) ?? undefined}
            onClick={() => onShow(slide.index)}
            title={t("Klik untuk tampilkan di proyektor")}
          >
            <span className="slide-card__label">
              {slide.index + 1}. {slide.label}
            </span>
            <SlideRenderer
              text={slide.text}
              caption={slide.caption}
              theme={theme}
              layout={slide.layout}
              background={background}
              songTitle={slide.songTitle}
              songCode={slide.songCode}
              textStyle={textStyle}
            />
          </button>
          {(onEdit || onDelete) && (
            <span className="slide-card__tools">
              {onEdit && (
                <button type="button" onClick={() => onEdit(slide.index)} title={t("Ubah slide ini")} aria-label={t("Ubah slide ini")}>
                  ✎
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  className="slide-card__delete"
                  onClick={() => onDelete(slide.index)}
                  title={t("Hapus slide ini")}
                  aria-label={t("Hapus slide ini")}
                >
                  ×
                </button>
              )}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
