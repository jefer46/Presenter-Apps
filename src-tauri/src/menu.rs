//! Menu bar aplikasi. Hanya dipasang di jendela operator (di Windows/Linux
//! menu menempel di jendela; jendela proyektor tidak boleh punya menu).
//!
//! Setiap item mengirim event `menu://action` berisi id item ke jendela
//! operator; tindakannya dijalankan di frontend (OperatorApp).

#[cfg(desktop)]
use tauri::menu::{Menu, MenuBuilder, MenuEvent, MenuItemBuilder, SubmenuBuilder};
#[cfg(desktop)]
use tauri::{Emitter, Manager};
use tauri::{AppHandle, Runtime};

#[cfg_attr(mobile, allow(dead_code))]
pub const MENU_EVENT: &str = "menu://action";
#[cfg_attr(mobile, allow(dead_code))]
pub const MAIN_WINDOW: &str = "main";

/// Tablet: tidak ada bilah menu; menu yang sama tampil di dalam aplikasi (frontend).
#[cfg(mobile)]
pub fn install<R: Runtime>(_app: &AppHandle<R>, _lang: &str) -> tauri::Result<()> {
    Ok(())
}

/// Label menu dalam bahasa Inggris; teks Indonesia adalah kuncinya.
#[cfg(desktop)]
fn english(text: &str) -> &str {
    match text {
        "Berkas" => "File",
        "Ibadah Baru…" => "New Service…",
        "Salin Ibadah untuk Minggu Berikutnya…" => "Copy Service for Next Week…",
        "Import Tata Ibadah (Word / PowerPoint)…" => "Import Order of Service (Word / PowerPoint)…",
        "Tab Baru" => "New Tab",
        "Pustaka Tata Ibadah…" => "Order of Service Library…",
        "Buka File Ibadah (.rwp)…" => "Open Service File (.rwp)…",
        "Simpan Ibadah ke File (.rwp)…" => "Save Service to File (.rwp)…",
        "Import Lagu (PDF / Word)…" => "Import Songs (PDF / Word)…",
        "Import Lagu dari EasyWorship / OpenLP…" => "Import Songs from EasyWorship / OpenLP…",
        "Musik Latar dan Iringan (Audio)" => "Background Music and Accompaniment (Audio)",
        "OBS / Live Streaming…" => "OBS / Live Streaming…",
        "Impor Alkitab (EasyWorship .ewb)…" => "Import Bible (EasyWorship .ewb)…",
        "Impor Foto / Video…" => "Import Photo / Video…",
        "Cadangkan Data…" => "Back Up Data…",
        "Pulihkan Data dari Cadangan…" => "Restore Data from Backup…",
        "Buka Folder Data" => "Open Data Folder",
        "Keluar" => "Quit",
        "Presentasi" => "Present",
        "Buka Layar Proyektor" => "Open Projector Screen",
        "Tutup Layar Proyektor" => "Close Projector Screen",
        "Buka Layar Panggung (Pemusik/Pemimpin)" => "Open Stage Display (Musicians/Leaders)",
        "Layar Hitam  [B]" => "Black Screen  [B]",
        "Sembunyikan Teks  [C]" => "Hide Text  [C]",
        "Tampilkan Logo  [L]" => "Show Logo  [L]",
        "Hitung Mundur…  [T]" => "Countdown…  [T]",
        "Pesan di Layar…  [M]" => "On-screen Message…  [M]",
        "Hapus Pesan di Layar" => "Clear On-screen Message",
        "Tampilan" => "View",
        "Susunan Ibadah" => "Order of Service",
        "Pustaka Lagu" => "Song Library",
        "Alkitab" => "Bible",
        "Media (Foto/Video)" => "Media (Photos/Videos)",
        "Tema, Latar, Sampul, dan Penutup…" => "Theme, Background, Cover and Closing…",
        "Transisi…" => "Transitions…",
        "Tutup Tab" => "Close Tab",
        "Cari Lirik di Internet…" => "Search Lyrics Online…",
        "Tab Berikutnya" => "Next Tab",
        "Tab Sebelumnya" => "Previous Tab",
        "Urungkan" => "Undo",
        "Ulangi" => "Redo",
        "Pengaturan" => "Settings",
        "Layar Proyektor…" => "Projector Screen…",
        "Teks dan Slide…" => "Text and Slides…",
        "Transisi Slide…" => "Slide Transitions…",
        "Props di Pojok Layar…" => "Corner Props…",
        "Gereja dan Logo…" => "Church and Logo…",
        "Logo Warta…" => "Bulletin Logos…",
        "Remote HP (Android)…" => "Phone Remote (Android)…",
        "Tampilan Aplikasi dan Bahasa…" => "App Appearance and Language…",
        "Bantuan" => "Help",
        "Panduan Singkat" => "Quick Guide",
        "Pintasan Keyboard" => "Keyboard Shortcuts",
        "Tentang RISEN Worship Presenter" => "About RISEN Worship Presenter",
        other => other,
    }
}

/// Memasang menu di jendela operator sesuai bahasa di pengaturan.
#[cfg(desktop)]
pub fn install<R: Runtime>(app: &AppHandle<R>, lang: &str) -> tauri::Result<()> {
    let menu = build(app, lang == "en")?;
    #[cfg(target_os = "macos")]
    app.set_menu(menu)?;
    #[cfg(not(target_os = "macos"))]
    if let Some(main) = app.get_webview_window(MAIN_WINDOW) {
        main.set_menu(menu)?;
    }
    Ok(())
}

