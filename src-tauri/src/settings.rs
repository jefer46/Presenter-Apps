//! Pengaturan aplikasi (kunci–nilai) di SQLite, ikut tersimpan di cadangan.

use std::collections::HashMap;

use rusqlite::{params, Connection, OptionalExtension};

use crate::error::{Error, Result};

pub const SETTINGS_EVENT: &str = "settings://changed";

/// Kunci yang dikenal. Kunci lain ditolak agar data tidak tercampur sampah.
pub const KEYS: &[&str] = &[
    "output_monitor", // nama monitor proyektor, "auto", atau "window"
    "output_autostart", // "on" (bawaan) atau "off": buka proyektor otomatis bila ada monitor kedua
    "single_screen",  // satu layar/Duplicate: "window" (bawaan) atau "fullscreen"
    "stage_monitor",  // nama monitor layar panggung, atau "window"
    "logo_media_id",  // id media untuk layar logo
    "church_name",    // nama gereja (layar logo bila belum ada gambar logo)
    "text_scale",     // ukuran teks maksimum: 0.8–1.4
    "transition",     // efek teks: none, fade, rise, drop, zoom, blur, slide, wipe
    "transition_ms",  // durasi efek teks (ms)
    "scene_transition", // efek ganti latar/mode: none, fade, dip, zoom, slide, up, blur
    "scene_transition_ms", // durasi efek ganti latar/mode (ms)
    "lyric_lines",    // baris lirik per slide: 2–8
    "default_theme",  // id tema bawaan
    "ui_theme",       // tampilan aplikasi operator: "dark" (bawaan), "light", atau "system"
    "ui_language",    // bahasa antarmuka: "id" (bawaan) atau "en"
    "song_title",     // judul lagu di slide lirik: "on" (bawaan) atau "off"
    "remote_enabled", // remote HP lewat Wi-Fi: "on" atau "off" (bawaan)
    "remote_port",    // port server remote (bawaan 8765)
    "remote_pin",     // PIN 6 angka untuk ponsel
    "aspect_ratio",   // rasio slide: "16:9" (bawaan), "16:10", "4:3"
    "slide_font",     // huruf slide bawaan; kosong = huruf tema
    "min_font",       // ukuran huruf minimum sebelum teks dipecah: off, small, medium (bawaan), large
    "font_mode",      // auto (bawaan) atau uniform: satu ukuran huruf untuk semua slide
    "uniform_font",   // ukuran huruf mode seragam, persen tinggi slide: 3.5–11
    "logo_bg",        // latar layar logo: theme (bawaan), black, media
    "logo_bg_media",  // id media latar layar logo (bila logo_bg = media)
    "logo_size",      // ukuran gambar di layar logo: small, medium, large (bawaan), full
    "logo_name",      // on: nama gereja ditampilkan di bawah gambar logo
    "logo_caption",   // teks tambahan di layar logo, mis. "Selamat Beribadah"
    "logo_text",      // teks bebas layar logo (baris "# " = besar); kosong = nama gereja + teks tambahan
    "logo_style",     // JSON huruf/ukuran/warna teks layar logo
    "logo_bg_color",  // warna latar layar logo "#rrggbb" (bila logo_bg = color)
    "prop_logo_media", // id gambar logo pojok; kosong = sama dengan gambar logo
    "message_size",   // pesan di layar: small, medium (bawaan), large
    "message_speed",  // kecepatan pesan berjalan: slow, normal (bawaan), fast
    "message_position", // posisi pesan: bottom (bawaan) atau top
    "message_style",  // gaya pesan: red (bawaan), dark, gold, blue, light, glass
    "message_motion", // auto (bawaan), scroll, static
    "prop_logo_corner",  // pojok logo kecil: top-left, top-right (bawaan), bottom-left, bottom-right
    "prop_clock_corner", // pojok jam: top-left (bawaan), top-right, bottom-left, bottom-right
    "prop_size",         // ukuran props: small, medium (bawaan), large
    "clock_format",      // jam 24 (bawaan) atau 12
    "text_outline",      // garis tepi huruf slide bawaan "#rrggbb"; kosong = tanpa
    "text_outline_width", // tebal garis tepi huruf, persen tinggi huruf: 1–15
    "warta_logos",       // JSON logo Warta per kata kunci ibadah: [{"k":"WKI","m":<id media>}]
    "slide_design",        // JSON tampilan bawaan: warna P/J/P+J dan desain judul lagu
    "slide_templates",   // JSON template buatan pengguna (hasil ubah warna)
    "favorite_themes",    // JSON id tema favorit
    "favorite_templates", // JSON id template slide favorit
    "obs_enabled",       // tampilan OBS di 127.0.0.1: "on" atau "off" (bawaan)
    "obs_look",          // JSON tampilan OBS (letak, ukuran, warna; lihat src/lib/obs.ts)
    "audio_volume",      // volume pemutar audio: 0–1
    "audio_repeat",      // off, all, one
];

