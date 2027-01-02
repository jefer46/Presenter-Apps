//! Perintah yang dipanggil frontend lewat `invoke(...)`.

use serde::Deserialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::audio::{self, Audio};
use crate::bridge;
use crate::bible::{self, BibleInfo, BookInfo, PassageQuery, VerseRow};
use crate::db::{self, Db, Song, SongInput, SongSummary};
use crate::custom_theme::{self, CustomTheme, CustomThemeInput};
use crate::docx::{self, DocParagraph};
use crate::ewb;
use crate::service::{self, Service, ServiceInput, ServiceSummary};
use crate::error::{Error, Result};
use crate::live::{Countdown, Live, LiveMode, LiveSlide, LiveState, LIVE_EVENT};
use crate::media::{self, Media, MediaDir};
use crate::menu;
use crate::pptx;
use crate::remote::{self, Remote};
use crate::settings::{self, SETTINGS_EVENT};

use crate::display::{self, OUTPUT_WINDOW};

pub const MEDIA_CONTROL_EVENT: &str = "media://control";
pub const REMOTE_KEY_EVENT: &str = "remote://key";

fn conn<'a>(db: &'a State<'_, Db>) -> std::sync::MutexGuard<'a, rusqlite::Connection> {
    db.lock()
}

// ---------- Lagu ----------

#[tauri::command]
pub fn songs_search(db: State<'_, Db>, query: String, source: Option<String>) -> Result<Vec<SongSummary>> {
    db::search_songs_in(&conn(&db), &query, 500, source.as_deref())
}

/// Kelompok pustaka lagu per file impor.
#[tauri::command]
pub fn song_sources(db: State<'_, Db>) -> Result<Vec<db::SongSource>> {
    db::song_sources(&conn(&db))
}

#[tauri::command]
pub fn song_get(db: State<'_, Db>, id: i64) -> Result<Option<Song>> {
    db::get_song(&conn(&db), id)
}

#[tauri::command]
pub fn song_save(db: State<'_, Db>, song: SongInput) -> Result<Song> {
    db::save_song(&conn(&db), song)
}

/// Menyimpan banyak lagu sekaligus (impor buku lagu atau tata ibadah);
/// lagu yang sudah ada tidak ditambahkan lagi.
#[tauri::command]
pub fn songs_import(db: State<'_, Db>, songs: Vec<SongInput>) -> Result<db::SongImportReport> {
    db::import_songs(&mut conn(&db), songs)
}

/// Membaca pustaka lagu EasyWorship atau OpenLP; disimpan lewat `songs_import`.
#[tauri::command]
pub async fn song_library_read(paths: Vec<String>) -> Result<crate::songfile::ForeignLibrary> {
    let paths: Vec<std::path::PathBuf> = paths.into_iter().map(Into::into).collect();
    crate::songfile::read(&paths)
}

/// File dokumen terbesar yang dibaca untuk impor (PDF buku lagu, PowerPoint).
const MAX_DOCUMENT_FILE: u64 = 200 * 1024 * 1024;

/// Membaca file PDF/PowerPoint pilihan pengguna sebagai data biner
/// (diproses di jendela aplikasi, mis. oleh pdf.js). Hanya ekstensi
/// yang diizinkan agar perintah ini tidak bisa membaca file sembarang.
#[tauri::command]
pub async fn document_read(path: String) -> Result<tauri::ipc::Response> {
    let path = std::path::PathBuf::from(path);
    let ext = path.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase);
    if !matches!(ext.as_deref(), Some("pdf" | "pptx")) {
        return Err(crate::error::Error::Invalid("Hanya file PDF atau PowerPoint (.pptx)".into()));
    }
    if std::fs::metadata(&path)?.len() > MAX_DOCUMENT_FILE {
        return Err(crate::error::Error::Invalid("File terlalu besar".into()));
    }
    Ok(tauri::ipc::Response::new(std::fs::read(&path)?))
}

