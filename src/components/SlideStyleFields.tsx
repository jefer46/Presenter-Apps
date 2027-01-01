import { SLIDE_FONTS } from "../lib/display";
import type { SlideStyle } from "../lib/types";
import { t } from "../lib/i18n";

interface Props {
  value: SlideStyle | null | undefined;
  onChange: (style: SlideStyle | null) => void;
}

/** Membuang kunci kosong; null bila tidak ada gaya khusus sama sekali. */
export function cleanStyle(style: SlideStyle): SlideStyle | null {
  const out: SlideStyle = {};
  if (style.font) out.font = style.font;
  if (style.size != null && Math.abs(style.size - 1) > 0.001) out.size = style.size;
  if (style.color) out.color = style.color;
  // Latar warna polos diatur di editor latar slide; tetap dibawa.
  if (style.background) out.background = style.background;
  if (style.outline) out.outline = style.outline;
  if (style.outline && style.outline !== "none" && style.outlineWidth != null) out.outlineWidth = style.outlineWidth;
  // Template dan warna P/J diatur di bagian "Template dan warna"; tetap dibawa.
  if (style.design) out.design = style.design;
  return Object.keys(out).length ? out : null;
}

/** Huruf, ukuran, dan warna teks untuk satu butir (atau sampul/penutup). */
export function SlideStyleFields({ value, onChange }: Props) {
  const style = value ?? {};
  const update = (patch: Partial<SlideStyle>) => onChange(cleanStyle({ ...style, ...patch }));
  const size = Math.round((style.size ?? 1) * 100);
  return (
    <div className="style-fields">
      <label className="field">
        {t("Jenis huruf")}
        <select
          value={style.font ?? ""}
          style={{ fontFamily: SLIDE_FONTS.find((f) => f.name === style.font)?.family }}
          onChange={(e) => update({ font: e.target.value || null })}
        >
          <option value="">{t("Bawaan (pengaturan/tema)")}</option>
          {SLIDE_FONTS.map((f) => (
            <option key={f.name} value={f.name} style={{ fontFamily: f.family }}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {t("Ukuran huruf: {n}%", { n: size })}
        <input
          type="range"
          min={60}
          max={160}
          step={5}
          value={size}
          onChange={(e) => update({ size: Number(e.target.value) / 100 })}
        />
      </label>
      <div className="field">
        {t("Warna huruf")}
        <span className="style-fields__color">
          <input
            type="color"
            value={style.color ?? "#ffffff"}
            onChange={(e) => update({ color: e.target.value })}
            aria-label={t("Warna huruf")}
          />
          {style.color ? (
            <button type="button" className="linklike" onClick={() => update({ color: null })}>
              {t("ikut tema")}
            </button>
          ) : (
            <small>{t("ikut tema")}</small>
          )}
        </span>
      </div>
      <div className="field">
        {t("Garis tepi huruf")}
        <span className="style-fields__color">
          <select
            value={style.outline === "none" ? "none" : style.outline ? "on" : ""}
            onChange={(e) => {
              const v = e.target.value;
              update(v === "on" ? { outline: style.outline && style.outline !== "none" ? style.outline : "#000000" } : { outline: v || null, outlineWidth: null });
            }}
            aria-label={t("Garis tepi huruf")}
          >
            <option value="">{t("Bawaan (pengaturan)")}</option>
            <option value="on">{t("Pakai garis tepi")}</option>
            <option value="none">{t("Tanpa garis tepi")}</option>
          </select>
          {style.outline && style.outline !== "none" && (
            <>
              <input
                type="color"
                value={style.outline}
                onChange={(e) => update({ outline: e.target.value })}
                aria-label={t("Warna garis tepi")}
              />
              <input
                type="range"
                min={1}
                max={15}
                step={0.5}
                value={style.outlineWidth ?? 5}
                onChange={(e) => update({ outlineWidth: Number(e.target.value) })}
                aria-label={t("Tebal garis tepi")}
                title={t("Tebal garis tepi")}
              />
            </>
          )}
        </span>
      </div>
      {value && (value.font || value.size != null || value.color || value.outline) && (
        <button
          type="button"
          className="style-fields__reset"
          onClick={() => onChange(cleanStyle({ background: value.background, design: value.design }))}
        >
          {t("Kembalikan ke bawaan")}
        </button>
      )}
    </div>
  );
}
