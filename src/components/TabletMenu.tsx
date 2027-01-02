import { useEffect, useRef, useState } from "react";
import { t } from "../lib/i18n";
import { Icon } from "./Icon";

/**
 * Menu aplikasi untuk tablet: di Android tidak ada bilah menu, jadi isi menu
 * Berkas/Edit/Presentasi/Tampilan/Pengaturan/Bantuan (id sama dengan menu.rs)
 * dibuka dari tombol ☰ di bilah atas.
 */
const GROUPS: { title: string; items: [id: string, label: string][] }[] = [
  {
    title: "Berkas",
    items: [
      ["service.new", "Ibadah Baru…"],
      ["service.duplicate", "Salin Ibadah untuk Minggu Berikutnya…"],
      ["tab.new", "Tab Baru"],
      ["tab.close", "Tutup Tab"],
      ["import.word", "Import Tata Ibadah (Word / PowerPoint)…"],
      ["library.services", "Pustaka Tata Ibadah…"],
      ["service.openFile", "Buka File Ibadah (.rwp)…"],
      ["service.saveFile", "Simpan Ibadah ke File (.rwp)…"],
      ["songs.online", "Cari Lirik di Internet…"],
      ["import.songbook", "Import Lagu (PDF / Word)…"],
      ["import.songapp", "Import Lagu dari EasyWorship / OpenLP…"],
      ["import.bible", "Impor Alkitab (EasyWorship .ewb)…"],
      ["import.media", "Impor Foto / Video…"],
      ["data.backup", "Cadangkan Data…"],
      ["data.restore", "Pulihkan Data dari Cadangan…"],
    ],
  },
  {
    title: "Edit",
    items: [
      ["edit.undo", "Urungkan"],
      ["edit.redo", "Ulangi"],
    ],
  },
  {
    title: "Presentasi",
    items: [
      ["live.black", "Layar Hitam  [B]"],
      ["live.clear", "Sembunyikan Teks  [C]"],
      ["live.logo", "Tampilkan Logo  [L]"],
      ["live.countdown", "Hitung Mundur…  [T]"],
      ["live.message", "Pesan di Layar…  [M]"],
      ["live.message.clear", "Hapus Pesan di Layar"],
    ],
  },
  {
    title: "Tampilan",
    items: [
      ["view.service", "Susunan Ibadah"],
      ["view.songs", "Pustaka Lagu"],
      ["view.bible", "Alkitab"],
      ["view.media", "Media (Foto/Video)"],
      ["view.audio", "Musik Latar dan Iringan (Audio)"],
      ["view.theme", "Tema, Latar, Sampul, dan Penutup…"],
      ["view.transition", "Transisi…"],
    ],
  },
  {
    title: "Pengaturan",
    items: [
      ["settings.display", "Layar Proyektor…"],
      ["settings.slide", "Teks dan Slide…"],
      ["settings.transition", "Transisi Slide…"],
      ["settings.message", "Pesan di Layar…"],
      ["settings.props", "Props di Pojok Layar…"],
      ["settings.church", "Gereja dan Logo…"],
      ["settings.warta", "Logo Warta…"],
      ["settings.remote", "Remote HP (Android)…"],
      ["settings.app", "Tampilan Aplikasi dan Bahasa…"],
    ],
  },
  {
    title: "Bantuan",
    items: [
      ["help.guide", "Panduan Singkat"],
      ["help.about", "Tentang RISEN Worship Presenter"],
    ],
  },
];

export function TabletMenu({ onAction }: { onAction: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div className="tablet-menu" ref={ref}>
      <button
        type="button"
        className={open ? "ghost icon-only is-active" : "ghost icon-only"}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={t("Menu")}
        title={t("Menu")}
      >
        <Icon name="menu" size={20} />
      </button>
      {open && (
        <div className="tablet-menu__panel" role="menu">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h4>{t(g.title)}</h4>
              {g.items.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onAction(id);
                  }}
                >
                  {t(label)}
                </button>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
