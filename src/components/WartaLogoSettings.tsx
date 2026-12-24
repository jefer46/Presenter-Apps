import { useEffect, useState } from "react";
import { saveSetting, type Settings, type WartaLogoRule } from "../lib/settings";
import type { Media } from "../lib/types";
import { pickAndImportMedia } from "../lib/mediaImport";
import { mediaUrl } from "../lib/media";
import { t } from "../lib/i18n";
import { Icon } from "./Icon";

interface Props {
  settings: Settings;
  media: Media[];
  onMediaAdded: (media: Media) => void;
  onError: (e: unknown) => void;
}

/** Pengaturan → Logo Warta: logo otomatis per kata kunci nama ibadah (WKI, PKB, Lansia, …). */
export function WartaLogoSettings({ settings, media, onMediaAdded, onError }: Props) {
  const [rules, setRules] = useState<WartaLogoRule[]>(settings.wartaLogos);
  useEffect(() => setRules(settings.wartaLogos), [settings.wartaLogos]);
  const images = media.filter((m) => m.kind === "image" && !m.missing);

  const save = (next: WartaLogoRule[]) => {
    setRules(next);
    void saveSetting("wartaLogos", next).catch(onError);
  };
  const setRule = (i: number, patch: Partial<WartaLogoRule>, persist = true) => {
    const next = rules.map((r, j) => (j === i ? { ...r, ...patch } : r));
    if (persist) save(next);
    else setRules(next);
  };
  const upload = async (i: number) => {
    try {
      const added = await pickAndImportMedia("image");
      if (!added) return;
      onMediaAdded(added);
      setRule(i, { mediaId: added.id });
    } catch (e) {
      onError(e);
    }
  };

  return (
    <section className="settings__section">
      <h3>{t("Logo Warta")}</h3>
      <p className="muted">
        {t(
          "Ibadah di Warta Jemaat yang namanya memuat kata kunci otomatis memakai logonya, mis. “IBADAH WKI” memakai logo WKI. Logo tetap bisa diganti di tiap ibadah pada editor Warta.",
        )}
      </p>
      <div className="warta-logos">
        <div className="warta-logos__head">
          <span>{t("Kata kunci")}</span>
          <span>{t("Logo")}</span>
          <span />
        </div>
        {rules.map((r, i) => {
          const img = images.find((m) => m.id === r.mediaId);
          return (
            <div key={i} className="warta-logos__row">
              <input
                value={r.keyword}
                onChange={(e) => setRule(i, { keyword: e.target.value.toUpperCase() }, false)}
                onBlur={() => save(rules)}
                placeholder={t("mis. WKI")}
                aria-label={t("Kata kunci")}
              />
              <span className="warta-logos__logo">
                <span className="warta-logo__box">{img ? <img src={mediaUrl(img.path)} alt="" /> : <Icon name="image" size={18} />}</span>
                <select
                  value={r.mediaId ?? ""}
                  onChange={(e) => setRule(i, { mediaId: e.target.value ? Number(e.target.value) : null })}
                  aria-label={t("Logo")}
                >
                  <option value="">{t("— Belum ada (logo gereja) —")}</option>
                  {images.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => void upload(i)}>
                  {t("Unggah…")}
                </button>
              </span>
              <button type="button" className="warta-ib" onClick={() => save(rules.filter((_, j) => j !== i))} title={t("Hapus kata kunci")}>
                <Icon name="trash" size={13} />
              </button>
            </div>
          );
        })}
        <p>
          <button type="button" onClick={() => save([...rules, { keyword: "", mediaId: null }])}>
            {t("+ Kata kunci")}
          </button>
        </p>
      </div>
      <small className="muted">
        {t("Kata kunci harus kata utuh di nama ibadah. Kata kunci yang lebih panjang didahulukan, mis. “PEMUDA WILAYAH” sebelum “PEMUDA”.")}
      </small>
    </section>
  );
}
