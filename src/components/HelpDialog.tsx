import { useState } from "react";
import { Modal } from "./Modal";
import { t } from "../lib/i18n";
import { useAppVersion } from "../lib/version";

export type HelpTab = "guide" | "shortcuts" | "about";

const SHORTCUTS: [string, string][] = [
  ["→  Spasi  PageDown", "Slide berikutnya (lanjut ke butir berikutnya di akhir butir)"],
  ["←  PageUp", "Slide sebelumnya"],
  ["↑  ↓", "Pilih butir sebelumnya/berikutnya di susunan ibadah (Live tidak berubah)"],
  ["B  atau  .", "Layar hitam (tekan lagi untuk kembali)"],
  ["C", "Sembunyikan teks, latar tetap"],
  ["L", "Tampilkan logo gereja"],
  ["T", "Hitung mundur"],
  ["M", "Pesan di layar"],
  ["F5", "Buka/tampilkan layar proyektor"],
  ["F6", "Buka layar panggung"],
  ["Esc (di proyektor)", "Kembali ke layar operator (mode satu layar)"],
  ["Klik ganda (di proyektor)", "Layar penuh / jendela"],
  ["Ctrl+N", "Ibadah baru"],
  ["Ctrl+Tab  Ctrl+PageDown", "Pindah tab ibadah"],
  ["Ctrl+W", "Tutup tab ibadah"],
  ["Ctrl+Z", "Urungkan perubahan ibadah atau lagu"],
  ["Ctrl+Shift+Z  Ctrl+Y", "Ulangi"],
  ["Ctrl+O", "Impor tata ibadah Word"],
  ["Ctrl+O", "Import tata ibadah (Word / PowerPoint)"],
  ["Ctrl+Shift+S", "Simpan ibadah ke file .rwp (untuk komputer lain)"],
  ["Ctrl+T", "Tab baru"],
  ["Ctrl+Shift+F", "Cari lirik di internet"],
  ["Ctrl+Shift+M", "Impor foto/video"],
  ["Ctrl+T", "Tema, latar, sampul & penutup"],
  ["Ctrl+Shift+T", "Transisi tayangan"],
  ["Ctrl+1 … Ctrl+5", "Tab Ibadah / Lagu / Alkitab / Media / Audio"],
  ["Ctrl+,", "Pengaturan"],
  ["Ctrl+S", "Simpan (di editor)"],
  ["Ctrl+B  Ctrl+I  Ctrl+U", "Tebal / miring / garis bawah teks yang dipilih (di kolom teks slide, lagu, liturgi)"],
  ["F1", "Pintasan keyboard"],
];

