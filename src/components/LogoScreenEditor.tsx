import { useState } from "react";
import { Modal } from "./Modal";
import { BackgroundPicker } from "./BackgroundPicker";
import { SlideStyleFields } from "./SlideStyleFields";
import { LogoScreenView, defaultLogoText } from "./LiveView";
import { pickAndImportMedia } from "../lib/mediaImport";
import type { LogoScreen } from "../lib/display";
import { saveSetting, type LogoSize, type Settings } from "../lib/settings";
import type { Media, SlideStyle } from "../lib/types";
import { t } from "../lib/i18n";

const COLORS = ["#000000", "#0b1a33", "#1d2b53", "#3b1f4a", "#123d2e", "#5a1a1a", "#f4efe6", "#ffffff"];

interface Props {
  settings: Settings;
  media: Media[];
  onMediaAdded: (media: Media) => void;
  onError: (message: string) => void;
  onClose: () => void;
}

/**
 * Editor layar Logo (tombol Logo / L), dengan pratinjau langsung: teks,
 * gambar logo, huruf, dan latar (tema, hitam, warna, foto/GIF/video).
 */
export function LogoScreenEditor({ settings, media, onMediaAdded, onError, onClose }: Props) {
  const [logoId, setLogoId] = useState(settings.logoMediaId);
  const [size, setSize] = useState<LogoSize>(settings.logoSize);
  const [background, setBackground] = useState(settings.logoBackground);
  const [backgroundId, setBackgroundId] = useState(settings.logoBackgroundId);
  const [color, setColor] = useState(settings.logoBackgroundColor);
  const [style, setStyle] = useState<SlideStyle | null>(settings.logoStyle);
  const [busy, setBusy] = useState(false);

  const usable = media.filter((m) => !m.missing);
  const images = usable.filter((m) => m.kind === "image");
  const logo = images.find((m) => m.id === logoId) ?? null;
  const base: LogoScreen = {
    background: settings.logoBackground,
    size: settings.logoSize,
    showName: settings.logoShowName,
    caption: settings.logoCaption.trim(),
    text: "",
    style: null,
    color: settings.logoBackgroundColor,
  };
  // Teks otomatis (nama gereja + teks tambahan) mengikuti ada/tidaknya gambar logo.
  const automatic = defaultLogoText(base, settings.churchName, !!logo);
  const [text, setText] = useState(settings.logoText || automatic);
  const isAuto = text.trim() === automatic.trim();
  const config: LogoScreen = { ...base, size, background, color, style, text: isAuto ? "" : text.trim() };

  const add = async (kind: "image" | "any", apply: (id: number) => void) => {
    try {
      const added = await pickAndImportMedia(kind);
      if (!added) return;
      onMediaAdded(added);
      apply(added.id);
    } catch (e) {
      onError(String(e));
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const s = settings;
      const changes: Promise<void>[] = [];
      const put = <K extends keyof Settings>(key: K, value: Settings[K]) => {
        if (JSON.stringify(s[key]) !== JSON.stringify(value)) changes.push(saveSetting(key, value));
      };
      put("logoMediaId", logoId);
      put("logoSize", size);
      put("logoBackground", background === "media" && backgroundId == null ? "theme" : background);
      put("logoBackgroundId", backgroundId);
      put("logoBackgroundColor", color);
      put("logoStyle", style);
      put("logoText", isAuto ? "" : text.trim().slice(0, 500));
      await Promise.all(changes);
      onClose();
    } catch (e) {
      onError(String(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t("Ubah layar Logo")}
      onClose={onClose}
      className="cover-editor logo-editor"
      footer={
        <>
          <small className="muted">{t("Berlaku untuk tombol Logo, tombol L, dan remote HP.")}</small>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" disabled={busy} onClick={() => void save()}>
            {t("Simpan")}
          </button>
        </>
      }
    >
      <div className="cover-editor__grid">
        <div>
          <label className="field">
            {t("Teks")}
            <textarea rows={5} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} spellCheck={false} autoFocus />
          </label>
          <small className="hint">
            <code># {t("teks")}</code> = {t("baris besar (judul)")}. {t("Kosongkan untuk layar tanpa teks.")}
          </small>
          {!isAuto && (
            <p>
              <button type="button" className="linklike" onClick={() => setText(automatic)}>
                {t("Kembali ke teks otomatis (nama gereja)")}
              </button>
            </p>
          )}
        </div>
        <div className="logo-editor__preview">
          <LogoScreenView
            logo={logo}
            background={usable.find((m) => m.id === backgroundId) ?? null}
            churchName={settings.churchName}
            theme={settings.defaultTheme}
            common={{}}
            config={config}
          />
        </div>
      </div>

      <fieldset className="bg-fields">
        <legend>{t("Gambar logo")}</legend>
        <BackgroundPicker
          media={images}
          value={logoId}
          onChange={setLogoId}
          noneLabel={t("Tanpa gambar")}
          onAdd={() => void add("image", setLogoId)}
        />
        <label className="field logo-editor__size">
          {t("Ukuran logo")}
          <select value={size} onChange={(e) => setSize(e.target.value as LogoSize)} disabled={!logo}>
            <option value="small">{t("Kecil")}</option>
            <option value="medium">{t("Sedang")}</option>
            <option value="large">{t("Besar")}</option>
            <option value="full">{t("Penuh layar")}</option>
          </select>
        </label>
        <small className="hint">{t("PNG transparan paling rapi. GIF bergerak juga bisa dipakai.")}</small>
      </fieldset>

      <fieldset className="bg-fields">
        <legend>{t("Latar")}</legend>
        <div className="segmented" role="radiogroup" aria-label={t("Latar")}>
          {(
            [
              ["theme", t("Latar tema")],
              ["black", t("Hitam polos")],
              ["color", t("Warna")],
              ["media", t("Gambar / video")],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={background === k}
              className={background === k ? "is-active" : ""}
              onClick={() => {
                setBackground(k);
                if (k === "media" && backgroundId == null) {
                  const first = usable[0];
                  if (first) setBackgroundId(first.id);
                  else void add("any", setBackgroundId);
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {background === "color" && (
          <div className="bg-fields__colors">
            <input type="color" value={color} aria-label={t("Warna latar")} onChange={(e) => setColor(e.target.value)} />
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={color === c ? "bg-fields__swatch is-active" : "bg-fields__swatch"}
                style={{ background: c }}
                aria-label={c}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
        )}
        {background === "media" && (
          <>
            <BackgroundPicker
              media={usable}
              value={backgroundId}
              onChange={(id) => id != null && setBackgroundId(id)}
              onAdd={() => void add("any", setBackgroundId)}
            />
            <small className="hint">{t("Video diputar berulang (loop) tanpa suara. GIF bergerak juga bisa dipakai.")}</small>
          </>
        )}
      </fieldset>

      <SlideStyleFields value={style} onChange={setStyle} />
    </Modal>
  );
}
