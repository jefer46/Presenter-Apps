//! Pustaka audio: musik latar dan iringan yang disalin ke folder media.
//! Pemutarnya ada di layar operator (suara keluar dari komputer operator).

use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::Serialize;

use crate::error::{Error, Result};

/// Format yang bisa diputar WebView2 tanpa codec tambahan.
pub const EXTENSIONS: &[&str] = &["mp3", "m4a", "aac", "wav", "ogg", "oga", "opus", "flac"];
const MAX_BYTES: u64 = 1024 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Audio {
    pub id: i64,
    pub name: String,
    pub path: String,
    pub missing: bool,
}

fn row(dir: &Path, r: &Row) -> rusqlite::Result<Audio> {
    let path = dir.join(r.get::<_, String>(2)?);
    Ok(Audio { id: r.get(0)?, name: r.get(1)?, missing: !path.is_file(), path: path.to_string_lossy().into_owned() })
}

pub fn list(conn: &Connection, dir: &Path) -> Result<Vec<Audio>> {
    let mut stmt = conn.prepare_cached("SELECT id, name, file FROM audio WHERE file NOT LIKE 'pending-%' ORDER BY name COLLATE NOCASE, id")?;
    let rows = stmt.query_map([], |r| row(dir, r))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn get(conn: &Connection, dir: &Path, id: i64) -> Result<Option<Audio>> {
    Ok(conn.query_row("SELECT id, name, file FROM audio WHERE id = ?1", params![id], |r| row(dir, r)).optional()?)
}

/// Memeriksa file dan membuat barisnya; penyalinan dilakukan pemanggil di luar
/// kunci database. Mengembalikan id dan nama file tujuan.
pub fn begin_import(conn: &Connection, src: &Path) -> Result<(i64, String)> {
    let ext = src.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).unwrap_or_default();
    if !EXTENSIONS.contains(&ext.as_str()) {
        return Err(Error::Invalid(format!("Format .{ext} tidak didukung. Gunakan MP3, M4A, WAV, OGG, atau FLAC.")));
    }
    if std::fs::metadata(src)?.len() > MAX_BYTES {
        return Err(Error::Invalid("File terlalu besar".into()));
    }
    let name: String = src.file_stem().and_then(|s| s.to_str()).unwrap_or("Audio").trim().chars().take(160).collect();
    let nonce = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or_default();
    conn.execute(
        "INSERT INTO audio (name, file) VALUES (?1, ?2)",
        params![if name.is_empty() { "Audio" } else { &name }, format!("pending-{nonce}")],
    )?;
    let id = conn.last_insert_rowid();
    Ok((id, format!("a{id}.{ext}")))
}

pub fn finish_import(conn: &Connection, id: i64, file: &str) -> Result<()> {
    conn.execute("UPDATE audio SET file = ?1 WHERE id = ?2", params![file, id])?;
    Ok(())
}

pub fn rename(conn: &Connection, id: i64, name: &str) -> Result<()> {
    let name: String = name.trim().chars().take(160).collect();
    if name.is_empty() {
        return Err(Error::Invalid("Nama audio wajib diisi".into()));
    }
    conn.execute("UPDATE audio SET name = ?1 WHERE id = ?2", params![name, id])?;
    Ok(())
}

pub fn delete(conn: &Connection, dir: &Path, id: i64) -> Result<()> {
    let file: Option<String> = conn.query_row("SELECT file FROM audio WHERE id = ?1", params![id], |r| r.get(0)).optional()?;
    conn.execute("DELETE FROM audio WHERE id = ?1", params![id])?;
    if let Some(f) = file {
        let _ = std::fs::remove_file(dir.join(f));
    }
    Ok(())
}

/// Membersihkan impor yang terputus.
pub fn cleanup_pending(conn: &Connection) -> Result<()> {
    conn.execute("DELETE FROM audio WHERE file LIKE 'pending-%'", [])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;

    #[test]
    fn import_rename_delete() {
        let conn = open_in_memory().unwrap();
        let dir = std::env::temp_dir().join(format!("presenter-audio-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let src = dir.join("Musik Latar.MP3");
        std::fs::write(&src, b"x").unwrap();
        let (id, file) = begin_import(&conn, &src).unwrap();
        assert_eq!(file, format!("a{id}.mp3"));
        // Belum selesai disalin: belum tampil.
        assert!(list(&conn, &dir).unwrap().is_empty());
        std::fs::copy(&src, dir.join(&file)).unwrap();
        finish_import(&conn, id, &file).unwrap();
        let a = list(&conn, &dir).unwrap();
        assert_eq!((a[0].name.as_str(), a[0].missing), ("Musik Latar", false));
        rename(&conn, id, " Prelude ").unwrap();
        assert!(rename(&conn, id, " ").is_err());
        assert_eq!(get(&conn, &dir, id).unwrap().unwrap().name, "Prelude");
        delete(&conn, &dir, id).unwrap();
        assert!(list(&conn, &dir).unwrap().is_empty() && !dir.join(&file).exists());
        assert!(begin_import(&conn, &dir.join("film.mp4")).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