/// Menyalakan/mematikan server remote HP sesuai pengaturan. PIN dibuat
/// sekali saat pertama dinyalakan.
pub fn remote_apply<R: tauri::Runtime>(app: &AppHandle<R>) -> Result<()> {
    let remote = app.state::<Remote>();
    let db = app.state::<Db>();
    let (enabled, port, pin) = {
        let conn = conn(&db);
        let enabled = settings::get(&conn, "remote_enabled")?.as_deref() == Some("on");
        let port = settings::get(&conn, "remote_port")?
            .and_then(|p| p.parse::<u16>().ok())
            .filter(|p| *p >= 1024)
            .unwrap_or(remote::DEFAULT_PORT);
        let pin = match settings::get(&conn, "remote_pin")?.filter(|p| p.len() == 6) {
            Some(pin) => pin,
            None => {
                let pin = remote::new_pin();
                settings::set(&conn, "remote_pin", Some(&pin))?;
                pin
            }
        };
        (enabled, port, pin)
    };
    remote.set_pin(&pin);
    if enabled {
        remote.start(app, port);
    } else {
        remote.stop();
    }
    Ok(())
}

#[tauri::command]
pub fn remote_status(remote: State<'_, Remote>) -> remote::RemoteStatus {
    remote.status()
}

/// Susunan ibadah yang sedang dibuka, untuk daftar butir di ponsel.
#[tauri::command]
pub fn remote_publish(remote: State<'_, Remote>, snapshot: String) -> Result<()> {
    remote.publish(remote::parse_snapshot(&snapshot)?);
    Ok(())
}

/// PIN baru: semua ponsel yang terhubung harus memasukkan PIN lagi.
#[tauri::command]
pub fn remote_new_pin(app: AppHandle, db: State<'_, Db>, remote: State<'_, Remote>) -> Result<remote::RemoteStatus> {
    let pin = remote::new_pin();
    settings::set(&conn(&db), "remote_pin", Some(&pin))?;
    remote.set_pin(&pin);
    app.emit(SETTINGS_EVENT, ())?;
    Ok(remote.status())
}

/// Slide PowerPoint beserta id media gambar latarnya (sudah disalin ke pustaka media).
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PptxSlideOut {
    #[serde(flatten)]
    pub slide: pptx::PptSlide,
    pub media_id: Option<i64>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PptxOpened {
    pub slides: Vec<PptxSlideOut>,
    /// Media baru (gambar kecilnya dibuat di frontend).
    pub media: Vec<Media>,
}

/// Membuka file PowerPoint: membaca slide dan menyalin gambar latarnya ke
/// pustaka media. Ibadahnya dibuat di frontend.
#[tauri::command]
pub async fn pptx_open(db: State<'_, Db>, dir: State<'_, MediaDir>, path: String) -> Result<PptxOpened> {
    let path = std::path::PathBuf::from(path);
    let ext = path.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase);
    if ext.as_deref() != Some("pptx") {
        return Err(Error::Invalid("Pilih file PowerPoint .pptx (file .ppt lama: simpan ulang sebagai .pptx).".into()));
    }
    if std::fs::metadata(&path)?.len() > MAX_DOCUMENT_FILE {
        return Err(Error::Invalid("File terlalu besar".into()));
    }
    let data = std::fs::read(&path)?;
    let slides = pptx::read_slides(&data)?;
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("PowerPoint").to_string();
    let folder = media_dir(&dir).to_path_buf();

    let mut ids: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
    let mut media = Vec::new();
    let mut out = Vec::with_capacity(slides.len());
    for slide in slides {
        let media_id = match slide.image.clone() {
            Some(image) => match ids.get(&image) {
                Some(id) => Some(*id),
                None => {
                    let bytes = pptx::read_image(&data, &image)?;
                    let ext = image.rsplit('.').next().unwrap_or("png");
                    let guard = conn(&db);
                    let id = media::import_bytes(&guard, &folder, &format!("{stem} · slide {}", slide.number), ext, &bytes)?;
                    if let Some(m) = media::get(&guard, &folder, id)? {
                        media.push(m);
                    }
                    ids.insert(image, id);
                    Some(id)
                }
            },
            None => None,
        };
        out.push(PptxSlideOut { slide, media_id });
    }
    Ok(PptxOpened { slides: out, media })
}

#[tauri::command]
pub fn song_delete(db: State<'_, Db>, id: i64) -> Result<Vec<i64>> {
    db::delete_song(&conn(&db), id)
}