#[cfg(desktop)]
pub fn build<R: Runtime>(app: &AppHandle<R>, en: bool) -> tauri::Result<Menu<R>> {
    let tr = |text: &'static str| if en { english(text) } else { text };
    let item = |id: &str, text: &'static str, accel: Option<&str>| {
        let mut b = MenuItemBuilder::with_id(id, tr(text));
        if let Some(a) = accel {
            b = b.accelerator(a);
        }
        b.build(app)
    };

    let file = SubmenuBuilder::new(app, tr("Berkas"))
        .item(&item("service.new", "Ibadah Baru…", Some("CmdOrCtrl+N"))?)
        .item(&item("service.duplicate", "Salin Ibadah untuk Minggu Berikutnya…", None)?)
        .item(&item("tab.new", "Tab Baru", Some("CmdOrCtrl+T"))?)
        .item(&item("tab.close", "Tutup Tab", Some("CmdOrCtrl+W"))?)
        .separator()
        .item(&item("import.word", "Import Tata Ibadah (Word / PowerPoint)…", Some("CmdOrCtrl+O"))?)
        .item(&item("library.services", "Pustaka Tata Ibadah…", Some("CmdOrCtrl+L"))?)
        .item(&item("service.openFile", "Buka File Ibadah (.rwp)…", None)?)
        .item(&item("service.saveFile", "Simpan Ibadah ke File (.rwp)…", Some("CmdOrCtrl+Shift+S"))?)
        .item(&item("songs.online", "Cari Lirik di Internet…", Some("CmdOrCtrl+Shift+F"))?)
        .item(&item("import.songbook", "Import Lagu (PDF / Word)…", None)?)
        .item(&item("import.songapp", "Import Lagu dari EasyWorship / OpenLP…", None)?)
        .item(&item("import.bible", "Impor Alkitab (EasyWorship .ewb)…", None)?)
        .item(&item("import.media", "Impor Foto / Video…", Some("CmdOrCtrl+Shift+M"))?)
        .separator()
        .item(&item("data.backup", "Cadangkan Data…", None)?)
        .item(&item("data.restore", "Pulihkan Data dari Cadangan…", None)?)
        .item(&item("data.folder", "Buka Folder Data", None)?)
        .separator()
        .item(&item("app.quit", "Keluar", Some("CmdOrCtrl+Q"))?)
        .build()?;

    // Urungkan/Ulangi milik aplikasi: di kolom teks meneruskan ke urungkan teks
    // bawaan, di luar kolom teks mengurungkan perubahan ibadah dan lagu.
    // Salin/tempel tetap bawaan (wajib di macOS agar kolom teks berfungsi).
    let edit = SubmenuBuilder::new(app, "Edit")
        .item(&item("edit.undo", "Urungkan", Some("CmdOrCtrl+Z"))?)
        .item(&item("edit.redo", "Ulangi", Some("CmdOrCtrl+Shift+Z"))?)
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;

    let present = SubmenuBuilder::new(app, tr("Presentasi"))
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

    let view = SubmenuBuilder::new(app, tr("Tampilan"))
        .item(&item("view.service", "Susunan Ibadah", Some("CmdOrCtrl+1"))?)
        .item(&item("view.songs", "Pustaka Lagu", Some("CmdOrCtrl+2"))?)
        .item(&item("view.bible", "Alkitab", Some("CmdOrCtrl+3"))?)
        .item(&item("view.media", "Media (Foto/Video)", Some("CmdOrCtrl+4"))?)
        .item(&item("view.audio", "Musik Latar dan Iringan (Audio)", Some("CmdOrCtrl+5"))?)
        .separator()
        .item(&item("tab.next", "Tab Berikutnya", Some("CmdOrCtrl+PageDown"))?)
        .item(&item("tab.prev", "Tab Sebelumnya", Some("CmdOrCtrl+PageUp"))?)
        .separator()
        .item(&item("view.theme", "Tema, Latar, Sampul, dan Penutup…", Some("CmdOrCtrl+T"))?)
        .item(&item("view.transition", "Transisi…", Some("CmdOrCtrl+Shift+T"))?)
        .build()?;

    // Menu Pengaturan: setiap item membuka satu bagian pengaturan saja.
    let tools = SubmenuBuilder::new(app, tr("Pengaturan"))
        .item(&item("settings.display", "Layar Proyektor…", Some("CmdOrCtrl+,"))?)
        .item(&item("settings.slide", "Teks dan Slide…", None)?)
        .item(&item("settings.transition", "Transisi Slide…", None)?)
        .item(&item("settings.message", "Pesan di Layar…", None)?)
        .item(&item("settings.props", "Props di Pojok Layar…", None)?)
        .item(&item("settings.church", "Gereja dan Logo…", None)?)
        .item(&item("settings.warta", "Logo Warta…", None)?)
        .item(&item("settings.remote", "Remote HP (Android)…", None)?)
        .item(&item("settings.obs", "OBS / Live Streaming…", None)?)
        .separator()
        .item(&item("settings.app", "Tampilan Aplikasi dan Bahasa…", None)?)
        .build()?;

    let help = SubmenuBuilder::new(app, tr("Bantuan"))
        .item(&item("help.guide", "Panduan Singkat", None)?)
        .item(&item("help.shortcuts", "Pintasan Keyboard", Some("F1"))?)
        .separator()
        .item(&item("help.about", "Tentang RISEN Worship Presenter", None)?)
        .build()?;

    MenuBuilder::new(app)
        .items(&[&file, &edit, &present, &view, &tools, &help])
        .build()
}

#[cfg(desktop)]
pub fn handle<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    let id = event.id().as_ref();
    if id == "app.quit" {
        app.exit(0);
        return;
    }
    let _ = app.emit_to(MAIN_WINDOW, MENU_EVENT, id);
}
