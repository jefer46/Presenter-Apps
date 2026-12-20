import { useState } from "react";
import { BackgroundPicker } from "./BackgroundPicker";
import { pickAndImportMedia } from "../lib/mediaImport";
import { toLiveMedia } from "../lib/media";
import type { BackgroundScope } from "../lib/slideBackground";
import type { LiveMedia, Media, SlideBackground, SlideStyle } from "../lib/types";
import { t } from "../lib/i18n";

const COLORS = ["#000000", "#0b1a33", "#1d2b53", "#3b1f4a", "#123d2e", "#5a1a1a", "#f4efe6", "#ffffff"];

interface Props {
  media: Media[];
  value: SlideBackground | null;
  onChange: (value: SlideBackground | null) => void;
  scope: BackgroundScope;
  onScopeChange: (scope: BackgroundScope) => void;
  /** Slide sampul: pilihan "kecuali sampul" tidak ditawarkan. */
  isCover?: boolean;
  /** Dipanggil setelah file baru disalin, agar daftar media diperbarui. */
  onMediaAdded: (media: Media) => void;
  onError: (message: string) => void;
}

/** Latar yang tampil di pratinjau editor untuk pilihan `value`. */
export function previewLook(
  value: SlideBackground | null,
  media: Media[],
  fallback: { background: LiveMedia | null; style: SlideStyle | null },
): { background: LiveMedia | null; style: SlideStyle | null } {
  if (!value) return fallback;
  const style = { ...(fallback.style ?? {}), background: value.kind === "color" ? value.color : null };
  if (value.kind !== "media") return { background: null, style };
  const m = media.find((x) => x.id === value.mediaId && !x.missing);
  return { background: m ? toLiveMedia(m) : null, style };
}

/** Latar slide: bawaan, latar tema, warna polos, atau foto/GIF/video loop, dengan cakupan penerapan. */
export function SlideBackgroundFields({ media, value, onChange, scope, onScopeChange, isCover, onMediaAdded, onError }: Props) {
  const [lastColor, setLastColor] = useState(value?.kind === "color" ? value.color : "#0b1a33");
  const kind = value?.kind ?? "default";
  const addMedia = async () => {
    try {
      const added = await pickAndImportMedia();
      if (!added) return;
      onMediaAdded(added);
      onChange({ kind: "media", mediaId: added.id });
    } catch (e) {
      onError(String(e));
    }
  };
  const firstMedia = media.find((m) => !m.missing);

  return (
    <fieldset className="bg-fields">
      <legend>{t("Latar slide")}</legend>
      <div className="segmented bg-fields__kind" role="radiogroup" aria-label={t("Jenis latar")}>
        {(
          [
            ["default", t("Bawaan")],
            ["theme", t("Latar tema")],
            ["color", t("Warna")],
            ["media", t("Gambar / video")],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            className={kind === k ? "is-active" : ""}
            onClick={() => {
              if (k === "default") onChange(null);
              else if (k === "theme") onChange({ kind: "theme" });
              else if (k === "color") onChange({ kind: "color", color: lastColor });
              else if (value?.kind !== "media") {
                if (firstMedia) onChange({ kind: "media", mediaId: firstMedia.id });
                else void addMedia();
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {kind === "default" && <small className="hint">{t("Mengikuti latar butir/ibadah.")}</small>}
      {value?.kind === "color" && (
        <div className="bg-fields__colors">
          <input
            type="color"
            value={value.color}
            aria-label={t("Warna latar")}
            onChange={(e) => {
              setLastColor(e.target.value);
              onChange({ kind: "color", color: e.target.value });
            }}
          />
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={value.color === c ? "bg-fields__swatch is-active" : "bg-fields__swatch"}
              style={{ background: c }}
              aria-label={c}
              onClick={() => {
                setLastColor(c);
                onChange({ kind: "color", color: c });
              }}
            />
          ))}
        </div>
      )}
      {value?.kind === "media" && (
        <>
          <BackgroundPicker
            media={media}
            value={value.mediaId}
            onChange={(id) => id != null && onChange({ kind: "media", mediaId: id })}
            onAdd={() => void addMedia()}
          />
          <small className="hint">{t("Video diputar berulang (loop) tanpa suara. GIF bergerak juga bisa dipakai.")}</small>
        </>
      )}

      <div className="bg-fields__scope" role="radiogroup" aria-label={t("Terapkan ke")}>
        <span>{t("Terapkan ke")}:</span>
        {(
          [
            ["slide", isCover ? t("Sampul ini saja") : t("Slide ini saja")],
            ...(isCover ? [] : ([["items", t("Semua slide, kecuali sampul")]] as const)),
            ["all", t("Semua slide, termasuk sampul")],
          ] as [BackgroundScope, string][]
        ).map(([s, label]) => (
          <label key={s}>
            <input type="radio" name="bg-scope" checked={scope === s} onChange={() => onScopeChange(s)} /> {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