/// Urungkan hapus lagu.
#[tauri::command]
pub fn song_restore(db: State<'_, Db>, song: SongInput, linked: Vec<i64>) -> Result<Song> {
    db::restore_song(&mut conn(&db), song, &linked)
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

/// Urungkan hapus ibadah.
#[tauri::command]
pub fn service_restore(db: State<'_, Db>, service: ServiceInput) -> Result<Service> {
    service::restore(&mut conn(&db), service)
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

/// Mengubah status Live lalu menyiarkannya ke semua jendela.
fn update_live(app: &AppHandle, live: &State<'_, Live>, f: impl FnOnce(&mut LiveState)) -> Result<LiveState> {
    let state = {
        let mut guard = live.lock();
        f(&mut guard);
        guard.clone()
    };
    broadcast(app, &state)?;
    Ok(state)
}

#[tauri::command]
pub fn live_set_slide(
    app: AppHandle,
    live: State<'_, Live>,
    slide: Option<LiveSlide>,
    next: Option<LiveSlide>,
) -> Result<LiveState> {
    update_live(&app, &live, |s| {
        s.show(slide);
        s.next = next;
    })
}

/// Memperbarui slide berikutnya (untuk layar panggung) tanpa mengubah proyektor.
#[tauri::command]
pub fn live_set_next(app: AppHandle, live: State<'_, Live>, next: Option<LiveSlide>) -> Result<LiveState> {
    update_live(&app, &live, |s| s.next = next)
}

#[tauri::command]
pub fn live_set_mode(app: AppHandle, live: State<'_, Live>, mode: LiveMode) -> Result<LiveState> {
    if mode == LiveMode::Countdown && live.lock().countdown.is_none() {
        return Err(Error::Invalid("Hitung mundur belum diatur".into()));
    }
    update_live(&app, &live, |s| s.mode = mode)
}

#[tauri::command]
pub fn live_set_message(app: AppHandle, live: State<'_, Live>, message: Option<String>) -> Result<LiveState> {
    let message = message.map(|m| m.trim().chars().take(300).collect::<String>()).filter(|m| !m.is_empty());
    update_live(&app, &live, |s| s.message = message)
}

/// Lapisan yang bisa dibersihkan/dimunculkan sendiri-sendiri; nilai kosong = tidak diubah.
#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayersInput {
    pub hide_background: Option<bool>,
    pub logo: Option<bool>,
    pub clock: Option<bool>,
}

#[tauri::command]
pub fn live_set_layers(app: AppHandle, live: State<'_, Live>, layers: LayersInput) -> Result<LiveState> {
    update_live(&app, &live, |s| {
        if let Some(v) = layers.hide_background {
            s.hide_background = v;
        }
        if let Some(v) = layers.logo {
            s.props.logo = v;
        }
        if let Some(v) = layers.clock {
            s.props.clock = v;
        }
    })
}

/// Bersihkan semua: teks, latar, props, dan pesan (layar menjadi hitam polos).
#[tauri::command]
pub fn live_clear_all(app: AppHandle, live: State<'_, Live>) -> Result<LiveState> {
    update_live(&app, &live, |s| {
        s.mode = LiveMode::Clear;
        s.hide_background = true;
        s.props = Default::default();
        s.message = None;
    })
}

/// Memulai (Some) atau menghentikan (None) hitung mundur di layar.
#[tauri::command]
pub fn live_set_countdown(app: AppHandle, live: State<'_, Live>, countdown: Option<Countdown>) -> Result<LiveState> {
    update_live(&app, &live, |s| {
        match countdown {
            Some(_) => s.mode = LiveMode::Countdown,
            None if s.mode == LiveMode::Countdown => s.mode = LiveMode::Normal,
            None => {}
        }
        s.countdown = countdown;
    })
}

/// Kendali video tayangan di proyektor: "play", "pause", atau "restart".
#[tauri::command]
pub fn live_media_control(app: AppHandle, action: String) -> Result<()> {
    if !matches!(action.as_str(), "play" | "pause" | "restart") {
        return Err(Error::Invalid(format!("Perintah tidak dikenal: {action}")));
    }
    app.emit(MEDIA_CONTROL_EVENT, action)?;
    Ok(())
}

// ---------- Jendela tampilan (proyektor dan layar panggung) ----------

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub primary: bool,
}

