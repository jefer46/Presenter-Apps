import { useEffect, useState } from "react";
import { saveSetting, type Settings } from "../lib/settings";
import {
  MAX_MS,
  MIN_MS,
  SCENE_EFFECTS,
  SCENE_EFFECT_LABEL,
  TEXT_EFFECTS,
  TEXT_EFFECT_LABEL,
  formatMs,
  type SceneEffect,
  type TextEffect,
} from "../lib/transitions";
import type { SlideLayout } from "../lib/types";
import { Modal } from "./Modal";
import { SceneTransition } from "./SceneTransition";
import { SlideRenderer } from "./SlideRenderer";
import { t } from "../lib/i18n";

interface Props {
  settings: Settings;
  onError: (e: unknown) => void;
  onClose: () => void;
}

interface DemoSlide {
  text: string;
  theme: string;
  layout: SlideLayout;
}

/** Urutan contoh: dua slide isi (efek teks), lalu sampul bertema lain (efek adegan). */
function demoSlides(theme: string): DemoSlide[] {
  const other = theme === "fajar" ? "samudra" : "fajar";
  return [
    { text: "Kudus, kudus, kudus\nTuhan Allah Mahakuasa", theme, layout: "content" },
    { text: "Dini hari kami memuji\nNama-Mu yang mulia", theme, layout: "content" },
    { text: "Selamat Beribadah\n# Minggu Pagi", theme: other, layout: "cover" },
  ];
}

const sceneOf = (s: DemoSlide) => `${s.theme}|${s.layout}`;

export function TransitionDialog({ settings, onError, onClose }: Props) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const slides = demoSlides(settings.defaultTheme);
  const current = slides[step % slides.length];

  // Putar contoh terus-menerus; jedanya menyesuaikan durasi terpanjang.
  const wait = Math.max(settings.transitionMs, settings.sceneTransitionMs) + 1400;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setStep((s) => s + 1), wait);
    return () => window.clearTimeout(timer);
  }, [playing, step, wait]);

  const save = <K extends keyof Settings>(key: K, value: Settings[K]) => void saveSetting(key, value).catch(onError);

  /** Pilih efek lalu langsung tampilkan contohnya. */
  const pickText = (effect: TextEffect) => {
    save("transition", effect);
    setStep((s) => (s % 3 === 0 ? 1 : 0));
  };
  const pickScene = (effect: SceneEffect) => {
    save("sceneTransition", effect);
    setStep((s) => (s % 3 === 2 ? 3 : 2));
  };

  return (
    <Modal title={t("Transisi tayangan")} onClose={onClose} className="transitions">
      <div className="transitions__layout">
        <div className="transitions__controls">
          <section className="settings__section">
            <h3>{t("Efek teks")}</h3>
            <p className="muted">{t("Saat slide berganti di latar yang sama, mis. bait lagu berikutnya atau liturgi lanjutan.")}</p>
            <div className="effect-grid">
              {TEXT_EFFECTS.map((effect) => (
                <button
                  key={effect}
                  type="button"
                  className={settings.transition === effect ? "effect is-selected" : "effect"}
                  aria-pressed={settings.transition === effect}
                  onClick={() => pickText(effect)}
                >
                  {t(TEXT_EFFECT_LABEL[effect])}
                </button>
              ))}
            </div>
            <label className="field field--range">
              <span>
                {t("Durasi efek teks")} <strong>{formatMs(settings.transitionMs)}</strong>
              </span>
              <input
                type="range"
                min={MIN_MS}
                max={MAX_MS}
                step={50}
                value={settings.transitionMs}
                disabled={settings.transition === "none"}
                onChange={(e) => save("transitionMs", Number(e.target.value))}
              />
            </label>
          </section>

          <section className="settings__section">
            <h3>{t("Efek ganti slide, latar & mode")}</h3>
            <p className="muted">
              {t("Saat latar foto/video, tema, atau bagian (sampul, isi, penutup) berganti, dan saat Logo, Layar Hitam, atau Sembunyikan Teks dinyalakan/dimatikan.")}
            </p>
            <div className="effect-grid">
              {SCENE_EFFECTS.map((effect) => (
                <button
                  key={effect}
                  type="button"
                  className={settings.sceneTransition === effect ? "effect is-selected" : "effect"}
                  aria-pressed={settings.sceneTransition === effect}
                  onClick={() => pickScene(effect)}
                >
                  {t(SCENE_EFFECT_LABEL[effect])}
                </button>
              ))}
            </div>
            <label className="field field--range">
              <span>
                {t("Durasi efek ganti")} <strong>{formatMs(settings.sceneTransitionMs)}</strong>
              </span>
              <input
                type="range"
                min={MIN_MS}
                max={MAX_MS}
                step={50}
                value={settings.sceneTransitionMs}
                disabled={settings.sceneTransition === "none"}
                onChange={(e) => save("sceneTransitionMs", Number(e.target.value))}
              />
            </label>
          </section>
        </div>

        <div className="transitions__preview">
          <SceneTransition
            scene={current}
            sceneKey={sceneOf(current)}
            textEffect={settings.transition}
            textMs={settings.transitionMs}
            sceneEffect={settings.sceneTransition}
            sceneMs={settings.sceneTransitionMs}
            render={(s, leaving) => (
              <SlideRenderer
                text={s.text}
                theme={s.theme}
                layout={s.layout}
                animate={!leaving && settings.transition !== "none"}
              />
            )}
          />
          <div className="row">
            <button type="button" onClick={() => setPlaying((p) => !p)}>
              {playing ? t("Jeda contoh") : t("Putar contoh")}
            </button>
            <button type="button" onClick={() => setStep((s) => s + 1)}>
              {t("Slide berikutnya")}
            </button>
          </div>
          <p className="muted">{t("Perubahan langsung berlaku di layar proyektor.")}</p>
        </div>
      </div>
    </Modal>
  );
}
