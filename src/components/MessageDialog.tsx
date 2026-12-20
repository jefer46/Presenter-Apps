import { useState } from "react";
import { Modal } from "./Modal";
import { t } from "../lib/i18n";
import { MESSAGE_STYLES, saveSetting, type MessageStyle, type Settings } from "../lib/settings";

const STYLE_LABELS: Record<MessageStyle, string> = {
  red: "Merah",
  dark: "Gelap",
  gold: "Emas",
  blue: "Biru",
  light: "Terang",
  glass: "Kaca",
};

interface Props {
  settings: Settings;
  onError: (e: unknown) => void;
  current: string | null;
  onShow: (message: string) => void;
  onClear: () => void;
  onClose: () => void;
}

const TEMPLATES = [
  "Mohon ponsel dinonaktifkan atau dalam mode senyap selama ibadah",
  "Orang tua dari anak … diharap menjemput anaknya di ruang Sekolah Minggu",
  "Pemilik kendaraan dengan nomor polisi … mohon memindahkan kendaraannya",
  "Ibadah akan segera dimulai, jemaat dimohon mengambil tempat",
  "Selamat datang di ibadah hari ini. Tuhan Yesus memberkati",
  "Jemaat dimohon berdiri",
  "Jemaat dimohon duduk kembali",
  "Persembahan dapat dimasukkan ke kantong kolekte yang diedarkan",
  "Mohon tidak mengambil foto dengan lampu kilat selama ibadah",
  "Bagi tamu yang baru pertama kali hadir, silakan mengisi kartu tamu",
  "Mohon perhatian: ada panggilan darurat untuk keluarga …",
  "Ibadah akan dimulai dalam 5 menit",
];

/** Pesan berjalan di bagian bawah proyektor tanpa mengganti slide. */
export function MessageDialog({ settings, onError, current, onShow, onClear, onClose }: Props) {
  const [text, setText] = useState(current ?? "");
  return (
    <Modal
      title={t("Pesan di layar")}
      onClose={onClose}
      footer={
        <>
          {current && (
            <button type="button" className="danger" onClick={onClear}>
              {t("Hapus pesan dari layar")}
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" disabled={!text.trim()} onClick={() => onShow(text.trim())}>
            {t("Tampilkan")}
          </button>
        </>
      }
    >
      <label className="field">
        {t("Pesan (pesan panjang berjalan)")}
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} autoFocus />
      </label>
      <div className="message-quick">
        <div className="field">
          {t("Gaya pesan")}
          <div className="message-styles">
            {MESSAGE_STYLES.map((m) => (
              <button
                key={m}
                type="button"
                className={`message-style message-style--${m}`}
                aria-pressed={settings.messageStyle === m}
                onClick={() => void saveSetting("messageStyle", m).catch(onError)}
              >
                {t(STYLE_LABELS[m])}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          {t("Ukuran pesan")}
          <select
            value={settings.messageSize}
            onChange={(e) => void saveSetting("messageSize", e.target.value as Settings["messageSize"]).catch(onError)}
          >
            <option value="small">{t("Kecil")}</option>
            <option value="medium">{t("Sedang")}</option>
            <option value="large">{t("Besar")}</option>
          </select>
        </label>
        <label className="field">
          {t("Posisi")}
          <select
            value={settings.messagePosition}
            onChange={(e) =>
              void saveSetting("messagePosition", e.target.value as Settings["messagePosition"]).catch(onError)
            }
          >
            <option value="bottom">{t("Bawah")}</option>
            <option value="top">{t("Atas")}</option>
          </select>
        </label>
      </div>
      <small className="hint">{t("Kecepatan dan cara tampil diatur di Pengaturan → Pesan di layar.")}</small>
      <div className="field">
        {t("Contoh")}
        <div className="template-list">
          {TEMPLATES.map((t) => (
            <button key={t} type="button" className="link" onClick={() => setText(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
