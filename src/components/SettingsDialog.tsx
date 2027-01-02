import { LogoScreenView } from "./LiveView";
import { useEffect, useState } from "react";
import { api, onDisplayChange, type DisplayStatus } from "../lib/api";
import { ASPECT_RATIOS, CORNERS, MESSAGE_STYLES, saveSetting, type Corner, type MessageStyle, type Settings } from "../lib/settings";
import { SLIDE_FONTS } from "../lib/display";
import type { Media, MonitorInfo } from "../lib/types";
import { Modal } from "./Modal";
import { pickAndImportMedia } from "../lib/mediaImport";
import { ObsSettings } from "./ObsSettings";
import { RemoteSettings } from "./RemoteSettings";
import { isTablet } from "../lib/bridge";
import { WartaLogoSettings } from "./WartaLogoSettings";
import { DesignFields } from "./DesignFields";
import { t } from "../lib/i18n";

interface Props {
  settings: Settings;
  media: Media[];
  onError: (e: unknown) => void;
  onClose: () => void;
  onTransitions: () => void;
  /** Membuka editor layar Logo (dialog pengaturan ditutup). */
  onEditLogo: () => void;
  onMediaAdded: (media: Media) => void;
  /** Bagian yang dibuka (menu Pengaturan → …). */
  section?: SettingsSection;
}

/** Pengaturan ditampilkan per bagian, supaya tidak terlalu banyak sekaligus. */
export type SettingsSection = "display" | "app" | "slide" | "message" | "props" | "remote" | "church" | "warta" | "obs";

export const SETTINGS_SECTIONS: { id: SettingsSection; label: string; hint: string }[] = [
  { id: "display", label: "Layar proyektor", hint: "Monitor, Extend/Duplicate, layar panggung" },
  { id: "slide", label: "Teks dan slide", hint: "Ukuran huruf, baris lirik, rasio, transisi" },
  { id: "message", label: "Pesan di layar", hint: "Gaya, ukuran, dan kecepatan pesan berjalan" },
  { id: "props", label: "Props di pojok layar", hint: "Logo kecil dan jam di pojok" },
  { id: "church", label: "Gereja dan logo", hint: "Nama gereja dan layar logo" },
  { id: "warta", label: "Logo Warta", hint: "Logo otomatis per ibadah: WKI, PKB, Lansia, …" },
  { id: "remote", label: "Remote HP (Android)", hint: "Kendali slide dari ponsel" },
  { id: "obs", label: "OBS / live streaming", hint: "Lirik di bawah layar siaran, latar transparan" },
  { id: "app", label: "Tampilan aplikasi", hint: "Tema gelap/terang dan bahasa" },
];

let lastSection: SettingsSection = "display";

const MESSAGE_STYLE_LABELS: Record<MessageStyle, string> = {
  red: "Merah (peringatan)",
  dark: "Gelap",
  gold: "Emas",
  blue: "Biru",
  light: "Terang",
  glass: "Kaca transparan",
};

const CORNER_LABELS: Record<Corner, string> = {
  "top-left": "Kiri atas",
  "top-right": "Kanan atas",
  "bottom-left": "Kiri bawah",
  "bottom-right": "Kanan bawah",
};

const RATIO_LABELS: Record<string, string> = {
  "16:9": "16:9 (layar lebar, TV, proyektor modern)",
  "16:10": "16:10 (laptop, sebagian proyektor)",
  "4:3": "4:3 (proyektor lama)",
};

function monitorLabel(m: MonitorInfo, i: number): string {
  return `${t(m.primary ? "Monitor {n} (utama)" : "Monitor {n}", { n: i + 1 })} — ${m.width}×${m.height}`;
}

/** Pilihan ukuran huruf seragam (cqh = persen tinggi slide). */
const UNIFORM_SIZES: { value: number; name: string }[] = [
  { value: 4.5, name: "Kecil" },
  { value: 5.25, name: "Agak kecil" },
  { value: 6, name: "Sedang" },
  { value: 7, name: "Besar" },
  { value: 8, name: "Sangat besar" },
  { value: 9, name: "Maksimal" },
];

