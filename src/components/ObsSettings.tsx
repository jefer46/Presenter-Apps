import { useEffect, useState } from "react";
import { api, type ObsStatus } from "../lib/api";
import { fontByName } from "../lib/display";
import { t } from "../lib/i18n";
import { DEFAULT_OBS_LOOK, type ObsLook } from "../lib/obs";
import { saveSetting, type Settings } from "../lib/settings";
import type { LiveState } from "../lib/types";
import { ObsView } from "./ObsView";

const SAMPLES: Record<"song" | "bible" | "liturgy", LiveState> = {
  song: { mode: "normal", slide: { text: "Baris pertama lagu pujian\nBaris kedua lagu pujian", label: "", title: "", songTitle: "Judul Lagu", songCode: "KJ 1", layout: "content" } },
  bible: {
    mode: "normal",
    slide: { text: "Contoh ayat yang cukup panjang, supaya terlihat bagaimana teks dibungkus menjadi beberapa baris di layar siaran.", label: "", title: "", caption: "Mazmur 1:1", layout: "content" },
  },
  liturgy: { mode: "normal", slide: { text: "P: Kalimat pelayan\nJ: Jawaban jemaat", label: "", title: "", layout: "content" } },
};

/** Pengaturan → OBS / live streaming. */
export function ObsSettings({ settings, onError }: { settings: Settings; onError: (e: unknown) => void }) {
  const [status, setStatus] = useState<ObsStatus | null>(null);
  const [look, setLook] = useState<ObsLook>(settings.obsLook);
  const [sample, setSample] = useState<keyof typeof SAMPLES>("song");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => api.obsStatus().then((s) => alive && setStatus(s)).catch(onError);
    void load();
    const timer = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [onError, settings.obsEnabled]);

  // Disimpan sesaat setelah berhenti mengubah (penggeser dan pemilih warna).
  useEffect(() => {
    if (JSON.stringify(look) === JSON.stringify(settings.obsLook)) return;
    const timer = setTimeout(() => void saveSetting("obsLook", look).catch(onError), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look]);

  const set = (patch: Partial<ObsLook>) => setLook((l) => ({ ...l, ...patch }));
  const copy = () =>
    void navigator.clipboard
      .writeText(status?.url ?? "")
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(onError);

  const choice = <K extends "style" | "position" | "align">(key: K, label: string, options: [ObsLook[K], string][]) => (
    <div className="field">
      {label}
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([id, name]) => (
          <button key={id} type="button" role="radio" aria-checked={look[key] === id} className={look[key] === id ? "is-active" : undefined} onClick={() => set({ [key]: id } as Partial<ObsLook>)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
  const slider = (key: "size" | "margin" | "boxOpacity", label: string, min: number, max: number, step: number) => (
    <label className="field">
      {label}
      <input type="range" min={min} max={max} step={step} value={look[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} />
    </label>
  );
  const color = (key: "boxColor" | "textColor" | "accentColor", label: string) => (
    <label className="obs-settings__color">
      <input type="color" value={look[key]} onChange={(e) => set({ [key]: e.target.value })} />
      {label}
    </label>
  );

  return (
    <section className="settings__section obs-settings">
      <h3>{t("OBS / live streaming")}</h3>
      <label className="checkbox">
        <input type="checkbox" checked={settings.obsEnabled} onChange={(e) => void saveSetting("obsEnabled", e.target.checked).catch(onError)} />
        {t("Nyalakan tampilan teks untuk OBS di komputer ini")}
      </label>
      {settings.obsEnabled && status && (
        <div className="obs-settings__address">
          {status.running ? (
            <>
              <code>{status.url}</code>
              <button type="button" onClick={copy}>
                {copied ? t("Tersalin") : t("Salin alamat")}
              </button>
              <span className={status.connected ? "obs-settings__state is-ok" : "obs-settings__state"}>
                {status.connected ? t("Terhubung: halaman sedang dibuka") : t("Belum dibuka di OBS")}
              </span>
            </>
          ) : (
            <p className="error-text">{status.error ?? t("Tampilan OBS belum berjalan.")}</p>
          )}
        </div>
      )}
      <ol className="obs-settings__steps">
        <li>{t("Di OBS: Sources → + → Browser.")}</li>
        <li>{t("Tempel alamat di atas ke kolom URL, lalu isi Width 1920 dan Height 1080.")}</li>
        <li>{t("Letakkan sumber ini di atas kamera. Latarnya transparan, jadi hanya teks yang terlihat.")}</li>
      </ol>
      <p className="hint">{t("OBS harus berjalan di komputer yang sama dengan RISEN. Saat layar hitam, teks disembunyikan, logo, hitung mundur, atau foto/video, teks di OBS ikut hilang.")}</p>

      <div className="obs-settings__preview">
        <ObsView live={SAMPLES[sample]} look={look} font={fontByName(settings.slideFont)?.family} />
      </div>
      <div className="segmented" role="radiogroup" aria-label={t("Contoh isi")}>
        {(
          [
            ["song", t("Lagu")],
            ["bible", t("Alkitab")],
            ["liturgy", t("Liturgi")],
          ] as const
        ).map(([id, name]) => (
          <button key={id} type="button" role="radio" aria-checked={sample === id} className={sample === id ? "is-active" : undefined} onClick={() => setSample(id)}>
            {name}
          </button>
        ))}
      </div>

      <div className="obs-settings__grid">
        {choice("style", t("Bentuk"), [
          ["bar", t("Pita penuh")],
          ["card", t("Kotak")],
          ["plain", t("Teks saja")],
        ])}
        {choice("position", t("Letak"), [
          ["bottom", t("Bawah")],
          ["top", t("Atas")],
        ])}
        {choice("align", t("Rata teks"), [
          ["left", t("Kiri")],
          ["center", t("Tengah")],
        ])}
        {slider("size", t("Ukuran huruf"), 3, 10, 0.25)}
        {slider("margin", t("Jarak dari tepi"), 0, 20, 1)}
        {look.style !== "plain" && slider("boxOpacity", t("Kepekatan kotak"), 0, 100, 5)}
      </div>
      <div className="obs-settings__colors">
        {color("textColor", t("Teks"))}
        {color("accentColor", t("Judul dan garis"))}
        {look.style !== "plain" && color("boxColor", t("Kotak"))}
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={look.title} onChange={(e) => set({ title: e.target.checked })} />
        {t("Tampilkan judul lagu dan referensi ayat")}
      </label>
      <label className="checkbox">
        <input type="checkbox" checked={look.cover} onChange={(e) => set({ cover: e.target.checked })} />
        {t("Tampilkan teks sampul dan penutup")}
      </label>
      <button type="button" className="linklike" onClick={() => setLook(DEFAULT_OBS_LOOK)}>
        {t("Kembalikan ke bawaan")}
      </button>
    </section>
  );
}
