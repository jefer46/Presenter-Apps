mod bible;
mod commands;
mod db;
mod docx;
mod error;
mod ewb;
mod live;
mod service;

use std::sync::Mutex;

use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(live::Live::default())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = db::open(&dir.join("presenter.db"))?;
            app.manage(db::Db(Mutex::new(conn)));
            Ok(())
        })
        .on_window_event(|window, event| {
            // Menutup jendela operator menutup seluruh aplikasi,
            // termasuk jendela output di proyektor.
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { .. } = event {
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::songs_search,
            commands::song_get,
            commands::song_save,
            commands::song_delete,
            commands::bible_import,
            commands::bibles_list,
            commands::bible_delete,
            commands::bible_books,
            commands::bible_passage,
            commands::bible_search,
            commands::services_list,
            commands::service_get,
            commands::service_save,
            commands::service_delete,
            commands::service_duplicate,
            commands::docx_read,
            commands::live_get,
            commands::live_set_slide,
            commands::live_set_mode,
            commands::output_open,
            commands::output_close,
        ])
        .run(tauri::generate_context!())
        .expect("gagal menjalankan aplikasi");
}
