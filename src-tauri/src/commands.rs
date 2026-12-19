//! Perintah yang dipanggil frontend lewat `invoke(...)`.

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

use crate::bible::{self, BibleInfo, BookInfo, PassageQuery, VerseRow};
use crate::db::{self, Db, Song, SongInput, SongSummary};
use crate::docx::{self, DocParagraph};
use crate::ewb;
use crate::service::{self, Service, ServiceInput, ServiceSummary};
use crate::error::Result;
use crate::live::{Live, LiveMode, LiveSlide, LiveState, LIVE_EVENT};

pub const OUTPUT_WINDOW: &str = "output";

fn conn<'a>(db: &'a State<'_, Db>) -> std::sync::MutexGuard<'a, rusqlite::Connection> {
    db.lock()
}

// ---------- Lagu ----------

#[tauri::command]
pub fn songs_search(db: State<'_, Db>, query: String) -> Result<Vec<SongSummary>> {
    db::search_songs(&conn(&db), &query, 200)
}

#[tauri::command]
pub fn song_get(db: State<'_, Db>, id: i64) -> Result<Option<Song>> {
    db::get_song(&conn(&db), id)
}

#[tauri::command]
pub fn song_save(db: State<'_, Db>, song: SongInput) -> Result<Song> {
    db::save_song(&conn(&db), song)
}

#[tauri::command]
pub fn song_delete(db: State<'_, Db>, id: i64) -> Result<()> {
    db::delete_song(&conn(&db), id)
}

// ---------- Alkitab ----------

/// File .ewb terbesar yang dikenal sekitar 5 MB; batas ini menolak file salah pilih.
const MAX_BIBLE_FILE: u64 = 64 * 1024 * 1024;

/// Mengimpor file Alkitab EasyWorship (.ewb) ke database lokal.
/// `async` agar proses impor tidak membekukan jendela.
#[tauri::command]
pub async fn bible_import(db: State<'_, Db>, path: String, name: String) -> Result<BibleInfo> {
    let path = std::path::PathBuf::from(path);
    if std::fs::metadata(&path)?.len() > MAX_BIBLE_FILE {
        return Err(crate::error::Error::Invalid("File terlalu besar untuk file Alkitab".into()));
    }
    let parsed = ewb::parse(&std::fs::read(&path)?)?;
    let source = path.file_name().map(|n| n.to_string_lossy().into_owned());
    bible::import(&mut db.lock(), &name, source.as_deref(), &parsed)
}

#[tauri::command]
pub fn bibles_list(db: State<'_, Db>) -> Result<Vec<BibleInfo>> {
    bible::list(&conn(&db))
}

#[tauri::command]
pub fn bible_delete(db: State<'_, Db>, id: i64) -> Result<()> {
    bible::delete(&conn(&db), id)
}

#[tauri::command]
pub fn bible_books(db: State<'_, Db>, bible_id: i64) -> Result<Vec<BookInfo>> {
    bible::books(&conn(&db), bible_id)
}

#[tauri::command]
pub fn bible_passage(db: State<'_, Db>, query: PassageQuery) -> Result<Vec<VerseRow>> {
    bible::passage(&conn(&db), &query)
}

#[tauri::command]
pub fn bible_search(db: State<'_, Db>, bible_id: i64, query: String) -> Result<Vec<VerseRow>> {
    bible::search(&conn(&db), bible_id, &query, 100)
}

// ---------- Susunan ibadah ----------

#[tauri::command]
pub fn services_list(db: State<'_, Db>) -> Result<Vec<ServiceSummary>> {
    service::list(&conn(&db))
}

#[tauri::command]
pub fn service_get(db: State<'_, Db>, id: i64) -> Result<Option<Service>> {
    service::get(&conn(&db), id)
}

#[tauri::command]
pub fn service_save(db: State<'_, Db>, service: ServiceInput) -> Result<Service> {
    service::save(&mut db.lock(), service)
}

#[tauri::command]
pub fn service_delete(db: State<'_, Db>, id: i64) -> Result<()> {
    service::delete(&conn(&db), id)
}

#[tauri::command]
pub fn service_duplicate(db: State<'_, Db>, id: i64, title: String, date: Option<String>) -> Result<Service> {
    service::duplicate(&mut db.lock(), id, title, date)
}

/// File Word tata ibadah biasanya < 5 MB (gambar logo termasuk).
const MAX_DOCX_FILE: u64 = 64 * 1024 * 1024;

/// Membaca paragraf dari file Word; pengenalan struktur dilakukan di frontend.
#[tauri::command]
pub async fn docx_read(path: String) -> Result<Vec<DocParagraph>> {
    if std::fs::metadata(&path)?.len() > MAX_DOCX_FILE {
        return Err(crate::error::Error::Invalid("File Word terlalu besar".into()));
    }
    docx::read_paragraphs(&std::fs::read(&path)?)
}

// ---------- Live ----------

fn broadcast(app: &AppHandle, state: &LiveState) -> Result<()> {
    app.emit(LIVE_EVENT, state)?;
    Ok(())
}

#[tauri::command]
pub fn live_get(live: State<'_, Live>) -> LiveState {
    live.lock().clone()
}

#[tauri::command]
pub fn live_set_slide(
    app: AppHandle,
    live: State<'_, Live>,
    slide: Option<LiveSlide>,
) -> Result<LiveState> {
    let state = {
        let mut guard = live.lock();
        guard.show(slide);
        guard.clone()
    };
    broadcast(&app, &state)?;
    Ok(state)
}

#[tauri::command]
pub fn live_set_mode(app: AppHandle, live: State<'_, Live>, mode: LiveMode) -> Result<LiveState> {
    let state = {
        let mut guard = live.lock();
        guard.mode = mode;
        guard.clone()
    };
    broadcast(&app, &state)?;
    Ok(state)
}

// ---------- Jendela output (proyektor) ----------

/// Membuka jendela output. Bila ada monitor kedua, jendela dibuka layar
/// penuh di sana; bila tidak, dibuka sebagai jendela biasa untuk uji coba.
///
/// Harus `async`: membuat jendela dari command sinkron bisa deadlock di Windows.
#[tauri::command]
pub async fn output_open(app: AppHandle) -> Result<()> {
    if let Some(window) = app.get_webview_window(OUTPUT_WINDOW) {
        window.show()?;
        window.set_focus()?;
        return Ok(());
    }

    let primary_pos = app.primary_monitor()?.map(|m| *m.position());
    let secondary = app
        .available_monitors()?
        .into_iter()
        .find(|m| Some(*m.position()) != primary_pos);

    let builder = WebviewWindowBuilder::new(&app, OUTPUT_WINDOW, WebviewUrl::App("index.html".into()))
        .title("Presenter Gereja — Output");

    let builder = match secondary {
        Some(monitor) => {
            let pos = monitor.position().to_logical::<f64>(monitor.scale_factor());
            builder
                .position(pos.x, pos.y)
                .decorations(false)
                .fullscreen(true)
        }
        None => builder.inner_size(960.0, 540.0),
    };

    builder.build()?;
    Ok(())
}

#[tauri::command]
pub fn output_close(app: AppHandle) -> Result<()> {
    if let Some(window) = app.get_webview_window(OUTPUT_WINDOW) {
        window.close()?;
    }
    Ok(())
}