#[tauri::command]
pub fn monitors_list(app: AppHandle) -> Result<Vec<MonitorInfo>> {
    let primary = app.primary_monitor()?.map(|m| *m.position());
    Ok(app
        .available_monitors()?
        .into_iter()
        .enumerate()
        .map(|(i, m)| MonitorInfo {
            name: m.name().cloned().unwrap_or_else(|| format!("Monitor {}", i + 1)),
            width: m.size().width,
            height: m.size().height,
            x: m.position().x,
            y: m.position().y,
            primary: Some(*m.position()) == primary,
        })
        .collect())
}

/// Harus `async`: membuat jendela dari command sinkron bisa deadlock di Windows.
#[tauri::command]
pub async fn output_open(app: AppHandle) -> Result<()> {
    display::open_output(&app).await
}

#[tauri::command]
pub async fn stage_open(app: AppHandle) -> Result<()> {
    display::open_stage(&app).await
}

/// Proyektor keluar dari layar penuh (Esc di jendela proyektor pada mode satu layar).
#[tauri::command]
pub fn output_windowed(app: AppHandle) -> Result<()> {
    display::place(&app, OUTPUT_WINDOW, &display::Placement::Windowed)?;
    if let Some(main) = app.get_webview_window("main") {
        main.set_focus()?;
    }
    display::emit_status(&app);
    Ok(())
}

/// Menerapkan ulang pengaturan monitor pada jendela proyektor yang terbuka.
#[tauri::command]
pub fn output_reposition(app: AppHandle) -> Result<()> {
    let s = display::read_settings(&app)?;
    let placement = display::resolve(&app, &s.output_monitor, s.single_fullscreen)?;
    display::place(&app, OUTPUT_WINDOW, &placement)?;
    display::emit_status(&app);
    Ok(())
}

#[tauri::command]
pub fn display_status(app: AppHandle) -> Result<display::DisplayStatus> {
    display::status(&app)
}

/// Tombol yang ditekan di jendela proyektor/panggung diteruskan ke operator,
/// agar clicker tetap berfungsi walau jendela proyektor yang aktif.
#[tauri::command]
pub fn remote_key(app: AppHandle, key: String) -> Result<()> {
    if key.len() > 20 {
        return Err(Error::Invalid("Tombol tidak valid".into()));
    }
    app.emit_to("main", REMOTE_KEY_EVENT, key)?;
    Ok(())
}

#[tauri::command]
pub fn output_close(app: AppHandle) -> Result<()> {
    if let Some(window) = app.get_webview_window(OUTPUT_WINDOW) {
        window.close()?;
    }
    display::emit_status(&app);
    Ok(())
}

// ---------- Media ----------

fn media_dir<'a>(dir: &'a State<'_, MediaDir>) -> &'a std::path::Path {
    &dir.0
}

#[tauri::command]
pub fn media_list(db: State<'_, Db>, dir: State<'_, MediaDir>) -> Result<Vec<Media>> {
    media::list(&conn(&db), media_dir(&dir))
}

/// Menyalin file ke folder media. Penyalinan dilakukan di luar kunci
/// database agar video besar tidak membuat layar operator macet.
#[tauri::command]
pub async fn media_import(db: State<'_, Db>, dir: State<'_, MediaDir>, path: String) -> Result<Media> {
    let src = std::path::PathBuf::from(&path);
    let folder = media_dir(&dir).to_path_buf();
    let (pending, _kind) = media::begin_import(&conn(&db), &src)?;
    if let Err(e) = std::fs::copy(&src, folder.join(&pending.file)) {
        media::abort_import(&conn(&db), &folder, &pending);
        return Err(e.into());
    }
    let guard = conn(&db);
    media::finish_import(&guard, &pending)?;
    media::get(&guard, &folder, pending.id)?.ok_or_else(|| Error::Invalid("Media hilang setelah impor".into()))
}

// ---------- Audio ----------

#[tauri::command]
pub fn audio_list(db: State<'_, Db>, dir: State<'_, MediaDir>) -> Result<Vec<Audio>> {
    audio::list(&conn(&db), media_dir(&dir))
}

