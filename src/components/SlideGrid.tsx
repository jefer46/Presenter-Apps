import type { Slide } from "../lib/lyrics";
import { SlideRenderer } from "./SlideRenderer";
import { t } from "../lib/i18n";

interface Props {
  slides: Slide[];
  liveIndex: number | null;
  onShow: (index: number) => void;
  emptyText?: string;
  theme?: string | null;
  background?: import("../lib/types").LiveMedia | null;
}

export function SlideGrid({ slides, liveIndex, onShow, emptyText = t("Tidak ada slide."), theme, background }: Props) {
  if (slides.length === 0) {
    return <p className="empty">{emptyText}</p>;
  }
  return (
    <ol className="slide-grid">
      {slides.map((slide) => (
        <li key={slide.index}>
          <button
            type="button"
            className={slide.index === liveIndex ? "slide-card is-live" : "slide-card"}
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
            />
          </button>
        </li>
      ))}
    </ol>
  );
}
