import { useEffect, useState } from "react";
import { api, onDisplayChange, type DisplayStatus } from "../lib/api";
import { saveSetting, type Settings } from "../lib/settings";
import type { Media, MonitorInfo } from "../lib/types";
import { Modal } from "./Modal";
import { RemoteSettings } from "./RemoteSettings";
import { t } from "../lib/i18n";

interface Props {
  settings: Settings;
  media: Media[];
  onError: (e: unknown) => void;
  onClose: () => void;
  onTransitions: () => void;
}

function monitorLabel(m: MonitorInfo, i: number): string {
  return `${t(m.primary ? "Monitor {n} (utama)" : "Monitor {n}", { n: i + 1 })} — ${m.width}×${m.height}`;
}

export function SettingsDialog({ settings, media, onError, onClose, onTransitions }: Props) {
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [status, setStatus] = useState<DisplayStatus | null>(null);
  const [churchName, setChurchName] = useState(settings.churchName);

  useEffect(() => {
    const load = () => {
      api.listMonitors().then(setMonitors).catch(onError);
      api.displayStatus().then(setStatus).catch(onError);
    };
    load();
    const unlisten = onDisplayChange((s) => {
      setStatus(s);
      api.listMonitors().then(setMonitors).catch(onError);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [onError]);

  const save = <K extends keyof Settings>(key: K, value: Settings[K], reposition = false) =>
    saveSetting(key, value)
      .then(() => (reposition && status?.outputOpen ? api.outputReposition() : undefined))
      .catch(onError);

  const images = media.filter((m) => m.kind === "image" && !m.missing);

  return (
    <Modal title={t("Pengaturan")} onClose={onClose} className="settings">
      <section className="settings__section">
        <h3>{t("Layar proyektor")}</h3>
        <div className={status?.extended ? "display-status display-status--ok" : "display-status"}>
          {status ? (
            status.extended ? (
              <>
                <strong>{t("{n} monitor terdeteksi — mode Extend (Perluas).", { n: status.monitorCount })}</strong> {t("Kendali tetap di layar ini, slide tampil layar penuh di monitor proyektor.")}
              </>
            ) : (
              <>
                <strong>{t("1 layar terdeteksi — mode Duplicate (Duplikat) atau proyektor belum terhubung.")}</strong> {t("Penonton melihat layar yang sama dengan operator.")}
              </>
            )
          ) : (
            t("Memeriksa monitor…")
          )}
        </div>
        <p className="muted hint">
          {t("Di Windows tekan")} <kbd>Win</kbd>+<kbd>P</kbd> {t("lalu pilih")} <strong>{t("Extend / Perluas")}</strong> {t("(disarankan) agar jemaat hanya melihat slide. Perubahan mode terdeteksi otomatis dalam beberapa detik.")}
        </p>

        <div className="settings__grid">
          <label className="field">
            {t("Monitor proyektor")}
            <select value={settings.outputMonitor} onChange={(e) => void save("outputMonitor", e.target.value, true)}>
              <option value="auto">{t("Otomatis — monitor kedua (disarankan)")}</option>
              {monitors.map((m, i) => (
                <option key={m.name} value={m.name}>
                  {monitorLabel(m, i)}
                </option>
              ))}
              <option value="window">{t("Selalu jendela biasa")}</option>
            </select>
          </label>
          <label className="field">
            {t("Layar panggung (pemusik/pemimpin)")}
            <select value={settings.stageMonitor} onChange={(e) => void save("stageMonitor", e.target.value)}>
              <option value="window">{t("Jendela biasa")}</option>
              {monitors.map((m, i) => (
                <option key={m.name} value={m.name}>
                  {monitorLabel(m, i)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.outputAutostart}
            onChange={(e) => void save("outputAutostart", e.target.checked)}
          />
          {t("Langsung tampilkan proyektor di monitor kedua saat terdeteksi (mode Extend), tanpa menekan tombol")}
        </label>

        <fieldset className="settings__radios">
          <legend>{t("Bila hanya satu layar (mode Duplicate)")}</legend>
          <label className="checkbox">
            <input
              type="radio"
              name="single"
              checked={settings.singleScreen === "window"}
              onChange={() => void save("singleScreen", "window", true)}
            />
            <span>
              <strong>{t("Jendela kecil")}</strong> {t("— layar operator tetap terlihat (untuk latihan atau persiapan)")}
            </span>
          </label>
          <label className="checkbox">
            <input
              type="radio"
              name="single"
              checked={settings.singleScreen === "fullscreen"}
              onChange={() => void save("singleScreen", "fullscreen", true)}
            />
            <span>
              <strong>{t("Layar penuh")}</strong> {t("— jemaat hanya melihat slide. Kendalikan dengan panah/Spasi/clicker; tekan")}{" "}
              <kbd>Esc</kbd> {t("untuk kembali ke layar operator,")} <kbd>F5</kbd> {t("untuk menayangkan lagi.")}
            </span>
          </label>
        </fieldset>
        {status?.outputOpen && (
          <button type="button" onClick={() => void api.outputReposition().catch(onError)}>
            {t("Terapkan sekarang ke jendela proyektor")}
          </button>
        )}
      </section>

      <section className="settings__section">
        <h3>{t("Tampilan aplikasi")}</h3>
        <div className="settings__grid">
          <label className="field">
            {t("Tema aplikasi")}
            <select
              value={settings.uiTheme}
              onChange={(e) => void save("uiTheme", e.target.value as Settings["uiTheme"])}
            >
              <option value="dark">{t("Gelap")}</option>
              <option value="light">{t("Terang")}</option>
              <option value="system">{t("Ikuti Windows")}</option>
            </select>
            <span className="hint">{t("Hanya layar operator; tampilan proyektor mengikuti tema slide.")}</span>
          </label>
          <label className="field">
            {t("Bahasa / Language")}
            <select
              value={settings.uiLanguage}
              onChange={(e) => void save("uiLanguage", e.target.value === "en" ? "en" : "id")}
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
            <span className="hint">{t("Menu, tombol, dan pesan aplikasi. Isi slide tidak diterjemahkan.")}</span>
          </label>
        </div>
      </section>

      <section className="settings__section">
        <h3>{t("Teks dan slide")}</h3>
        <div className="settings__grid settings__grid--3">
          <label className="field">
            {t("Ukuran teks maksimum")}
            <select value={settings.textScale} onChange={(e) => void save("textScale", Number(e.target.value))}>
              <option value={0.8}>{t("Kecil (80%)")}</option>
              <option value={0.9}>{t("Agak kecil (90%)")}</option>
              <option value={1}>{t("Normal")}</option>
              <option value={1.15}>{t("Besar (115%)")}</option>
              <option value={1.3}>{t("Sangat besar (130%)")}</option>
              <option value={1.4}>{t("Maksimal (140%)")}</option>
            </select>
            <small>{t("Teks panjang tetap diperkecil otomatis agar muat.")}</small>
          </label>
          <label className="field">
            {t("Baris lirik per slide")}
            <select value={settings.lyricLines} onChange={(e) => void save("lyricLines", Number(e.target.value))}>
              {[2, 3, 4, 5, 6, 8].map((n) => (
                <option key={n} value={n}>
                  {t("{n} baris", { n })}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            {t("Transisi")}
            <button type="button" onClick={onTransitions}>
              {t("Atur transisi…")}
            </button>
            <small>{t("Efek teks, efek ganti latar/mode, dan durasinya.")}</small>
          </div>
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.songTitle}
            onChange={(e) => void save("songTitle", e.target.checked)}
          />
          {t("Tampilkan judul lagu (dengan nomor, mis. KJ 54) di atas setiap slide lirik")}
        </label>
      </section>

      <RemoteSettings settings={settings} onError={onError} />

      <section className="settings__section">
        <h3>{t("Gereja dan logo")}</h3>
        <div className="settings__grid">
          <label className="field">
            {t("Nama gereja / jemaat")}
            <input
              value={churchName}
              onChange={(e) => setChurchName(e.target.value)}
              onBlur={() => churchName !== settings.churchName && void save("churchName", churchName.trim())}
              placeholder={t("mis. GMIM Jemaat …")}
            />
            <small>{t("Tampil di layar logo bila belum ada gambar logo.")}</small>
          </label>
          <label className="field">
            {t("Gambar logo (tombol L)")}
            <select
              value={settings.logoMediaId ?? ""}
              onChange={(e) => void save("logoMediaId", e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">{t("— Tanpa gambar (nama gereja) —")}</option>
              {images.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <small>{t("Impor gambar logo di tab Media.")}</small>
          </label>
        </div>
      </section>
    </Modal>
  );
}
