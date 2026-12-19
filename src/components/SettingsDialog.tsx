import { useEffect, useState } from "react";
import { api, onDisplayChange, type DisplayStatus } from "../lib/api";
import { saveSetting, type Settings } from "../lib/settings";
import type { Media, MonitorInfo } from "../lib/types";
import { Modal } from "./Modal";

interface Props {
  settings: Settings;
  media: Media[];
  onError: (e: unknown) => void;
  onClose: () => void;
}

function monitorLabel(m: MonitorInfo, i: number): string {
  return `Monitor ${i + 1}${m.primary ? " (utama)" : ""} — ${m.width}×${m.height}`;
}

export function SettingsDialog({ settings, media, onError, onClose }: Props) {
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
    <Modal title="Pengaturan" onClose={onClose} className="settings">
      <section className="settings__section">
        <h3>Layar proyektor</h3>
        <div className={status?.extended ? "display-status display-status--ok" : "display-status"}>
          {status ? (
            status.extended ? (
              <>
                <strong>{status.monitorCount} monitor terdeteksi — mode Extend (Perluas).</strong> Kendali tetap di layar
                ini, slide tampil layar penuh di monitor proyektor.
              </>
            ) : (
              <>
                <strong>1 layar terdeteksi — mode Duplicate (Duplikat) atau proyektor belum terhubung.</strong> Penonton
                melihat layar yang sama dengan operator.
              </>
            )
          ) : (
            "Memeriksa monitor…"
          )}
        </div>
        <p className="muted hint">
          Di Windows tekan <kbd>Win</kbd>+<kbd>P</kbd> lalu pilih <strong>Extend / Perluas</strong> (disarankan) agar
          jemaat hanya melihat slide. Perubahan mode terdeteksi otomatis dalam beberapa detik.
        </p>

        <div className="settings__grid">
          <label className="field">
            Monitor proyektor
            <select value={settings.outputMonitor} onChange={(e) => void save("outputMonitor", e.target.value, true)}>
              <option value="auto">Otomatis — monitor kedua (disarankan)</option>
              {monitors.map((m, i) => (
                <option key={m.name} value={m.name}>
                  {monitorLabel(m, i)}
                </option>
              ))}
              <option value="window">Selalu jendela biasa</option>
            </select>
          </label>
          <label className="field">
            Layar panggung (pemusik/pemimpin)
            <select value={settings.stageMonitor} onChange={(e) => void save("stageMonitor", e.target.value)}>
              <option value="window">Jendela biasa</option>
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
          Langsung tampilkan proyektor di monitor kedua saat terdeteksi (mode Extend), tanpa menekan tombol
        </label>

        <fieldset className="settings__radios">
          <legend>Bila hanya satu layar (mode Duplicate)</legend>
          <label className="checkbox">
            <input
              type="radio"
              name="single"
              checked={settings.singleScreen === "window"}
              onChange={() => void save("singleScreen", "window", true)}
            />
            <span>
              <strong>Jendela kecil</strong> — layar operator tetap terlihat (untuk latihan atau persiapan)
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
              <strong>Layar penuh</strong> — jemaat hanya melihat slide. Kendalikan dengan panah/Spasi/clicker; tekan{" "}
              <kbd>Esc</kbd> untuk kembali ke layar operator, <kbd>F5</kbd> untuk menayangkan lagi.
            </span>
          </label>
        </fieldset>
        {status?.outputOpen && (
          <button type="button" onClick={() => void api.outputReposition().catch(onError)}>
            Terapkan sekarang ke jendela proyektor
          </button>
        )}
      </section>

      <section className="settings__section">
        <h3>Tampilan aplikasi</h3>
        <div className="settings__grid">
          <label className="field">
            Tema aplikasi
            <select
              value={settings.uiTheme}
              onChange={(e) => void save("uiTheme", e.target.value as Settings["uiTheme"])}
            >
              <option value="dark">Gelap</option>
              <option value="light">Terang</option>
              <option value="system">Ikuti Windows</option>
            </select>
            <span className="hint">Hanya layar operator; tampilan proyektor mengikuti tema slide.</span>
          </label>
        </div>
      </section>

      <section className="settings__section">
        <h3>Teks dan slide</h3>
        <div className="settings__grid settings__grid--3">
          <label className="field">
            Ukuran teks maksimum
            <select value={settings.textScale} onChange={(e) => void save("textScale", Number(e.target.value))}>
              <option value={0.8}>Kecil (80%)</option>
              <option value={0.9}>Agak kecil (90%)</option>
              <option value={1}>Normal</option>
              <option value={1.15}>Besar (115%)</option>
              <option value={1.3}>Sangat besar (130%)</option>
              <option value={1.4}>Maksimal (140%)</option>
            </select>
            <small>Teks panjang tetap diperkecil otomatis agar muat.</small>
          </label>
          <label className="field">
            Baris lirik per slide
            <select value={settings.lyricLines} onChange={(e) => void save("lyricLines", Number(e.target.value))}>
              {[2, 3, 4, 5, 6, 8].map((n) => (
                <option key={n} value={n}>
                  {n} baris
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Transisi slide
            <select
              value={settings.transition}
              onChange={(e) => void save("transition", e.target.value === "none" ? "none" : "fade")}
            >
              <option value="fade">Pudar halus</option>
              <option value="none">Langsung</option>
            </select>
          </label>
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.songTitle}
            onChange={(e) => void save("songTitle", e.target.checked)}
          />
          Tampilkan judul lagu (dengan nomor, mis. KJ 54) di atas setiap slide lirik
        </label>
      </section>

      <section className="settings__section">
        <h3>Gereja dan logo</h3>
        <div className="settings__grid">
          <label className="field">
            Nama gereja / jemaat
            <input
              value={churchName}
              onChange={(e) => setChurchName(e.target.value)}
              onBlur={() => churchName !== settings.churchName && void save("churchName", churchName.trim())}
              placeholder="mis. GMIM Jemaat …"
            />
            <small>Tampil di layar logo bila belum ada gambar logo.</small>
          </label>
          <label className="field">
            Gambar logo (tombol L)
            <select
              value={settings.logoMediaId ?? ""}
              onChange={(e) => void save("logoMediaId", e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">— Tanpa gambar (nama gereja) —</option>
              {images.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <small>Impor gambar logo di tab Media.</small>
          </label>
        </div>
      </section>
    </Modal>
  );
}
