//! Pembaca file Alkitab EasyWorship (`.ewb`, format "EasyWorship Bible Text" versi 2).
//!
//! Tata letak (little-endian):
//! - 0..22    : magic "EasyWorship Bible Text", lalu 0x1A dan nomor versi (2)
//! - 28..32   : u32 ukuran satu record kitab (224)
//! - 32..88   : nama bahasa, diakhiri NUL (mis. "indonesian")
//! - 88..     : record kitab berurutan sesuai kanon (Kejadian = 1):
//!   - +0   nama/singkatan (51 byte, diakhiri NUL)
//!   - +51  jumlah pasal (u8), +52 jumlah ayat per pasal (u8 per pasal);
//!     tabel ini bisa tidak cocok dengan teks, jadi tidak dipakai
//!   - +208 offset blok teks (u64), +216 ukuran blok (u64)
//! - blok kecil berisi metadata dan penutup "ezwBible" di akhir file (diabaikan)
//! - blok teks: zlib, isi UTF-8 berupa baris `pasal:ayat teks`
//!
//! File berasal dari luar aplikasi, jadi semua offset diperiksa batasnya dan
//! hasil dekompresi dibatasi ukurannya.

use std::io::Read;

use flate2::read::ZlibDecoder;

use crate::error::{Error, Result};

