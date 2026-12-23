import type { ReactNode } from "react";
import { slideLook, type Deck } from "../lib/deck";
import { t } from "../lib/i18n";
import { SlideRenderer } from "./SlideRenderer";

interface Props {
  deck: Deck | null;
  theme: string;
  scale: number;
  /** Isi pengganti bila belum ada slide (bawaan: ajakan menulis teks). */
  empty?: ReactNode;
}

/** Semua slide butir/lagu seperti di proyektor, diperbarui setiap kali teks berubah. */
export function DeckPreview({ deck, theme, scale, empty }: Props) {
  const slides = deck?.slides ?? [];
  return (
    <aside className="deck-preview" aria-label={t("Pratinjau slide")}>
      <h3>
        {t("Pratinjau slide")} <small>({slides.length})</small>
      </h3>
      {slides.length === 0 ? (
        (empty ?? <p className="hint">{t("Belum ada slide. Tulis teks di sebelah kiri.")}</p>)
      ) : (
        <ol className="deck-preview__list">
          {slides.map((slide, i) => {
            const look = slideLook(deck!, slide);
            return (
              <li key={i}>
                <SlideRenderer
                  text={slide.text}
                  caption={slide.caption}
                  songTitle={slide.songTitle}
                  songCode={slide.songCode}
                  theme={theme}
                  layout={slide.layout}
                  background={look.background}
                  textStyle={look.style}
                  layer={slide.layer}
                  scale={scale}
                />
                <span className="deck-preview__label">
                  {i + 1}. {t(slide.label)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
