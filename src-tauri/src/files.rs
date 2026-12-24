//! File dari pemilih file Android (`content://…`).
//!
//! Di tablet, dialog buka/simpan memberi alamat `content://`, bukan jalur file.
//! File yang dibuka disalin dulu ke cache aplikasi agar semua impor (Word,
//! PowerPoint, PDF, .rwp, Alkitab, foto/video) tetap memakai jalur biasa; file
//! yang disimpan ditulis ke jalur sementara lalu disalin ke alamat tujuan.
//! Di desktop kedua perintah tidak mengubah apa pun.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::str::FromStr;

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};

use crate::error::{Error, Result};

fn is_uri(path: &str) -> bool {
    path.starts_with("content://") || path.starts_with("file://")
}

/// Jenis file dari isi awalnya, untuk alamat tanpa nama/ekstensi.
pub fn sniff_extension(head: &[u8], zip_names: &[String]) -> Option<&'static str> {
    if head.starts_with(b"%PDF") {
        return Some("pdf");
    }
    if head.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("jpg");
    }
    if head.starts_with(b"\x89PNG") {
        return Some("png");
    }
    if head.starts_with(b"GIF8") {
        return Some("gif");
    }
    if head.len() >= 12 && &head[..4] == b"RIFF" && &head[8..12] == b"WEBP" {
        return Some("webp");
    }
    if head.starts_with(b"BM") {
        return Some("bmp");
    }
    if head.len() >= 12 && &head[4..8] == b"ftyp" {
        return Some("mp4");
    }
    if head.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
        return Some("webm");
    }
    if head.starts_with(b"PK") {
        let has = |p: &str| zip_names.iter().any(|n| n.starts_with(p));
        return Some(if has("word/") {
            "docx"
        } else if has("ppt/") {
            "pptx"
        } else if has("service.json") || has("risen") {
            "rwp"
        } else {
            "zip"
        });
    }
    None
}

/// Nama file dari ujung alamat (mis. ".../document/primary%3ADownload%2FTata.docx").
fn name_of(uri: &str) -> String {
    let last = uri.rsplit('/').next().unwrap_or_default();
    let decoded = crate::bridge::percent_decode(last);
    let base = decoded.rsplit(['/', ':']).next().unwrap_or_default();
    let clean: String = base
        .chars()
        .map(|c| if c.is_alphanumeric() || matches!(c, '.' | '-' | '_' | ' ') { c } else { '_' })
        .collect();
    let clean = clean.trim().trim_matches('.').to_string();
    if clean.is_empty() { "file".into() } else { clean }
}

fn zip_entry_names(path: &Path) -> Vec<String> {
    std::fs::File::open(path)
        .ok()
        .and_then(|f| zip::ZipArchive::new(f).ok())
        .map(|z| z.file_names().map(str::to_string).collect())
        .unwrap_or_default()
}

/// Menyalin file `content://` ke cache aplikasi; jalur biasa dikembalikan apa adanya.
#[tauri::command]
pub fn file_localize<R: Runtime>(app: AppHandle<R>, path: String) -> Result<String> {
    if !is_uri(&path) {
        return Ok(path);
    }
    let dir = app.path().app_cache_dir()?.join("import");
    std::fs::create_dir_all(&dir)?;
    let mut opts = OpenOptions::new();
    opts.read(true);
    let file_path = FilePath::from_str(&path).map_err(|_| Error::Invalid("alamat file tidak sah".into()))?;
    let mut src = app.fs().open(file_path, opts)?;
    let name = name_of(&path);
    let tmp = dir.join(format!(".{}.part", std::process::id()));
    let mut head = Vec::new();
    {
        let mut out = std::fs::File::create(&tmp)?;
        let mut buf = vec![0u8; 1 << 20];
        loop {
            let n = src.read(&mut buf)?;
            if n == 0 {
                break;
            }
            if head.len() < 64 {
                head.extend_from_slice(&buf[..n.min(64 - head.len())]);
            }
            out.write_all(&buf[..n])?;
        }
        out.flush()?;
    }
    let has_ext = Path::new(&name).extension().is_some_and(|e| e.len() <= 5);
    let name = if has_ext {
        name
    } else {
        match sniff_extension(&head, &zip_entry_names(&tmp)) {
            Some(ext) => format!("{name}.{ext}"),
            None => name,
        }
    };
    let dest: PathBuf = dir.join(&name);
    std::fs::rename(&tmp, &dest)?;
    Ok(dest.to_string_lossy().into_owned())
}

/// Jalur sementara untuk menulis file yang akan disimpan ke alamat `content://`.
#[tauri::command]
pub fn file_temp_path<R: Runtime>(app: AppHandle<R>, name: String) -> Result<String> {
    let dir = app.path().app_cache_dir()?.join("export");
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join(name_of(&name)).to_string_lossy().into_owned())
}

/// Menyalin file lokal `src` ke tujuan (alamat `content://` dari dialog simpan).
#[tauri::command]
pub fn file_export<R: Runtime>(app: AppHandle<R>, src: String, dest: String) -> Result<()> {
    if !is_uri(&dest) {
        if src != dest {
            std::fs::copy(&src, &dest)?;
        }
        return Ok(());
    }
    let mut opts = OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    let file_path = FilePath::from_str(&dest).map_err(|_| Error::Invalid("alamat file tidak sah".into()))?;
    let mut out = app.fs().open(file_path, opts)?;
    std::io::copy(&mut std::fs::File::open(&src)?, &mut out)?;
    out.flush()?;
    let _ = std::fs::remove_file(&src);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_from_content_uris() {
        assert_eq!(name_of("content://com.android.externalstorage.documents/document/primary%3ADownload%2FTata%20Ibadah.docx"), "Tata Ibadah.docx");
        assert_eq!(name_of("content://media/external/file/1234"), "1234");
        assert_eq!(name_of("content://x/document/msf%3A55"), "55");
    }

    #[test]
    fn sniffs_types() {
        assert_eq!(sniff_extension(b"%PDF-1.7", &[]), Some("pdf"));
        assert_eq!(sniff_extension(&[0xFF, 0xD8, 0xFF, 0xE0], &[]), Some("jpg"));
        assert_eq!(sniff_extension(b"\0\0\0\x18ftypmp42", &[]), Some("mp4"));
        assert_eq!(sniff_extension(b"PK\x03\x04", &["word/document.xml".into()]), Some("docx"));
        assert_eq!(sniff_extension(b"PK\x03\x04", &["ppt/slides/slide1.xml".into()]), Some("pptx"));
        assert_eq!(sniff_extension(b"hello", &[]), None);
    }
}