#[tauri::command]
pub async fn audio_import(db: State<'_, Db>, dir: State<'_, MediaDir>, path: String) -> Result<Audio> {
    let src = std::path::PathBuf::from(&path);
    let folder = media_dir(&dir).to_path_buf();
    let (id, file) = audio::begin_import(&conn(&db), &src)?;
    if let Err(e) = std::fs::copy(&src, folder.join(&file)) {
        let _ = std::fs::remove_file(folder.join(&file));
        audio::delete(&conn(&db), &folder, id)?;
        return Err(e.into());
    }
    let guard = conn(&db);
    audio::finish_import(&guard, id, &file)?;
    audio::get(&guard, &folder, id)?.ok_or_else(|| Error::Invalid("Audio hilang setelah impor".into()))
}

#[tauri::command]
pub fn audio_rename(db: State<'_, Db>, id: i64, name: String) -> Result<()> {
    audio::rename(&conn(&db), id, &name)
}

#[tauri::command]
pub fn audio_delete(db: State<'_, Db>, dir: State<'_, MediaDir>, id: i64) -> Result<()> {
    audio::delete(&conn(&db), media_dir(&dir), id)
}

// ---------- Template buatan sendiri (.rwt) ----------

const MAX_TEMPLATE_FILE: u64 = 1024 * 1024;

/// Hanya ekstensi .rwt, agar perintah ini tidak bisa membaca/menulis file sembarang.
fn template_path(path: &str) -> Result<std::path::PathBuf> {
    let path = std::path::PathBuf::from(path);
    match path.extension().and_then(|e| e.to_str()) {
        Some(e) if e.eq_ignore_ascii_case("rwt") => Ok(path),
        _ => Err(Error::Invalid("Pilih file template RISEN (.rwt)".into())),
    }
}

#[tauri::command]
pub async fn templates_save(path: String, document: String) -> Result<()> {
    std::fs::write(template_path(&path)?, document)?;
    Ok(())
}

#[tauri::command]
pub async fn templates_read(path: String) -> Result<String> {
    let path = template_path(&path)?;
    if std::fs::metadata(&path)?.len() > MAX_TEMPLATE_FILE {
        return Err(Error::Invalid("File terlalu besar".into()));
    }
    String::from_utf8(std::fs::read(path)?).map_err(|_| Error::Invalid("Isi file template rusak".into()))
}

// ---------- Tampilan OBS ----------

/// Menyalakan/mematikan halaman OBS sesuai pengaturan (di tablet server selalu hidup).
pub fn obs_apply<R: tauri::Runtime>(app: &AppHandle<R>) -> Result<()> {
    let on = settings::get(&app.state::<Db>().lock(), "obs_enabled")?.as_deref() == Some("on");
    if on || cfg!(mobile) || std::env::var_os("RISEN_BRIDGE").is_some() {
        bridge::start(app);
    } else {
        app.state::<bridge::Bridge>().disable();
    }
    Ok(())
}

#[tauri::command]
pub fn obs_status(bridge: State<'_, bridge::Bridge>) -> bridge::BridgeStatus {
    bridge.status()
}

// ---------- File ibadah .rwp ----------

/// Menyimpan ibadah ke file .rwp beserta foto/video yang dipakainya.
#[tauri::command]
pub async fn rwp_save(db: State<'_, Db>, dir: State<'_, MediaDir>, path: String, document: String, media_ids: Vec<i64>) -> Result<()> {
    let files = crate::rwp::media_files(&conn(&db), media_dir(&dir), &media_ids)?;
    crate::rwp::write(std::path::Path::new(&path), &document, &files)
}

/// Media dari file .rwp yang sudah disalin ke pustaka: id lama → media baru.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RwpMedia {
    old_id: i64,
    media: Media,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RwpOpened {
    document: String,
    media: Vec<RwpMedia>,
    /// Jumlah media yang tidak bisa dibuka (rusak atau formatnya tidak didukung).
    skipped: usize,
}

