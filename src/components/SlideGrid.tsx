import { useEffect, useRef } from "react";
import type { Slide } from "../lib/lyrics";
import { SlideRenderer } from "./SlideRenderer";
import { sectionGroup } from "../lib/lyrics";
import { slideLook } from "../lib/deck";
import { t } from "../lib/i18n";
import { Icon } from "./Icon";

interface Props {
  slides: Slide[];
  liveIndex: number | null;
  onShow: (index: number) => void;
  emptyText?: import("react").ReactNode;
  theme?: string | null;
  background?: import("../lib/types").LiveMedia | null;
  textStyle?: import("../lib/types").SlideStyle | null;
  /** Tombol ✎ di sudut kanan atas slide (tidak tampil bila tidak diisi). */
  onEdit?: (index: number) => void;
  /** Tombol × di sudut kanan atas slide (tidak tampil bila tidak diisi). */
  onDelete?: (index: number) => void;
  /** Tombol ⊞ editor slide bebas (tidak tampil bila tidak diisi). */
  onFreeEdit?: (index: number) => void;
}

export function SlideGrid({ slides, liveIndex, onShow, emptyText = t("Tidak ada slide."), theme, background, textStyle, onEdit, onDelete, onFreeEdit }: Props) {
  const gridRef = useRef<HTMLOListElement>(null);
  // Slide yang sedang tayang selalu terlihat: gulir otomatis saat maju/mundur
  // (panah, clicker, remote) bila slide itu di luar bagian yang terlihat.
  useEffect(() => {
    if (liveIndex === null) return;
    const card = gridRef.current?.querySelector<HTMLElement>(".slide-card.is-live");
    card?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [liveIndex, slides.length]);
  if (slides.length === 0) {
    return typeof emptyText === "string" ? <p className="empty">{emptyText}</p> : <div className="empty">{emptyText}</div>;
  }
  return (
    <ol className="slide-grid" ref={gridRef}>
      {slides.map((slide) => (
        <li key={slide.index} className="slide-grid__item">
          <button
            type="button"
            className={slide.index === liveIndex ? "slide-card is-live" : "slide-card"}
            data-group={sectionGroup(slide.sectionKey) ?? undefined}
            onClick={() => onShow(slide.index)}
            title={t("Klik untuk tampilkan di proyektor")}
          >
            <SlideRenderer
              text={slide.text}
              caption={slide.caption}
              theme={theme}
              layout={slide.layout}
              background={slideLook({ background, style: textStyle }, slide).background}
              songTitle={slide.songTitle}
              songCode={slide.songCode}
              textStyle={slideLook({ background, style: textStyle }, slide).style}
              layer={slide.layer}
            />
            <span className="slide-card__label">
              <span className="slide-card__num">{slide.index + 1}</span>
              <span className="slide-card__name">{slide.label}</span>
              {slide.layer && (
                <span className="slide-card__bg" title={t("Slide bebas: kotak teks/gambar/bentuk")} aria-label={t("Slide bebas: kotak teks/gambar/bentuk")}>
                  <Icon name="grid" size={11} />
                </span>
              )}
              {slide.look && (
                <span className="slide-card__bg" title={t("Latar khusus slide ini")} aria-label={t("Latar khusus slide ini")}>
                  <Icon name="image" size={11} />
                </span>
              )}
            </span>
          </button>
          {(onEdit || onDelete || onFreeEdit) && (
            <span className="slide-card__tools">
              {onFreeEdit && (
                <button
                  type="button"
                  onClick={() => onFreeEdit(slide.index)}
                  title={t("Editor slide bebas: kotak teks, gambar/video, bentuk")}
                  aria-label={t("Editor slide bebas: kotak teks, gambar/video, bentuk")}
                >
                  <Icon name="grid" size={13} />
                </button>
              )}
              {onEdit && (
                <button type="button" onClick={() => onEdit(slide.index)} title={t("Ubah slide ini")} aria-label={t("Ubah slide ini")}>
                  <Icon name="edit" size={13} />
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
                  <Icon name="close" size={13} />
                </button>
              )}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