const STEPS: [string, string][] = [
  [
    "Hubungkan proyektor",
    "Di Windows tekan Win+P dan pilih Extend (Perluas). Proyektor langsung tampil layar penuh di monitor kedua, kendali tetap di laptop. Atur di menu Pengaturan → Layar Proyektor.",
  ],
  ["Siapkan Alkitab", "Berkas → Impor Alkitab, pilih file .ewb EasyWorship milik gereja (sekali saja)."],
  [
    "Siapkan ibadah",
    "Berkas → Impor Tata Ibadah (Word), atau Ibadah Baru lalu tambahkan lagu (tab Lagu), ayat (tab Alkitab), dan teks liturgi.",
  ],
  ["Pilih tema dan latar", "Tampilan → Tema. Pilih salah satu dari 84 tema (klasik, modern, galeri latar, pola, latar bergerak, Natal, Tahun Baru), atau latar foto/video dari tab Media."],
  ["Tema Saya", "Tampilan → Tema → Tema Saya → Tambah: pilih gambar/video sendiri, letak teks, warna, dan huruf. Tema bisa diubah (✎) atau dihapus (×) dari kartunya. File unggahan yang tidak dipakai lagi bisa dihapus dengan tombol × di pojok gambarnya."],
  [
    "Slide bebas",
    "Tombol ⊞ di pojok slide membuka editor bebas: tambahkan kotak teks, gambar/GIF/video, kotak, lingkaran, dan garis, lalu seret dan ubah ukurannya di mana saja.",
  ],
  [
    "Foto dan video sebagai butir",
    "Di tab Ibadah klik + Foto/video, atau pilih file di tab Media lalu klik + ke Ibadah. Videonya bisa diputar dengan suara dan diulang; tombol putar, jeda, dan dari awal ada di panel Live.",
  ],
  [
    "Musik latar",
    "Tab Audio: tambah file musik lalu klik ▶. Pemutar di bawah layar mengatur volume, pengulangan, dan Pudar untuk mengecilkan suara pelan-pelan.",
  ],
  [
    "Pindah dari EasyWorship atau OpenLP",
    "Tab Lagu → Aplikasi lain, lalu pilih Songs.db (EasyWorship) atau songs.sqlite (OpenLP). Lagu yang sudah ada tidak digandakan.",
  ],
  [
    "Live streaming dengan OBS",
    "Pengaturan → OBS / live streaming: nyalakan, salin alamatnya, lalu tempel di OBS sebagai Browser Source 1920×1080. Lirik tampil di bagian bawah dengan latar transparan.",
  ],
  [
    "Saat ibadah",
    "Klik Sampul lalu tekan panah kanan/clicker untuk maju. Panel Berikutnya menampilkan slide selanjutnya. B = hitam, L = logo.",
  ],
  [
    "Pindah ke komputer lain",
    "Tombol Simpan File (atau Berkas → Simpan Ibadah ke File, Ctrl+Shift+S) menyimpan ibadah ke file .rwp lengkap dengan lirik, ayat, dan foto/video. Di komputer lain, buka lewat Import, Berkas → Buka File Ibadah, atau seret filenya ke jendela. Tema Saya yang tidak ada di komputer itu diganti latar hitam.",
  ],
  ["Simpan cadangan", "Berkas → Cadangkan Data secara berkala ke flashdisk."],
];

export function HelpDialog({ initial, onClose }: { initial: HelpTab; onClose: () => void }) {
  const [tab, setTab] = useState<HelpTab>(initial);
  const version = useAppVersion();
  return (
    <Modal title={t("Bantuan")} onClose={onClose} className="help">
      <div className="tabs" role="tablist">
        {(
          [
            ["guide", "Panduan singkat"],
            ["shortcuts", "Pintasan keyboard"],
            ["about", "Tentang"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {t(label)}
          </button>
        ))}
      </div>
      {tab === "guide" && (
        <ol className="guide">
          {STEPS.map(([title, text]) => (
            <li key={title}>
              <strong>{t(title)}.</strong> {t(text)}
            </li>
          ))}
        </ol>
      )}
      {tab === "shortcuts" && (
        <table className="shortcuts">
          <tbody>
            {SHORTCUTS.map(([keys, what]) => (
              <tr key={keys}>
                <td>
                  <kbd>{t(keys)}</kbd>
                </td>
                <td>{t(what)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {tab === "about" && (
        <div className="about">
          <p>
            <strong>RISEN Worship Presenter</strong> {t("versi {v}.", { v: version ?? "…" })}{" "}
            {t("Aplikasi presenter ibadah yang ringan dan berjalan tanpa internet.")}
          </p>
          <p className="muted">
            {t("Dibuat dengan Tauri, React, dan SQLite. Huruf tema berlisensi SIL Open Font License. Aplikasi tidak menyertakan teks Alkitab atau lirik berhak cipta: gereja mengimpor bahan miliknya sendiri sesuai lisensi yang dimiliki.")}
          </p>
          <p className="muted">{t("Semua data tersimpan di komputer ini. Gunakan Berkas → Cadangkan Data secara berkala.")}</p>
        </div>
      )}
    </Modal>
  );
}