/// Membuka file .rwp: dokumen dikembalikan ke frontend, media disalin ke pustaka.
#[tauri::command]
pub async fn rwp_open(db: State<'_, Db>, dir: State<'_, MediaDir>, path: String) -> Result<RwpOpened> {
    let src = std::path::PathBuf::from(&path);
    let folder = media_dir(&dir).to_path_buf();
    let opened = crate::rwp::read(&src)?;
    let mut media = Vec::new();
    let mut skipped = 0;
    for entry in &opened.media {
        let Some((kind, ext)) = crate::rwp::media_kind(&entry.file) else {
            skipped += 1;
            continue;
        };
        let (pending, _) = media::begin_named(&conn(&db), &entry.name, kind, &ext)?;
        // Disalin di luar kunci database (video bisa besar).
        if crate::rwp::extract(&src, &entry.file, kind.max_bytes(), &folder.join(&pending.file)).is_err() {
            media::abort_import(&conn(&db), &folder, &pending);
            skipped += 1;
            continue;
        }
        let guard = conn(&db);
        media::finish_import(&guard, &pending)?;
        let _ = media::update(&guard, pending.id, &entry.name, entry.dim.clamp(0, 90));
        if let Some(m) = media::get(&guard, &folder, pending.id)? {
            media.push(RwpMedia { old_id: entry.id, media: m });
        }
    }
    Ok(RwpOpened { document: opened.document, media, skipped })
}

#[tauri::command]
pub fn media_update(db: State<'_, Db>, id: i64, name: String, dim: i64) -> Result<()> {
    media::update(&conn(&db), id, &name, dim)
}

#[tauri::command]
pub fn media_set_thumb(db: State<'_, Db>, dir: State<'_, MediaDir>, id: i64, jpeg: Vec<u8>) -> Result<()> {
    media::set_thumb(&conn(&db), media_dir(&dir), id, &jpeg)
}

#[tauri::command]
pub fn media_delete(db: State<'_, Db>, dir: State<'_, MediaDir>, id: i64) -> Result<()> {
    media::delete(&conn(&db), media_dir(&dir), id)
}

// ---------- Pengaturan ----------

#[tauri::command]
pub fn settings_get(db: State<'_, Db>) -> Result<std::collections::HashMap<String, String>> {
    settings::all(&conn(&db))
}

// ---------- Tema Saya ----------

#[tauri::command]
pub fn custom_themes_list(db: State<'_, Db>) -> Result<Vec<CustomTheme>> {
    custom_theme::list(&conn(&db))
}

#[tauri::command]
pub fn custom_theme_save(app: AppHandle, db: State<'_, Db>, theme: CustomThemeInput) -> Result<CustomTheme> {
    let saved = custom_theme::save(&conn(&db), theme)?;
    // Jendela proyektor dan panggung memuat ulang daftar tema bersama pengaturan.
    app.emit(SETTINGS_EVENT, ())?;
    Ok(saved)
}

#[tauri::command]
pub fn custom_theme_delete(app: AppHandle, db: State<'_, Db>, id: i64) -> Result<()> {
    custom_theme::delete(&conn(&db), id)?;
    app.emit(SETTINGS_EVENT, ())?;
    Ok(())
}

#[tauri::command]
pub fn settings_set(app: AppHandle, db: State<'_, Db>, key: String, value: Option<String>) -> Result<()> {
    settings::set(&conn(&db), &key, value.as_deref())?;
    if key == "ui_language" {
        menu::install(&app, value.as_deref().unwrap_or("id"))?;
    }
    if key == "remote_enabled" || key == "remote_port" {
        remote_apply(&app)?;
    }
    if key == "obs_enabled" {
        obs_apply(&app)?;
    }
    app.emit(SETTINGS_EVENT, ())?;
    Ok(())
}

// ---------- Data: cadangan dan pemulihan ----------

#[tauri::command]
pub async fn data_backup(db: State<'_, Db>, path: String) -> Result<()> {
    db::backup(&conn(&db), std::path::Path::new(&path))
}

#[tauri::command]
pub async fn data_restore(app: AppHandle, db: State<'_, Db>, path: String) -> Result<()> {
    {
        let mut guard = conn(&db);
        db::restore(&mut guard, std::path::Path::new(&path))?;
        media::cleanup_pending(&guard)?;
        audio::cleanup_pending(&guard)?;
    }
    app.emit(SETTINGS_EVENT, ())?;
    Ok(())
}

/// Membuka folder data aplikasi (database dan media) di pengelola file.
#[tauri::command]
pub fn data_folder_open(app: AppHandle) -> Result<()> {
    let dir = app.path().app_data_dir()?;
    #[cfg(target_os = "windows")]
    let program = "explorer";
    #[cfg(target_os = "macos")]
    let program = "open";
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let program = "xdg-open";
    std::process::Command::new(program).arg(&dir).spawn()?;
    Ok(())
}
