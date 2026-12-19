//! Perintah yang dipanggil frontend lewat `invoke(...)`.

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

use crate::db::{self, Db, Song, SongInput, SongSummary};
use crate::error::Result;
use crate::live::{Live, LiveMode, LiveSlide, LiveState, LIVE_EVENT};

pub const OUTPUT_WINDOW: &str = "output";

fn conn<'a>(db: &'a State<'_, Db>) -> std::sync::MutexGuard<'a, rusqlite::Connection> {
    db.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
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
