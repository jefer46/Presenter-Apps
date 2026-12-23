mod bible;
mod commands;
mod custom_theme;
mod db;
mod display;
mod docx;
mod error;
mod layer;
mod ewb;
mod live;
mod media;
mod pptx;
mod remote;
mod rwp;
mod menu;
mod service;
mod settings;

use std::sync::Mutex;

use tauri::{Listener, Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(live::Live::default())
        .manage(remote::Remote::default())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = db::open(&dir.join("presenter.db"))?;
            media::cleanup_pending(&conn)?;
            app.manage(db::Db(Mutex::new(conn)));

            let media_dir = dir.join("media");
            std::fs::create_dir_all(&media_dir)?;
            app.manage(media::MediaDir(media_dir));

            // Menu hanya di jendela operator (di macOS menu selalu milik aplikasi).
            let lang = settings::get(&app.state::<db::Db>().0.lock().expect("db"), "ui_language")?;
            menu::install(app.handle(), lang.as_deref().unwrap_or("id"))?;

            // Remote HP: versi status naik setiap kali Live berubah (long-poll ponsel bangun).
            let shared = app.state::<remote::Remote>().shared.clone();
            app.listen_any(live::LIVE_EVENT, move |_| shared.bump());
            commands::remote_apply(app.handle())?;

            // Pantau monitor: mode Extend langsung menampilkan proyektor di monitor kedua.
            display::watch(app.handle().clone());
            Ok(())
        })
        .on_menu_event(menu::handle)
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
            commands::rwp_save,
            commands::rwp_open,
            commands::song_get,
            commands::song_save,
            commands::song_delete,
            commands::song_restore,
            commands::song_sources,
            commands::service_restore,
            commands::songs_import,
            commands::document_read,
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
            commands::live_set_next,
            commands::live_set_message,
            commands::live_set_layers,
            commands::live_clear_all,
            commands::live_set_countdown,
            commands::live_media_control,
            commands::monitors_list,
            commands::output_open,
            commands::output_close,
            commands::stage_open,
            commands::output_windowed,
            commands::output_reposition,
            commands::display_status,
            commands::remote_key,
            commands::media_list,
            commands::media_import,
            commands::pptx_open,
            commands::remote_status,
            commands::remote_publish,
            commands::remote_new_pin,
            commands::media_update,
            commands::media_set_thumb,
            commands::media_delete,
            commands::settings_get,
            commands::settings_set,
            commands::custom_themes_list,
            commands::custom_theme_save,
            commands::custom_theme_delete,
            commands::data_backup,
            commands::data_restore,
            commands::data_folder_open,
        ])
        .run(tauri::generate_context!())
        .expect("gagal menjalankan aplikasi");
}
