import { useEffect, useState } from "react";
import { api, type RemoteStatus } from "../lib/api";
import { t } from "../lib/i18n";
import { saveSetting, type Settings } from "../lib/settings";

interface Props {
  settings: Settings;
  onError: (e: unknown) => void;
}

/** Bagian Pengaturan: remote HP Android lewat Wi-Fi yang sama. */
export function RemoteSettings({ settings, onError }: Props) {
  const [status, setStatus] = useState<RemoteStatus | null>(null);
  const [port, setPort] = useState(String(settings.remotePort));

  useEffect(() => {
    let alive = true;
    const load = () => api.remoteStatus().then((s) => alive && setStatus(s)).catch(onError);
    void load();
    // Alamat IP bisa berubah bila Wi-Fi berganti.
    const timer = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [onError, settings.remoteEnabled, settings.remotePort]);

  const toggle = (on: boolean) => void saveSetting("remoteEnabled", on).catch(onError);
  const savePort = () => {
    const n = Number(port);
    if (Number.isInteger(n) && n >= 1024 && n <= 65535 && n !== settings.remotePort) {
      void saveSetting("remotePort", n).catch(onError);
    } else {
      setPort(String(settings.remotePort));
    }
  };

  return (
    <section className="settings__section">
      <h3>{t("Remote HP (Android)")}</h3>
      <label className="checkbox">
        <input type="checkbox" checked={settings.remoteEnabled} onChange={(e) => toggle(e.target.checked)} />
        {t("Izinkan ponsel di Wi-Fi yang sama mengendalikan presentasi")}
      </label>
      {settings.remoteEnabled && status && (
        <div className="remote-status">
          {status.running ? (
            <>
              <div className="remote-status__pin">
                <span className="muted">{t("PIN")}</span>
                <strong>{status.pin}</strong>
                <button
                  type="button"
                  onClick={() => api.remoteNewPin().then(setStatus).catch(onError)}
                  title={t("Ponsel yang sudah terhubung harus memasukkan PIN baru")}
                >
                  {t("PIN baru")}
                </button>
              </div>
              <div>
                <span className="muted">{t("Alamat")}</span>
                {status.addresses.length > 0 ? (
                  status.addresses.map((a) => (
                    <code key={a} className="remote-status__addr">
                      http://{a}
                    </code>
                  ))
                ) : (
                  <p className="remote-status__hint">{t("Komputer belum terhubung ke jaringan Wi-Fi/LAN.")}</p>
                )}
              </div>
            </>
          ) : (
            <p className="error-text">{status.error ?? t("Server remote belum berjalan.")}</p>
          )}
        </div>
      )}
      <p className="remote-status__hint">
        {t(
          "Pasang aplikasi RISEN Remote (APK) di ponsel Android, sambungkan ke Wi-Fi yang sama, lalu pilih komputer ini dan masukkan PIN. Tanpa aplikasi: buka alamat di atas di Chrome. Saat pertama kali, izinkan RISEN di Windows Firewall (jaringan Private).",
        )}
      </p>
      {settings.remoteEnabled && (
        <label className="field remote-status__port">
          {t("Port")}
          <input
            type="number"
            min={1024}
            max={65535}
            value={port}
            onChange={(e) => setPort(e.target.value)}
            onBlur={savePort}
            onKeyDown={(e) => e.key === "Enter" && savePort()}
          />
        </label>
      )}
    </section>
  );
}