const MAGIC: &[u8] = b"EasyWorship Bible Text";
const BOOKS_START: usize = 88;
const MAX_BOOKS: usize = 100;
/// Satu kitab terbesar (Mazmur TB) sekitar 400 KB setelah dekompresi.
const MAX_BOOK_TEXT: u64 = 16 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq)]
pub struct Verse {
    pub chapter: u32,
    pub verse: u32,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Book {
    /// Urutan kanon, mulai 1.
    pub number: u32,
    /// Nama atau singkatan seperti tertulis di file, mis. "Kej.".
    pub name: String,
    pub verses: Vec<Verse>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Bible {
    pub language: String,
    pub books: Vec<Book>,
}

fn invalid(msg: impl Into<String>) -> Error {
    Error::Invalid(format!("File .ewb tidak valid: {}", msg.into()))
}

fn read_u32(data: &[u8], at: usize) -> Result<u32> {
    data.get(at..at + 4)
        .map(|b| u32::from_le_bytes(b.try_into().unwrap()))
        .ok_or_else(|| invalid("header terpotong"))
}

fn read_u64(data: &[u8], at: usize) -> Result<u64> {
    data.get(at..at + 8)
        .map(|b| u64::from_le_bytes(b.try_into().unwrap()))
        .ok_or_else(|| invalid("record kitab terpotong"))
}

fn c_string(bytes: &[u8]) -> String {
    let end = bytes.iter().position(|&b| b == 0).unwrap_or(bytes.len());
    String::from_utf8_lossy(&bytes[..end]).trim().to_string()
}

pub fn parse(data: &[u8]) -> Result<Bible> {
    if !data.starts_with(MAGIC) {
        return Err(invalid("bukan file Alkitab EasyWorship"));
    }
    let version = *data.get(MAGIC.len() + 1).ok_or_else(|| invalid("header terpotong"))?;
    if version != 2 {
        return Err(invalid(format!("versi format {version} belum didukung (hanya versi 2)")));
    }
    let record_size = read_u32(data, 28)? as usize;
    if !(220..=4096).contains(&record_size) {
        return Err(invalid(format!("ukuran record {record_size} tidak dikenal")));
    }
    let language = c_string(data.get(32..BOOKS_START).ok_or_else(|| invalid("header terpotong"))?);

    let mut books = Vec::new();
    // Tabel kitab berakhir di awal blok teks pertama.
    let mut table_end = data.len();
    let mut at = BOOKS_START;
    while books.len() < MAX_BOOKS && at + record_size <= table_end {
        let record = &data[at..at + record_size];
        let name = c_string(&record[..51]);
        if name.is_empty() {
            break;
        }
        let offset = read_u64(record, 208)?;
        let size = read_u64(record, 216)?;
        let start = usize::try_from(offset).map_err(|_| invalid("offset terlalu besar"))?;
        let end = usize::try_from(offset.saturating_add(size)).map_err(|_| invalid("ukuran terlalu besar"))?;
        if start < at + record_size || end > data.len() || start >= end {
            return Err(invalid(format!("blok teks kitab {name} di luar file")));
        }
        table_end = table_end.min(start);

        let number = books.len() as u32 + 1;
        let text = inflate(&data[start..end]).map_err(|e| invalid(format!("kitab {name}: {e}")))?;
        books.push(Book { number, name, verses: parse_text(&text) });
        at += record_size;
    }

    if books.is_empty() {
        return Err(invalid("tidak ada kitab"));
    }
    Ok(Bible { language, books })
}

fn inflate(block: &[u8]) -> std::io::Result<String> {
    let mut out = Vec::new();
    ZlibDecoder::new(block).take(MAX_BOOK_TEXT + 1).read_to_end(&mut out)?;
    if out.len() as u64 > MAX_BOOK_TEXT {
        return Err(std::io::Error::other("teks terlalu besar"));
    }
    Ok(String::from_utf8_lossy(&out).into_owned())
}

/// Mengurai baris `pasal:ayat teks`. Baris tanpa nomor dianggap lanjutan ayat sebelumnya.
fn parse_text(text: &str) -> Vec<Verse> {
    let mut verses: Vec<Verse> = Vec::new();
    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        match split_reference(line) {
            Some((chapter, verse, rest)) => verses.push(Verse { chapter, verse, text: rest.to_string() }),
            None => {
                if let Some(last) = verses.last_mut() {
                    last.text.push(' ');
                    last.text.push_str(line);
                }
            }
        }
    }
    verses
}

fn split_reference(line: &str) -> Option<(u32, u32, &str)> {
    let (head, rest) = line.split_once(char::is_whitespace)?;
    let (c, v) = head.split_once(':')?;
    Some((c.parse().ok()?, v.parse().ok()?, rest.trim()))
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use flate2::{write::ZlibEncoder, Compression};
    use std::io::Write;

    /// Membuat file .ewb kecil untuk pengujian (tidak memakai teks berhak cipta).
    pub fn build_ewb(language: &str, books: &[(&str, &str)]) -> Vec<u8> {
        const RECORD: usize = 224;
        let mut out = Vec::new();
        out.extend_from_slice(MAGIC);
        out.extend_from_slice(&[0x1a, 2, 0, 0, 0, 0]);
        out.extend_from_slice(&(RECORD as u32).to_le_bytes());
        let mut lang = language.as_bytes().to_vec();
        lang.resize(BOOKS_START - 32, 0);
        out.extend_from_slice(&lang);

        let blocks: Vec<Vec<u8>> = books
            .iter()
            .map(|(_, text)| {
                let mut enc = ZlibEncoder::new(Vec::new(), Compression::default());
                enc.write_all(text.as_bytes()).unwrap();
                enc.finish().unwrap()
            })
            .collect();
        let mut offset = (BOOKS_START + RECORD * books.len()) as u64;
        for ((name, _), block) in books.iter().zip(&blocks) {
            let mut record = vec![0u8; RECORD];
            record[..name.len()].copy_from_slice(name.as_bytes());
            record[208..216].copy_from_slice(&offset.to_le_bytes());
            record[216..224].copy_from_slice(&(block.len() as u64).to_le_bytes());
            out.extend_from_slice(&record);
            offset += block.len() as u64;
        }
        for block in blocks {
            out.extend_from_slice(&block);
        }
        out
    }

    #[test]
    fn parses_books_and_verses() {
        let file = build_ewb(
            "indonesian",
            &[
                ("Kej.", "1:1 Ayat satu.\r\n\r\n1:2 Ayat dua\r\nlanjutan.\r\n\r\n2:1 Pasal dua."),
                ("Kel.", "1:1 Kitab kedua."),
            ],
        );
        let bible = parse(&file).unwrap();
        assert_eq!(bible.language, "indonesian");
        assert_eq!(bible.books.len(), 2);
        assert_eq!(bible.books[1].number, 2);
        assert_eq!(bible.books[1].name, "Kel.");
        assert_eq!(
            bible.books[0].verses,
            vec![
                Verse { chapter: 1, verse: 1, text: "Ayat satu.".into() },
                Verse { chapter: 1, verse: 2, text: "Ayat dua lanjutan.".into() },
                Verse { chapter: 2, verse: 1, text: "Pasal dua.".into() },
            ]
        );
    }

    #[test]
    fn rejects_bad_files() {
        assert!(parse(b"bukan alkitab").is_err());
        let mut file = build_ewb("x", &[("Kej.", "1:1 a")]);
        file.truncate(file.len() - 3); // blok teks terpotong
        assert!(parse(&file).is_err());
        let mut file = build_ewb("x", &[("Kej.", "1:1 a")]);
        file[23] = 9; // versi tidak dikenal
        assert!(parse(&file).is_err());
    }

    /// Uji dengan file asli bila tersedia: `EWB_FILE=/path/TB.ewb cargo test -- --ignored`
    #[test]
    #[ignore]
    fn parses_real_file() {
        let path = std::env::var("EWB_FILE").expect("set EWB_FILE");
        let bible = parse(&std::fs::read(path).unwrap()).unwrap();
        let total: usize = bible.books.iter().map(|b| b.verses.len()).sum();
        println!("{} kitab, {} ayat, bahasa {}", bible.books.len(), total, bible.language);
        assert_eq!(bible.books.len(), 66);
        assert!(total > 30_000);
    }
}
