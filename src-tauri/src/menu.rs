//! Menu bar aplikasi. Hanya dipasang di jendela operator (di Windows/Linux
//! menu menempel di jendela; jendela proyektor tidak boleh punya menu).
//!
//! Setiap item mengirim event `menu://action` berisi id item ke jendela
//! operator; tindakannya dijalankan di frontend (OperatorApp).

use tauri::menu::{Menu, MenuBuilder, MenuEvent, MenuItemBuilder, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Runtime};

pub const MENU_EVENT: &str = "menu://action";
pub const MAIN_WINDOW: &str = "main";

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let item = |id: &str, text: &str, accel: Option<&str>| {
        let mut b = MenuItemBuilder::with_id(id, text);
        if let Some(a) = accel {
            b = b.accelerator(a);
        }
        b.build(app)
    };

    let file = SubmenuBuilder::new(app, "Berkas")
        .item(&item("service.new", "Ibadah Baru…", Some("CmdOrCtrl+N"))?)
        .item(&item("service.duplicate", "Salin Ibadah untuk Minggu Berikutnya…", None)?)
        .separator()
        .item(&item("import.word", "Impor Tata Ibadah (Word)…", Some("CmdOrCtrl+O"))?)
        .item(&item("import.songbook", "Impor Buku Lagu (PDF)…", None)?)
        .item(&item("import.bible", "Impor Alkitab (EasyWorship .ewb)…", None)?)
        .item(&item("import.media", "Impor Foto / Video…", Some("CmdOrCtrl+I"))?)
        .separator()
        .item(&item("data.backup", "Cadangkan Data…", None)?)
        .item(&item("data.restore", "Pulihkan Data dari Cadangan…", None)?)
        .item(&item("data.folder", "Buka Folder Data", None)?)
        .separator()
        .item(&item("app.quit", "Keluar", Some("CmdOrCtrl+Q"))?)
        .build()?;

    // Edit standar: wajib di macOS agar salin/tempel di kolom teks berfungsi.
    let edit = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;

    let present = SubmenuBuilder::new(app, "Presentasi")
        .item(&item("live.output", "Buka Layar Proyektor", Some("F5"))?)
        .item(&item("live.output.close", "Tutup Layar Proyektor", None)?)
        .item(&item("live.stage", "Buka Layar Panggung (Pemusik/Pemimpin)", Some("F6"))?)
        .separator()
        .item(&item("live.black", "Layar Hitam  [B]", None)?)
        .item(&item("live.clear", "Sembunyikan Teks  [C]", None)?)
        .item(&item("live.logo", "Tampilkan Logo  [L]", None)?)
        .separator()
        .item(&item("live.countdown", "Hitung Mundur…  [T]", None)?)
        .item(&item("live.message", "Pesan di Layar…  [M]", None)?)
        .item(&item("live.message.clear", "Hapus Pesan di Layar", None)?)
        .build()?;

    let view = SubmenuBuilder::new(app, "Tampilan")
        .item(&item("view.service", "Susunan Ibadah", Some("CmdOrCtrl+1"))?)
        .item(&item("view.songs", "Pustaka Lagu", Some("CmdOrCtrl+2"))?)
        .item(&item("view.bible", "Alkitab", Some("CmdOrCtrl+3"))?)
        .item(&item("view.media", "Media (Foto/Video)", Some("CmdOrCtrl+4"))?)
        .separator()
        .item(&item("view.theme", "Tema, Latar, Sampul & Penutup…", Some("CmdOrCtrl+T"))?)
        .item(&item("view.transition", "Transisi…", Some("CmdOrCtrl+Shift+T"))?)
        .build()?;

    let tools = SubmenuBuilder::new(app, "Alat")
        .item(&item("tools.settings", "Pengaturan…", Some("CmdOrCtrl+,"))?)
        .build()?;

    let help = SubmenuBuilder::new(app, "Bantuan")
        .item(&item("help.guide", "Panduan Singkat", None)?)
        .item(&item("help.shortcuts", "Pintasan Keyboard", Some("F1"))?)
        .separator()
        .item(&item("help.about", "Tentang RISEN Worship Presenter", None)?)
        .build()?;

    MenuBuilder::new(app)
        .items(&[&file, &edit, &present, &view, &tools, &help])
        .build()
}

pub fn handle<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    let id = event.id().as_ref();
    if id == "app.quit" {
        app.exit(0);
        return;
    }
    let _ = app.emit_to(MAIN_WINDOW, MENU_EVENT, id);
}
