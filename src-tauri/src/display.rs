//! Penempatan jendela proyektor di monitor, untuk mode tampilan Windows:
//!
//! - **Extend (Perluas)**: dua layar terpisah. Proyektor tampil layar penuh di
//!   monitor kedua, kendali operator tetap di layar laptop.
//! - **Duplicate (Duplikat)** atau satu layar saja: hanya ada satu monitor.
//!   Proyektor dibuka sebagai jendela biasa, atau (bila diatur) layar penuh
//!   dan dikendalikan dengan keyboard/clicker; tombol Esc kembali ke operator.
//!
//! Monitor dipantau terus: bila proyektor dicolok, dilepas, atau mode diganti
//! (Win+P) saat aplikasi berjalan, jendela proyektor dipindahkan otomatis.

use std::time::Duration;

use serde::Serialize;
#[cfg(desktop)]
use tauri::{LogicalSize, WebviewUrl, WebviewWindowBuilder};
use tauri::{AppHandle, Emitter, Manager, Monitor, PhysicalPosition};

use crate::db::Db;
use crate::error::Result;
use crate::settings;

pub const OUTPUT_WINDOW: &str = "output";
pub const STAGE_WINDOW: &str = "stage";
pub const DISPLAY_EVENT: &str = "display://changed";

/// Tempat jendela tampilan.
#[cfg_attr(mobile, allow(dead_code))]
pub enum Placement {
    /// Layar penuh tanpa bingkai di monitor ini.
    Fullscreen(Monitor),
    /// Jendela biasa 960×540 di layar utama.
    Windowed,
}

/// Pengaturan tampilan yang relevan.
#[cfg_attr(mobile, allow(dead_code))]
pub struct DisplaySettings {
    /// Nama monitor, "auto", atau "window".
    pub output_monitor: String,
    /// Buka proyektor otomatis bila monitor kedua terdeteksi.
    pub autostart: bool,
    /// Satu layar (Duplicate): proyektor layar penuh, bukan jendela.
    pub single_fullscreen: bool,
    pub stage_monitor: String,
}

pub fn read_settings(app: &AppHandle) -> Result<DisplaySettings> {
    let db = app.state::<Db>();
    let conn = db.lock();
    Ok(DisplaySettings {
        output_monitor: settings::get(&conn, "output_monitor")?.unwrap_or_else(|| "auto".into()),
        autostart: settings::get(&conn, "output_autostart")?.as_deref() != Some("off"),
        single_fullscreen: settings::get(&conn, "single_screen")?.as_deref() == Some("fullscreen"),
        stage_monitor: settings::get(&conn, "stage_monitor")?.unwrap_or_else(|| "window".into()),
    })
}

fn primary_position(app: &AppHandle) -> Option<PhysicalPosition<i32>> {
    app.primary_monitor().ok().flatten().map(|m| *m.position())
}

/// Monitor selain layar utama (monitor proyektor pada mode Extend).
fn secondary(app: &AppHandle) -> Result<Option<Monitor>> {
    let primary = primary_position(app);
    Ok(app.available_monitors()?.into_iter().find(|m| Some(*m.position()) != primary))
}

/// Menentukan tempat jendela dari pilihan di pengaturan.
pub fn resolve(app: &AppHandle, choice: &str, single_fullscreen: bool) -> Result<Placement> {
    if choice == "window" {
        return Ok(Placement::Windowed);
    }
    if choice != "auto" && !choice.is_empty() {
        if let Some(m) = app.available_monitors()?.into_iter().find(|m| m.name().map(String::as_str) == Some(choice)) {
            return Ok(Placement::Fullscreen(m));
        }
        // Monitor pilihan tidak terhubung: perlakukan seperti "auto".
    }
    if let Some(m) = secondary(app)? {
        return Ok(Placement::Fullscreen(m));
    }
    if single_fullscreen {
        if let Some(m) = app.primary_monitor()? {
            return Ok(Placement::Fullscreen(m));
        }
    }
    Ok(Placement::Windowed)
}

/// Tablet (Android): tidak ada jendela; proyektor tampil otomatis di layar
/// HDMI lewat MainActivity (Presentation), jadi penempatan tidak berlaku.
#[cfg(mobile)]
pub fn place(_app: &AppHandle, _label: &str, _placement: &Placement) -> Result<()> {
    Ok(())
}

#[cfg(mobile)]
pub async fn open(app: &AppHandle, _label: &str, _title: &str, _placement: Placement) -> Result<()> {
    emit_status(app);
    Ok(())
}

/// Memindahkan jendela yang sudah terbuka ke tempatnya.
#[cfg(desktop)]
pub fn place(app: &AppHandle, label: &str, placement: &Placement) -> Result<()> {
    let Some(window) = app.get_webview_window(label) else { return Ok(()) };
    match placement {
        Placement::Fullscreen(monitor) => {
            // Keluar dari layar penuh dulu agar Windows mau memindahkan jendela.
            if window.is_fullscreen()? {
                window.set_fullscreen(false)?;
            }
            window.set_decorations(false)?;
            window.set_position(*monitor.position())?;
            // Ukuran monitor juga diset: bila permintaan layar penuh diabaikan
            // (sebagian driver/WM), jendela tetap menutupi seluruh proyektor.
            window.set_size(*monitor.size())?;
            window.set_fullscreen(true)?;
        }
        Placement::Windowed => {
            if window.is_fullscreen()? {
                window.set_fullscreen(false)?;
            }
            window.set_decorations(true)?;
            window.set_size(LogicalSize::new(960.0, 540.0))?;
            if let Some(p) = primary_position(app) {
                window.set_position(PhysicalPosition::new(p.x + 60, p.y + 60))?;
            }
        }
    }
    Ok(())
}

