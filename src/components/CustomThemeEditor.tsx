import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { PREVIEW_THEME_ID, setPreviewTheme } from "../lib/customThemes";
import { SLIDE_FONTS } from "../lib/display";
import { pickAndImportMedia } from "../lib/mediaImport";
import type { CustomTheme, CustomThemeConfig, Media, SlideLayout } from "../lib/types";
import { BackgroundPicker } from "./BackgroundPicker";
import { ColorField } from "./FreeSlideEditor";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
import { t } from "../lib/i18n";

interface Props {
  /** null = tema baru. */
  theme: CustomTheme | null;
  media: Media[];
  samples: Record<Exclude<SlideLayout, "reading">, { text: string; caption?: string }>;
  onMediaAdded: (media: Media) => void;
  onError: (message: string) => void;
  onSaved: (theme: CustomTheme) => void;
  onClose: () => void;
}

const LAYOUTS: [Exclude<SlideLayout, "reading">, string][] = [
  ["cover", "Sampul"],
  ["content", "Isi"],
  ["closing", "Penutup"],
];

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "is-active" : ""} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Membuat atau mengubah "Tema Saya" dari gambar/video sendiri. */
export function CustomThemeEditor({ theme, media, samples, onMediaAdded, onError, onSaved, onClose }: Props) {
  const [name, setName] = useState(theme?.name ?? "");
  const [config, setConfig] = useState<CustomThemeConfig>(
    theme?.config ?? { mediaId: media.find((m) => !m.missing && m.kind === "image")?.id ?? null, dim: 15, position: "center", shadow: true, tone: "dark" },
  );
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<CustomThemeConfig>) => setConfig((c) => ({ ...c, ...patch }));

  // Pratinjau memakai tema sementara yang terdaftar dengan id khusus.
  setPreviewTheme(config, name || t("Tema baru"), media);
  useEffect(() => () => setPreviewTheme(null, "", media), [media]);

  // Nama tidak tampil di slide: pratinjau hanya digambar ulang bila tampilannya berubah.
  const preview = useMemo(
    () => (
      <div className="custom-theme-editor__preview">
        {LAYOUTS.map(([layout, label]) => (
          <figure key={layout}>
            <SlideRenderer theme={PREVIEW_THEME_ID} layout={layout} motion {...samples[layout]} />
            <figcaption>{t(label)}</figcaption>
          </figure>
        ))}
      </div>
    ),
    [config, samples, media],
  );

  const upload = async (field: "mediaId" | "contentMediaId") => {
    try {
      const added = await pickAndImportMedia();
      if (!added) return;
      onMediaAdded(added);
      set({ [field]: added.id });
    } catch (e) {
      onError(String(e));
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = await api.saveCustomTheme({ id: theme?.id ?? null, name: name.trim(), config });
      onSaved(saved);
    } catch (e) {
      onError(String(e));
      setSaving(false);
    }
  };

  const canSave = !!name.trim() && config.mediaId != null && !saving;

  return (
    <Modal
      title={theme ? t("Ubah tema “{name}”", { name: theme.name }) : t("Buat tema dari gambar sendiri")}
      onClose={onClose}
      className="custom-theme-editor"
      footer={
        <>
          <span className="muted">{t("Gambar tetap di pustaka media komputer ini; tema hanya menyimpan pilihannya.")}</span>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" disabled={!canSave} onClick={() => void save()}>
            {t("Simpan tema")}
          </button>
        </>
      }
    >
      <div className="custom-theme-editor__grid">
        <div className="custom-theme-editor__fields">
          <label className="field">
            {t("Nama tema")}
            <input value={name} maxLength={60} placeholder={t("mis. Salib Biru")} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <div className="field">
            <span>{t("Gambar/video latar (sampul dan penutup)")}</span>
            <BackgroundPicker media={media} value={config.mediaId ?? null} onChange={(id) => set({ mediaId: id })} onAdd={() => void upload("mediaId")} />
          </div>
          <div className="field">
            <span>{t("Latar slide isi")}</span>
            <BackgroundPicker
              media={media}
              value={config.contentMediaId ?? null}
              onChange={(id) => set({ contentMediaId: id })}
              noneLabel={t("Sama dengan sampul")}
              onAdd={() => void upload("contentMediaId")}
            />
          </div>
          <label className="free-range">
            <span>
              {t("Gelapkan latar")} <output>{config.dim ?? 0}%</output>
            </span>
            <input type="range" min={0} max={80} step={5} value={config.dim ?? 0} onChange={(e) => set({ dim: Number(e.target.value) })} />
          </label>
          <Segmented
            label={t("Letak teks")}
            value={config.position ?? "center"}
            options={[
              ["left", t("Kiri")],
              ["center", t("Tengah")],
              ["right", t("Kanan")],
            ]}
            onChange={(position) => set({ position })}
          />
          <Segmented
            label={t("Letak tegak")}
            value={config.vertical ?? "middle"}
            options={[
              ["top", t("Atas")],
              ["middle", t("Tengah")],
              ["bottom", t("Bawah")],
            ]}
            onChange={(vertical) => set({ vertical })}
          />
          <Segmented
            label={t("Warna dasar teks")}
            value={config.tone ?? "dark"}
            options={[
              ["dark", t("Terang (latar gelap)")],
              ["light", t("Gelap (latar terang)")],
            ]}
            onChange={(tone) => set({ tone })}
          />
          <ColorField label={t("Warna teks")} value={config.textColor} noneLabel={t("Otomatis")} onChange={(textColor) => set({ textColor })} />
          <ColorField label={t("Warna judul")} value={config.headingColor} noneLabel={t("Otomatis")} onChange={(headingColor) => set({ headingColor })} />
          <ColorField label={t("Warna aksen")} value={config.accentColor} noneLabel={t("Otomatis")} onChange={(accentColor) => set({ accentColor })} />
          <div className="custom-theme-editor__fonts">
            <label className="field">
              {t("Huruf isi")}
              <select value={config.font ?? ""} onChange={(e) => set({ font: e.target.value || null })}>
                <option value="">{t("Bawaan")}</option>
                {SLIDE_FONTS.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t("Huruf judul")}
              <select value={config.titleFont ?? ""} onChange={(e) => set({ titleFont: e.target.value || null })}>
                <option value="">{t("Sama dengan isi")}</option>
                {SLIDE_FONTS.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="free-check">
            <input type="checkbox" checked={config.shadow !== false} onChange={(e) => set({ shadow: e.target.checked })} />
            {t("Bayangan teks (lebih terbaca di atas foto)")}
          </label>
        </div>
        {preview}
      </div>
    </Modal>
  );
}