export function SettingsDialog({ settings, media, onError, onClose, onTransitions, onEditLogo, onMediaAdded, section: initialSection }: Props) {
  const [section, setSectionState] = useState<SettingsSection>(initialSection ?? lastSection);
  const setSection = (next: SettingsSection) => {
    lastSection = next;
    setSectionState(next);
  };
  useEffect(() => {
    if (initialSection) {
      lastSection = initialSection;
      setSectionState(initialSection);
    }
  }, [initialSection]);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [status, setStatus] = useState<DisplayStatus | null>(null);
  const [churchName, setChurchName] = useState(settings.churchName);
  const uniform = settings.fontMode === "uniform";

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

  /** Menyalin gambar dari komputer ke Media lalu memakainya sebagai logo. */
  const upload = async (key: "logoMediaId" | "propLogoId") => {
    try {
      const added = await pickAndImportMedia("image");
      if (!added) return;
      onMediaAdded(added);
      await save(key, added.id);
    } catch (e) {
      onError(e);
    }
  };

  return (
    <Modal title={t("Pengaturan")} onClose={onClose} className="settings">
      <div className="settings__layout">
      <nav className="settings__nav" aria-label={t("Bagian pengaturan")}>
        {SETTINGS_SECTIONS.filter((x) => x.id !== "obs" || !isTablet).map((x) => (
          <button
            key={x.id}
            type="button"
            className={x.id === section ? "settings__nav-item is-active" : "settings__nav-item"}
            aria-current={x.id === section ? "page" : undefined}
            onClick={() => setSection(x.id)}
          >
            <strong>{t(x.label)}</strong>
            <small>{t(x.hint)}</small>
          </button>
        ))}
      </nav>
      <div className="settings__page" key={section}>
      {section === "display" && (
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
      )}

      {section === "app" && (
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
      )}

      {section === "slide" && (
      <section className="settings__section">
        <h3>{t("Teks dan slide")}</h3>
        <div className="settings__grid settings__grid--3">
          <label className="field">
            {t("Ukuran teks maksimum")}
            <select
              value={settings.textScale}
              disabled={uniform}
              onChange={(e) => void save("textScale", Number(e.target.value))}
            >
              <option value={0.8}>{t("Kecil (80%)")}</option>
              <option value={0.9}>{t("Agak kecil (90%)")}</option>
              <option value={1}>{t("Normal")}</option>
              <option value={1.15}>{t("Besar (115%)")}</option>
              <option value={1.3}>{t("Sangat besar (130%)")}</option>
              <option value={1.4}>{t("Maksimal (140%)")}</option>
            </select>
            <small>{uniform ? t("Tidak dipakai: ukuran huruf seragam aktif.") : t("Teks panjang tetap diperkecil otomatis agar muat.")}</small>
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
        <div className="settings__grid settings__grid--3">
          <label className="field">
            {t("Rasio layar")}
            <select
              value={settings.aspectRatio}
              onChange={(e) => void save("aspectRatio", e.target.value as Settings["aspectRatio"], true)}
            >
              {ASPECT_RATIOS.map((r) => (
                <option key={r} value={r}>
                  {t(RATIO_LABELS[r])}
                </option>
              ))}
            </select>
            <small>{t("Samakan dengan layar proyektor agar tidak ada pinggiran hitam.")}</small>
          </label>
          <label className="field">
            {t("Jenis huruf bawaan")}
            <select
              value={settings.slideFont}
              style={{ fontFamily: SLIDE_FONTS.find((f) => f.name === settings.slideFont)?.family }}
              onChange={(e) => void save("slideFont", e.target.value)}
            >
              <option value="">{t("Ikuti tema")}</option>
              {SLIDE_FONTS.map((f) => (
                <option key={f.name} value={f.name} style={{ fontFamily: f.family }}>
                  {f.name}
                </option>
              ))}
            </select>
            <small>{t("Dipakai di semua slide, kecuali butir yang punya huruf sendiri.")}</small>
          </label>
          <div className="field">
            {t("Garis tepi huruf (outline)")}
            <span className="style-fields__color">
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!settings.textOutline}
                  onChange={(e) => void save("textOutline", e.target.checked ? "#000000" : "")}
                />
                {t("Pakai garis tepi")}
              </label>
              {settings.textOutline && (
                <>
                  <input
                    type="color"
                    value={settings.textOutline}
                    onChange={(e) => void save("textOutline", e.target.value)}
                    aria-label={t("Warna garis tepi")}
                  />
                  <input
                    type="range"
                    min={1}
                    max={15}
                    step={0.5}
                    value={settings.textOutlineWidth}
                    onChange={(e) => void save("textOutlineWidth", Number(e.target.value))}
                    aria-label={t("Tebal garis tepi")}
                    title={t("Tebal garis tepi")}
                  />
                </>
              )}
            </span>
            <small>{t("Garis di sekeliling huruf agar terbaca di latar terang/ramai. Bisa diatur lagi per butir.")}</small>
          </div>
          <label className="field">
            {t("Ukuran huruf minimum")}
            <select
              value={settings.minFontSize}
              disabled={uniform}
              onChange={(e) => void save("minFontSize", e.target.value as Settings["minFontSize"])}
            >
              <option value="off">{t("Mati (perkecil saja)")}</option>
              <option value="small">{t("Kecil")}</option>
              <option value="medium">{t("Sedang")}</option>
              <option value="large">{t("Besar")}</option>
            </select>
            <small>
              {uniform
                ? t("Tidak dipakai: ukuran huruf seragam aktif.")
                : t("Teks yang akan tampil lebih kecil dari ini dipecah ke slide berikutnya.")}
            </small>
          </label>
        </div>
        <div className={uniform ? "settings__uniform is-on" : "settings__uniform"}>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={uniform}
              onChange={(e) => void save("fontMode", e.target.checked ? "uniform" : "auto")}
            />
            {t("Ukuran huruf seragam di semua slide")}
          </label>
          <select
            value={settings.uniformFontSize}
            disabled={!uniform}
            aria-label={t("Ukuran huruf seragam")}
            onChange={(e) => void save("uniformFontSize", Number(e.target.value))}
          >
            {UNIFORM_SIZES.map((s) => (
              <option key={s.value} value={s.value}>
                {t("{name} · ±{px} px di layar 1080p", { name: t(s.name), px: Math.round(s.value * 10.8) })}
              </option>
            ))}
          </select>
          <small>
            {t(
              "Semua slide isi memakai ukuran yang sama, termasuk slide yang teksnya pendek. Teks yang tidak muat dipindah ke slide berikutnya; judul lagu dan tanda P, J, P+J tetap tampil di slide lanjutan.",
            )}
          </small>
        </div>
        <h3>{t("Warna P, J, P+J dan judul lagu")}</h3>
        <small>{t("Berlaku di semua slide, kecuali butir atau slide yang punya pilihan sendiri.")}</small>
        <DesignFields value={settings.slideDesign} parts={["roles", "song"]} isDefault onChange={(design) => void save("slideDesign", design)} />
      </section>
      )}

      {section === "message" && (
      <section className="settings__section">
        <h3>{t("Pesan di layar")}</h3>
        <div className="settings__grid settings__grid--3">
          <label className="field">
            {t("Ukuran pesan")}
            <select
              value={settings.messageSize}
              onChange={(e) => void save("messageSize", e.target.value as Settings["messageSize"])}
            >
              <option value="small">{t("Kecil")}</option>
              <option value="medium">{t("Sedang")}</option>
              <option value="large">{t("Besar")}</option>
            </select>
          </label>
          <label className="field">
            {t("Kecepatan gulir")}
            <select
              value={settings.messageSpeed}
              onChange={(e) => void save("messageSpeed", e.target.value as Settings["messageSpeed"])}
            >
              <option value="slow">{t("Lambat")}</option>
              <option value="normal">{t("Normal")}</option>
              <option value="fast">{t("Cepat")}</option>
            </select>
          </label>
          <label className="field">
            {t("Cara tampil")}
            <select
              value={settings.messageMotion}
              onChange={(e) => void save("messageMotion", e.target.value as Settings["messageMotion"])}
            >
              <option value="auto">{t("Otomatis (pesan pendek diam, panjang bergulir)")}</option>
              <option value="scroll">{t("Selalu bergulir")}</option>
              <option value="static">{t("Selalu diam")}</option>
            </select>
          </label>
          <label className="field">
            {t("Posisi")}
            <select
              value={settings.messagePosition}
              onChange={(e) => void save("messagePosition", e.target.value as Settings["messagePosition"])}
            >
              <option value="bottom">{t("Bawah")}</option>
              <option value="top">{t("Atas")}</option>
            </select>
          </label>
          <div className="field">
            {t("Gaya pesan")}
            <div className="message-styles">
              {MESSAGE_STYLES.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`message-style message-style--${m}`}
                  aria-pressed={settings.messageStyle === m}
                  onClick={() => void save("messageStyle", m)}
                >
                  {t(MESSAGE_STYLE_LABELS[m])}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      )}

      {section === "props" && (
      <section className="settings__section">
        <h3>{t("Props di pojok layar")}</h3>
        <div className="settings__grid settings__grid--3">
          <label className="field">
            {t("Posisi logo")}
            <select value={settings.propLogoCorner} onChange={(e) => void save("propLogoCorner", e.target.value as Corner)}>
              {CORNERS.map((c) => (
                <option key={c} value={c}>
                  {t(CORNER_LABELS[c])}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t("Gambar logo pojok")}
            <select
              value={settings.propLogoId ?? ""}
              onChange={(e) => void save("propLogoId", e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">{t("— Sama dengan gambar logo —")}</option>
              {images.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button type="button" className="linklike" onClick={() => void upload("propLogoId")}>
              {t("Unggah logo pojok dari komputer…")}
            </button>
          </label>
          <label className="field">
            {t("Posisi jam")}
            <select value={settings.propClockCorner} onChange={(e) => void save("propClockCorner", e.target.value as Corner)}>
              {CORNERS.map((c) => (
                <option key={c} value={c}>
                  {t(CORNER_LABELS[c])}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t("Ukuran props")}
            <select value={settings.propSize} onChange={(e) => void save("propSize", e.target.value as Settings["propSize"])}>
              <option value="small">{t("Kecil")}</option>
              <option value="medium">{t("Sedang")}</option>
              <option value="large">{t("Besar")}</option>
            </select>
          </label>
          <label className="field">
            {t("Format jam")}
            <select value={settings.clockFormat} onChange={(e) => void save("clockFormat", e.target.value as Settings["clockFormat"])}>
              <option value="24">{t("24 jam (19:30)")}</option>
              <option value="12">{t("12 jam (7:30 PM)")}</option>
            </select>
          </label>
        </div>
        <small className="hint">{t("Nyalakan logo atau jam dari baris Lapisan di panel Live.")}</small>
      </section>
      )}

      {section === "remote" && <RemoteSettings settings={settings} onError={onError} />}
      {section === "obs" && <ObsSettings settings={settings} onError={onError} />}
      {section === "warta" && <WartaLogoSettings settings={settings} media={media} onMediaAdded={onMediaAdded} onError={onError} />}

      {section === "church" && (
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
            <button type="button" className="linklike" onClick={() => void upload("logoMediaId")}>
              {t("Unggah gambar logo dari komputer…")}
            </button>
          </label>
        </div>

        <h4 className="settings__subhead">{t("Tampilan layar logo (tombol Logo / L)")}</h4>
        <div className="settings__logo">
          <div className="settings__logo-fields">
            <p className="muted">
              {t("Atur teks, gambar logo, huruf, dan latar (tema, hitam, warna, foto/GIF/video) layar Logo dengan pratinjau langsung.")}
            </p>
            <p>
              <button type="button" className="primary" onClick={onEditLogo}>
                {t("Ubah layar logo…")}
              </button>
            </p>
          </div>
          <div className="settings__logo-preview" aria-label={t("Pratinjau layar logo")}>
            <LogoScreenView
              logo={media.find((m) => m.id === settings.logoMediaId) ?? null}
              background={media.find((m) => m.id === settings.logoBackgroundId) ?? null}
              churchName={settings.churchName}
              theme={settings.defaultTheme}
              common={{}}
            />
            <small>{t("Pratinjau. Berlaku untuk tombol Logo, tombol L, dan remote HP.")}</small>
          </div>
        </div>
      </section>
      )}
      </div>
      </div>
    </Modal>
  );
}
