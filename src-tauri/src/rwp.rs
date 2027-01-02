//! File ibadah `.rwp` (RISEN Worship Presenter) untuk membuka tata ibadah di
//! komputer lain.
//!
//! Isinya arsip zip:
//! - `risen-service.json`: ibadah, lirik lagu, nama/pengaturan tema, dan
//!   daftar media (dibuat frontend, lihat `src/lib/rwp.ts`);
//! - `media/<id>.<ext>`: foto/video unggahan yang dipakai ibadah.
//!
//! File dari orang lain tidak dipercaya: hanya entri yang disebut di dokumen
//! yang dibaca (tidak ada ekstrak ke path dari arsip), ekstensi dan ukuran
//! diperiksa, dan dokumen dibatasi ukurannya.

use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::{Path, PathBuf};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::{Error, Result};
use crate::media::MediaKind;

pub const DOC_NAME: &str = "risen-service.json";
pub const FORMAT: &str = "risen-worship-presenter";
/// Versi format tertinggi yang bisa dibaca.
/// 2 = ada butir foto/video (versi aplikasi lama tidak mengenalnya).
pub const VERSION: u64 = 2;
const MAX_DOC_BYTES: u64 = 32 * 1024 * 1024;

/// Satu media di dalam file .rwp.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DocMedia {
    /// Id media di komputer asal (dipakai dokumen untuk menunjuk media ini).
    pub id: i64,
    pub name: String,
    /// Nama entri di arsip, mis. `media/12.jpg`.
    pub file: String,
    #[serde(default)]
    pub dim: i64,
}

/// File media yang akan dimasukkan ke arsip.
pub struct MediaFile {
    pub entry: DocMedia,
    pub path: PathBuf,
}

fn invalid(msg: &str) -> Error {
    Error::Invalid(msg.into())
}

fn extension(file: &str) -> Option<String> {
    let ext = file.rsplit_once('.')?.1.to_ascii_lowercase();
    (!ext.is_empty() && ext.len() <= 5 && ext.chars().all(|c| c.is_ascii_alphanumeric())).then_some(ext)
}

/// File media (yang masih ada di disk) untuk id yang dipakai ibadah.
pub fn media_files(conn: &Connection, dir: &Path, ids: &[i64]) -> Result<Vec<MediaFile>> {
    let mut out = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for &id in ids {
        if !seen.insert(id) {
            continue;
        }
        let row: Option<(String, String, i64)> = conn
            .query_row("SELECT name, file, dim FROM media WHERE id = ?1", params![id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })
            .optional()?;
        let Some((name, file, dim)) = row else { continue };
        let path = dir.join(&file);
        let Some(ext) = extension(&file) else { continue };
        if !path.is_file() {
            continue;
        }
        out.push(MediaFile { entry: DocMedia { id, name, file: format!("media/{id}.{ext}"), dim }, path });
    }
    Ok(out)
}

/// Menulis file .rwp. `document` adalah JSON dari frontend; daftar media diisi di sini.
pub fn write(path: &Path, document: &str, media: &[MediaFile]) -> Result<()> {
    let mut doc: Value = serde_json::from_str(document).map_err(|_| invalid("Dokumen ibadah tidak valid"))?;
    let obj = doc.as_object_mut().ok_or_else(|| invalid("Dokumen ibadah tidak valid"))?;
    obj.insert("format".into(), Value::from(FORMAT));
    let items = obj.get("service").and_then(|s| s.get("items")).and_then(Value::as_array);
    let has_media_item = items.is_some_and(|l| l.iter().any(|i| i.get("kind").and_then(Value::as_str) == Some("media")));
    // File tanpa butir foto/video tetap bisa dibuka versi lama.
    obj.insert("version".into(), Value::from(if has_media_item { VERSION } else { 1 }));
    obj.insert(
        "media".into(),
        serde_json::to_value(media.iter().map(|m| &m.entry).collect::<Vec<_>>()).map_err(|e| Error::Invalid(e.to_string()))?,
    );
    let json = serde_json::to_vec_pretty(&doc).map_err(|e| Error::Invalid(e.to_string()))?;

    // Ditulis ke file sementara dulu: file lama tidak rusak bila gagal di tengah.
    let tmp = path.with_extension("rwp-tmp");
    let result = (|| -> Result<()> {
        let mut zip = zip::ZipWriter::new(BufWriter::new(File::create(&tmp)?));
        let deflate = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        zip.start_file(DOC_NAME, deflate).map_err(zip_error)?;
        zip.write_all(&json)?;
        for m in media {
            let size = std::fs::metadata(&m.path)?.len();
            // Foto/video sudah terkompresi: disimpan apa adanya (lebih cepat).
            let stored = zip::write::SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Stored)
                .large_file(size >= u32::MAX as u64);
            zip.start_file(&m.entry.file, stored).map_err(zip_error)?;
            std::io::copy(&mut BufReader::new(File::open(&m.path)?), &mut zip)?;
        }
        zip.finish().map_err(zip_error)?.flush()?;
        Ok(())
    })();
    match result {
        Ok(()) => {
            std::fs::rename(&tmp, path)?;
            Ok(())
        }
        Err(e) => {
            let _ = std::fs::remove_file(&tmp);
            Err(e)
        }
    }
}