/// Membuka jendela tampilan (atau menampilkannya bila sudah ada).
/// Harus dipanggil dari konteks async: membuat jendela dari command
/// sinkron bisa deadlock di Windows.
#[cfg(desktop)]
pub async fn open(app: &AppHandle, label: &str, title: &str, placement: Placement) -> Result<()> {
    if let Some(window) = app.get_webview_window(label) {
        place(app, label, &placement)?;
        window.show()?;
        window.set_focus()?;
        return Ok(());
    }
    let builder = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into())).title(title);
    let builder = match &placement {
        Placement::Fullscreen(monitor) => {
            let pos = monitor.position().to_logical::<f64>(monitor.scale_factor());
            let size = monitor.size().to_logical::<f64>(monitor.scale_factor());
            builder
                .position(pos.x, pos.y)
                .inner_size(size.width, size.height)
                .decorations(false)
                .fullscreen(true)
        }
        Placement::Windowed => builder.inner_size(960.0, 540.0),
    };
    builder.build()?;
    // Jendela operator tetap aktif agar tombol panah/clicker langsung berfungsi.
    if matches!(placement, Placement::Fullscreen(ref m) if Some(*m.position()) != primary_position(app)) {
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.set_focus();
        }
    }
    emit_status(app);
    Ok(())
}

pub async fn open_output(app: &AppHandle) -> Result<()> {
    let s = read_settings(app)?;
    let placement = resolve(app, &s.output_monitor, s.single_fullscreen)?;
    open(app, OUTPUT_WINDOW, "RISEN — Proyektor", placement).await
}

pub async fn open_stage(app: &AppHandle) -> Result<()> {
    let s = read_settings(app)?;
    let placement = match s.stage_monitor.as_str() {
        "window" => Placement::Windowed,
        name => app
            .available_monitors()?
            .into_iter()
            .find(|m| m.name().map(String::as_str) == Some(name))
            .map_or(Placement::Windowed, Placement::Fullscreen),
    };
    open(app, STAGE_WINDOW, "RISEN — Layar Panggung", placement).await
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayStatus {
    pub monitor_count: usize,
    /// Lebih dari satu monitor (mode Extend).
    pub extended: bool,
    pub output_open: bool,
    pub output_fullscreen: bool,
    /// Nama monitor tempat jendela proyektor berada.
    pub output_monitor: Option<String>,
}

#[cfg(mobile)]
pub fn status(app: &AppHandle) -> Result<DisplayStatus> {
    // Layar HDMI terhubung bila tampilan proyektor (Presentation) aktif menarik status.
    let connected = app.state::<crate::bridge::Bridge>().output_connected();
    Ok(DisplayStatus {
        monitor_count: if connected { 2 } else { 1 },
        extended: connected,
        output_open: connected,
        output_fullscreen: connected,
        output_monitor: connected.then(|| "HDMI".to_string()),
    })
}

#[cfg(desktop)]
pub fn status(app: &AppHandle) -> Result<DisplayStatus> {
    let monitors = app.available_monitors()?;
    let output = app.get_webview_window(OUTPUT_WINDOW);
    Ok(DisplayStatus {
        monitor_count: monitors.len(),
        extended: monitors.len() > 1,
        output_open: output.is_some(),
        output_fullscreen: output.as_ref().and_then(|w| w.is_fullscreen().ok()).unwrap_or(false),
        output_monitor: output
            .and_then(|w| w.current_monitor().ok().flatten())
            .and_then(|m| m.name().cloned()),
    })
}

pub fn emit_status(app: &AppHandle) {
    if let Ok(s) = status(app) {
        let _ = app.emit(DISPLAY_EVENT, s);
    }
}

#[cfg(desktop)]
type Signature = Vec<(String, i32, i32, u32, u32)>;

#[cfg(desktop)]
fn signature(app: &AppHandle) -> Signature {
    app.available_monitors()
        .map(|list| {
            list.iter()
                .map(|m| {
                    let (p, s) = (m.position(), m.size());
                    (m.name().cloned().unwrap_or_default(), p.x, p.y, s.width, s.height)
                })
                .collect()
        })
        .unwrap_or_default()
}

/// Dipanggil saat monitor berubah (dan sekali saat aplikasi mulai).
#[cfg(desktop)]
async fn on_monitors_changed(app: &AppHandle) -> Result<()> {
    let s = read_settings(app)?;
    let placement = resolve(app, &s.output_monitor, s.single_fullscreen)?;
    if app.get_webview_window(OUTPUT_WINDOW).is_some() {
        place(app, OUTPUT_WINDOW, &placement)?;
    } else if s.autostart && s.output_monitor != "window" && secondary(app)?.is_some() {
        // Mode Extend terdeteksi: proyektor langsung tampil di monitor kedua.
        open(app, OUTPUT_WINDOW, "RISEN — Proyektor", placement).await?;
    }
    emit_status(app);
    Ok(())
}

/// Tablet: status layar HDMI dikirim ulang bila berubah.
#[cfg(mobile)]
pub fn watch(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last = None;
        loop {
            let now = status(&app).ok();
            if now != last {
                emit_status(&app);
                last = now;
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    });
}

/// Memantau perubahan monitor setiap 2 detik di thread tersendiri.
#[cfg(desktop)]
pub fn watch(app: AppHandle) {
    std::thread::spawn(move || {
        // Beri waktu jendela operator tampil dulu.
        std::thread::sleep(Duration::from_millis(800));
        let mut last: Option<Signature> = None;
        loop {
            let current = signature(&app);
            if last.as_ref() != Some(&current) {
                if let Err(e) = tauri::async_runtime::block_on(on_monitors_changed(&app)) {
                    eprintln!("tampilan: {e}");
                }
                last = Some(current);
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    });
}