/// Panjang nilai maksimum; daftar JSON (logo Warta, template) boleh lebih panjang.
fn max_len(key: &str) -> usize {
    match key {
        "warta_logos" => 4000,
        "slide_design" | "favorite_themes" | "favorite_templates" => 4000,
        "slide_templates" => 100_000,
        _ => 500,
    }
}

pub fn all(conn: &Connection) -> Result<HashMap<String, String>> {
    let mut stmt = conn.prepare_cached("SELECT key, value FROM settings")?;
    let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn get(conn: &Connection, key: &str) -> Result<Option<String>> {
    Ok(conn
        .query_row("SELECT value FROM settings WHERE key = ?1", params![key], |r| r.get(0))
        .optional()?)
}

/// Menyimpan pengaturan; `None` atau teks kosong menghapusnya (kembali ke bawaan).
pub fn set(conn: &Connection, key: &str, value: Option<&str>) -> Result<()> {
    if !KEYS.contains(&key) {
        return Err(Error::Invalid(format!("Pengaturan tidak dikenal: {key}")));
    }
    match value.map(str::trim).filter(|v| !v.is_empty()) {
        Some(v) if v.len() > max_len(key) => Err(Error::Invalid("Nilai pengaturan terlalu panjang".into())),
        Some(v) => {
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?1, ?2)
                 ON CONFLICT (key) DO UPDATE SET value = excluded.value",
                params![key, v],
            )?;
            Ok(())
        }
        None => {
            conn.execute("DELETE FROM settings WHERE key = ?1", params![key])?;
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;

    #[test]
    fn set_get_and_clear() {
        let conn = open_in_memory().unwrap();
        set(&conn, "church_name", Some("  Jemaat Contoh ")).unwrap();
        set(&conn, "text_scale", Some("1.2")).unwrap();
        set(&conn, "text_scale", Some("1.1")).unwrap();
        assert_eq!(get(&conn, "church_name").unwrap().as_deref(), Some("Jemaat Contoh"));
        assert_eq!(all(&conn).unwrap().get("text_scale").map(String::as_str), Some("1.1"));
        set(&conn, "church_name", Some("")).unwrap();
        assert_eq!(get(&conn, "church_name").unwrap(), None);
        assert!(set(&conn, "rahasia", Some("x")).is_err());
    }

    #[test]
    fn saved_templates_may_be_long() {
        let conn = open_in_memory().unwrap();
        let long = format!("[{}]", vec![r##"{"name":"Khotbah Biru","id":"khotbah-1","colors":{"c1":"#112233"}}"##; 100].join(","));
        set(&conn, "slide_templates", Some(&long)).unwrap();
        assert!(set(&conn, "slide_design", Some(&long)).is_err());
    }

    #[test]
    fn warta_logos_may_be_longer() {
        let conn = open_in_memory().unwrap();
        let long = format!("[{}]", vec![r#"{"k":"IBADAH KATEGORIAL","m":123}"#; 30].join(","));
        assert!(long.len() > 500);
        set(&conn, "warta_logos", Some(&long)).unwrap();
        assert!(set(&conn, "church_name", Some(&long)).is_err());
    }
}