fn zip_error(e: zip::result::ZipError) -> Error {
    Error::Invalid(format!("arsip: {e}"))
}

#[derive(Deserialize)]
struct Head {
    format: Option<String>,
    version: Option<u64>,
    #[serde(default)]
    media: Vec<DocMedia>,
}

/// Isi file .rwp: dokumen JSON (utuh, untuk frontend) dan daftar media di dalamnya.
pub struct Opened {
    pub document: String,
    pub media: Vec<DocMedia>,
}

fn open_archive(path: &Path) -> Result<zip::ZipArchive<BufReader<File>>> {
    zip::ZipArchive::new(BufReader::new(File::open(path)?)).map_err(|_| invalid("Bukan file ibadah RISEN (.rwp)"))
}

pub fn read(path: &Path) -> Result<Opened> {
    let mut archive = open_archive(path)?;
    let mut entry = archive.by_name(DOC_NAME).map_err(|_| invalid("Bukan file ibadah RISEN (.rwp)"))?;
    if entry.size() > MAX_DOC_BYTES {
        return Err(invalid("Isi file ibadah terlalu besar"));
    }
    let mut document = String::new();
    entry
        .by_ref()
        .take(MAX_DOC_BYTES + 1)
        .read_to_string(&mut document)
        .map_err(|_| invalid("Isi file ibadah rusak"))?;
    let head: Head = serde_json::from_str(&document).map_err(|_| invalid("Isi file ibadah rusak"))?;
    if head.format.as_deref() != Some(FORMAT) {
        return Err(invalid("Bukan file ibadah RISEN (.rwp)"));
    }
    if head.version.unwrap_or(0) > VERSION {
        return Err(invalid("File ini dibuat oleh versi RISEN yang lebih baru. Perbarui aplikasi untuk membukanya."));
    }
    Ok(Opened { document, media: head.media })
}

/// Jenis dan ekstensi media di arsip (diperiksa sebelum disalin).
pub fn media_kind(file: &str) -> Option<(MediaKind, String)> {
    let ext = extension(file)?;
    MediaKind::from_extension(&ext).map(|k| (k, ext))
}

/// Menyalin satu media dari arsip ke `dest`. Ukuran dibatasi sesuai jenisnya.
pub fn extract(path: &Path, file: &str, max_bytes: u64, dest: &Path) -> Result<()> {
    let mut archive = open_archive(path)?;
    let mut entry = archive.by_name(file).map_err(|_| invalid("Media tidak ada di file"))?;
    if entry.size() > max_bytes {
        return Err(invalid("File media terlalu besar"));
    }
    let mut out = BufWriter::new(File::create(dest)?);
    let copied = std::io::copy(&mut entry.by_ref().take(max_bytes + 1), &mut out)?;
    out.flush()?;
    if copied > max_bytes {
        drop(out);
        let _ = std::fs::remove_file(dest);
        return Err(invalid("File media terlalu besar"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("presenter-rwp-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn writes_and_reads_document_with_media() {
        let dir = temp_dir("roundtrip");
        let img = dir.join("m7.png");
        std::fs::write(&img, b"not really a png").unwrap();
        let media = vec![MediaFile {
            entry: DocMedia { id: 7, name: "Latar".into(), file: "media/7.png".into(), dim: 20 },
            path: img,
        }];
        let file = dir.join("ibadah.rwp");
        write(&file, r#"{"service":{"title":"Uji"}}"#, &media).unwrap();

        let opened = read(&file).unwrap();
        assert_eq!(opened.media, vec![media[0].entry.clone()]);
        let doc: Value = serde_json::from_str(&opened.document).unwrap();
        assert_eq!(doc["service"]["title"], "Uji");
        assert_eq!(doc["format"], FORMAT);

        let out = dir.join("copy.png");
        extract(&file, "media/7.png", 1024, &out).unwrap();
        assert_eq!(std::fs::read(&out).unwrap(), b"not really a png");
        // Batas ukuran dipatuhi.
        assert!(extract(&file, "media/7.png", 4, &dir.join("small.png")).is_err());
        assert!(!dir.join("small.png").exists());
        // Entri yang tidak ada ditolak.
        assert!(extract(&file, "../evil.png", 1024, &dir.join("evil.png")).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_other_files() {
        let dir = temp_dir("reject");
        let plain = dir.join("bukan.rwp");
        std::fs::write(&plain, b"hello").unwrap();
        assert!(read(&plain).is_err());

        // Zip tanpa penanda format.
        let other = dir.join("lain.rwp");
        let mut zip = zip::ZipWriter::new(File::create(&other).unwrap());
        zip.start_file(DOC_NAME, zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(br#"{"service":{}}"#).unwrap();
        zip.finish().unwrap();
        assert!(read(&other).is_err());

        // Versi lebih baru.
        let newer = dir.join("baru.rwp");
        let mut zip = zip::ZipWriter::new(File::create(&newer).unwrap());
        zip.start_file(DOC_NAME, zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(format!(r#"{{"format":"{FORMAT}","version":99}}"#).as_bytes()).unwrap();
        zip.finish().unwrap();
        assert!(read(&newer).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn media_kind_checks_extension() {
        assert_eq!(media_kind("media/1.JPG").map(|k| k.1), Some("jpg".into()));
        assert!(media_kind("media/1.exe").is_none());
        assert!(media_kind("media/noext").is_none());
    }
}
