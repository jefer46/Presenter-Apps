//! Pustaka media: foto dan video yang disalin ke folder data aplikasi,
//! dipakai sebagai latar slide, logo, atau ditayangkan langsung.
//!
//! File asli disalin (bukan ditautkan) agar latar tetap ada walau file asli
//! dipindah atau flashdisk dicabut.

use std::path::{Path, PathBuf};

use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};

use crate::error::{Error, Result};

/// Folder media di dalam folder data aplikasi.
pub struct MediaDir(pub PathBuf);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MediaKind {
    Image,
    Video,
}

impl MediaKind {
    fn as_str(self) -> &'static str {
        match self {
            MediaKind::Image => "image",
            MediaKind::Video => "video",
        }
    }

    /// Jenis media dari ekstensi file. Video dibatasi ke format yang pasti
    /// bisa diputar WebView2 (Windows) tanpa codec tambahan.
    pub fn from_extension(ext: &str) -> Option<Self> {
        match ext {
            "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp" => Some(MediaKind::Image),
            "mp4" | "m4v" | "webm" => Some(MediaKind::Video),
            _ => None,
        }
    }

    pub fn max_bytes(self) -> u64 {
        match self {
            MediaKind::Image => 64 * 1024 * 1024,
            MediaKind::Video => 4 * 1024 * 1024 * 1024,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Media {
    pub id: i64,
    pub kind: MediaKind,
    pub name: String,
    /// Path absolut file media (frontend mengubahnya dengan `convertFileSrc`).
    pub path: String,
    pub thumb_path: Option<String>,
    /// Penggelapan latar dalam persen (0–90) agar teks tetap terbaca.
    pub dim: i64,
    /// File hilang dari folder media (mis. setelah memulihkan cadangan).
    pub missing: bool,
}

/// Media yang sedang diimpor: baris sudah dibuat, file belum disalin.
pub struct Pending {
    pub id: i64,
    pub file: String,
}

fn row_to_media(dir: &Path, row: &Row) -> rusqlite::Result<Media> {
    let kind: String = row.get(1)?;
    let file: String = row.get(3)?;
    let thumb: Option<String> = row.get(4)?;
    let path = dir.join(&file);
    Ok(Media {
        id: row.get(0)?,
        kind: if kind == "video" { MediaKind::Video } else { MediaKind::Image },
        name: row.get(2)?,
        missing: !path.is_file(),
        path: path.to_string_lossy().into_owned(),
        thumb_path: thumb.map(|t| dir.join(t).to_string_lossy().into_owned()),
        dim: row.get(5)?,
    })
}

const COLUMNS: &str = "id, kind, name, file, thumb, dim";

pub fn list(conn: &Connection, dir: &Path) -> Result<Vec<Media>> {
    let mut stmt = conn.prepare_cached(&format!(
        "SELECT {COLUMNS} FROM media WHERE file NOT LIKE 'pending-%' ORDER BY created_at DESC, id DESC"
    ))?;
    let rows = stmt.query_map([], |r| row_to_media(dir, r))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn get(conn: &Connection, dir: &Path, id: i64) -> Result<Option<Media>> {
    Ok(conn
        .query_row(&format!("SELECT {COLUMNS} FROM media WHERE id = ?1"), params![id], |r| row_to_media(dir, r))
        .optional()?)
}

/// Memeriksa file sumber dan membuat baris media. File disalin oleh
/// pemanggil di luar kunci database (video bisa berukuran gigabyte).
pub fn begin_import(conn: &Connection, src: &Path) -> Result<(Pending, MediaKind)> {
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();
    let kind = MediaKind::from_extension(&ext).ok_or_else(|| {
        Error::Invalid(format!(
            "Format .{ext} tidak didukung. Gunakan foto JPG/PNG/WEBP atau video MP4 (H.264)/WEBM."
        ))
    })?;
    let size = std::fs::metadata(src)?.len();
    if size > kind.max_bytes() {
        return Err(Error::Invalid("File terlalu besar".into()));
    }
    let name = src.file_stem().and_then(|s| s.to_str()).unwrap_or("Media");
    begin_named(conn, name, kind, &ext)
}

/// Membuat baris media yang filenya akan disalin (mis. dari file ibadah .rwp).
pub fn begin_named(conn: &Connection, name: &str, kind: MediaKind, ext: &str) -> Result<(Pending, MediaKind)> {
    let name = name.trim().chars().take(120).collect::<String>();
    let name = if name.is_empty() { "Media".to_string() } else { name };
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or_default();
    conn.execute(
        "INSERT INTO media (kind, name, file) VALUES (?1, ?2, ?3)",
        params![kind.as_str(), name, format!("pending-{nonce}")],
    )?;
    let id = conn.last_insert_rowid();
    Ok((Pending { id, file: format!("m{id}.{ext}") }, kind))
}

/// Menyimpan gambar dari dalam dokumen (mis. latar slide PowerPoint) ke
/// pustaka media. Mengembalikan id media.
pub fn import_bytes(conn: &Connection, dir: &Path, name: &str, ext: &str, bytes: &[u8]) -> Result<i64> {
    let ext = ext.to_ascii_lowercase();
    let kind = MediaKind::from_extension(&ext)
        .filter(|k| *k == MediaKind::Image)
        .ok_or_else(|| Error::Invalid(format!("Format gambar .{ext} tidak didukung")))?;
    if bytes.len() as u64 > kind.max_bytes() {
        return Err(Error::Invalid("Gambar terlalu besar".into()));
    }
    let name: String = name.trim().chars().take(120).collect();
    conn.execute(
        "INSERT INTO media (kind, name, file) VALUES (?1, ?2, 'pending')",
        params![kind.as_str(), if name.is_empty() { "Gambar" } else { &name }],
    )?;
    let id = conn.last_insert_rowid();
    let pending = Pending { id, file: format!("m{id}.{ext}") };
    if let Err(e) = std::fs::write(dir.join(&pending.file), bytes) {
        abort_import(conn, dir, &pending);
        return Err(e.into());
    }
    finish_import(conn, &pending)?;
    Ok(pending.id)
}

pub fn finish_import(conn: &Connection, pending: &Pending) -> Result<()> {
    conn.execute("UPDATE media SET file = ?1 WHERE id = ?2", params![pending.file, pending.id])?;
    Ok(())
}

pub fn abort_import(conn: &Connection, dir: &Path, pending: &Pending) {
    let _ = conn.execute("DELETE FROM media WHERE id = ?1", params![pending.id]);
    let _ = std::fs::remove_file(dir.join(&pending.file));
}

pub fn update(conn: &Connection, id: i64, name: &str, dim: i64) -> Result<()> {
    let name = name.trim();
    if name.is_empty() {
        return Err(Error::Invalid("Nama media wajib diisi".into()));
    }
    let changed = conn.execute(
        "UPDATE media SET name = ?1, dim = ?2 WHERE id = ?3",
        params![name, dim.clamp(0, 90), id],
    )?;
    if changed == 0 {
        return Err(Error::Invalid(format!("Media #{id} tidak ditemukan")));
    }
    Ok(())
}

/// Menyimpan gambar kecil (JPEG) yang dibuat frontend untuk pratinjau.
pub fn set_thumb(conn: &Connection, dir: &Path, id: i64, jpeg: &[u8]) -> Result<()> {
    if jpeg.len() > 2 * 1024 * 1024 || !jpeg.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Err(Error::Invalid("Gambar kecil tidak valid".into()));
    }
    if get(conn, dir, id)?.is_none() {
        return Err(Error::Invalid(format!("Media #{id} tidak ditemukan")));
    }
    let file = format!("t{id}.jpg");
    std::fs::write(dir.join(&file), jpeg)?;
    conn.execute("UPDATE media SET thumb = ?1 WHERE id = ?2", params![file, id])?;
    Ok(())
}

pub fn delete(conn: &Connection, dir: &Path, id: i64) -> Result<()> {
    let files: Option<(String, Option<String>)> = conn
        .query_row("SELECT file, thumb FROM media WHERE id = ?1", params![id], |r| Ok((r.get(0)?, r.get(1)?)))
        .optional()?;
    conn.execute("DELETE FROM media WHERE id = ?1", params![id])?;
    if let Some((file, thumb)) = files {
        for f in std::iter::once(file).chain(thumb) {
            let _ = std::fs::remove_file(dir.join(f));
        }
    }
    Ok(())
}

/// Membersihkan impor yang terputus (mis. aplikasi ditutup saat menyalin).
pub fn cleanup_pending(conn: &Connection) -> Result<()> {
    conn.execute("DELETE FROM media WHERE file LIKE 'pending-%'", [])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("presenter-media-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn import_list_update_delete() {
        let conn = open_in_memory().unwrap();
        let dir = temp_dir("crud");
        let src = dir.join("Latar Salib.JPG");
        std::fs::write(&src, b"not really a jpeg").unwrap();

        let (pending, kind) = begin_import(&conn, &src).unwrap();
        assert_eq!(kind, MediaKind::Image);
        // Belum selesai disalin: tidak tampil di daftar.
        assert!(list(&conn, &dir).unwrap().is_empty());
        std::fs::copy(&src, dir.join(&pending.file)).unwrap();
        finish_import(&conn, &pending).unwrap();

        let items = list(&conn, &dir).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].name, "Latar Salib");
        assert_eq!(items[0].dim, 40);
        assert!(!items[0].missing);
        assert!(items[0].path.ends_with(&pending.file));

        update(&conn, pending.id, "Salib", 120).unwrap();
        assert_eq!(get(&conn, &dir, pending.id).unwrap().unwrap().dim, 90);

        set_thumb(&conn, &dir, pending.id, &[0xFF, 0xD8, 0xFF, 0xE0, 1, 2]).unwrap();
        assert!(set_thumb(&conn, &dir, pending.id, b"PNG").is_err());
        let thumb = get(&conn, &dir, pending.id).unwrap().unwrap().thumb_path.unwrap();
        assert!(Path::new(&thumb).is_file());

        delete(&conn, &dir, pending.id).unwrap();
        assert!(list(&conn, &dir).unwrap().is_empty());
        assert!(!dir.join(&pending.file).exists());
        assert!(!Path::new(&thumb).exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_unsupported_and_cleans_pending() {
        let conn = open_in_memory().unwrap();
        let dir = temp_dir("reject");
        let src = dir.join("film.avi");
        std::fs::write(&src, b"x").unwrap();
        assert!(begin_import(&conn, &src).is_err());

        let video = dir.join("intro.mp4");
        std::fs::write(&video, b"x").unwrap();
        let (_pending, kind) = begin_import(&conn, &video).unwrap();
        assert_eq!(kind, MediaKind::Video);
        cleanup_pending(&conn).unwrap();
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM media", [], |r| r.get(0)).unwrap();
        assert_eq!(count, 0);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn deleting_media_clears_backgrounds() {
        let conn = open_in_memory().unwrap();
        let dir = temp_dir("fk");
        let src = dir.join("a.png");
        std::fs::write(&src, b"x").unwrap();
        let (pending, _) = begin_import(&conn, &src).unwrap();
        finish_import(&conn, &pending).unwrap();
        conn.execute("INSERT INTO services (title, background_id) VALUES ('x', ?1)", params![pending.id]).unwrap();
        delete(&conn, &dir, pending.id).unwrap();
        let bg: Option<i64> = conn.query_row("SELECT background_id FROM services", [], |r| r.get(0)).unwrap();
        assert_eq!(bg, None);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
