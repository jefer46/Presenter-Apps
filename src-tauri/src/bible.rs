//! Alkitab di database lokal: impor, daftar kitab, ambil perikop, dan cari kata.

use rusqlite::{params, params_from_iter, Connection, Row};
use serde::{Deserialize, Serialize};

use crate::error::{Error, Result};
use crate::ewb;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BibleInfo {
    pub id: i64,
    pub name: String,
    pub language: Option<String>,
    pub source: Option<String>,
    pub verse_count: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BookInfo {
    pub book: i64,
    pub name: String,
    pub chapters: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VerseRow {
    pub book: i64,
    pub chapter: i64,
    pub verse: i64,
    pub text: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PassageQuery {
    pub bible_id: i64,
    pub book: i64,
    pub start_chapter: i64,
    pub start_verse: i64,
    pub end_chapter: i64,
    pub end_verse: i64,
}

/// Batas ayat per permintaan, agar satu perikop tidak membebani layar operator.
const MAX_PASSAGE: i64 = 500;

pub fn import(conn: &mut Connection, name: &str, source: Option<&str>, bible: &ewb::Bible) -> Result<BibleInfo> {
    let name = name.trim();
    if name.is_empty() {
        return Err(Error::Invalid("Nama versi Alkitab wajib diisi".into()));
    }
    let exists: bool = conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM bibles WHERE name = ?1 COLLATE NOCASE)",
        params![name],
        |r| r.get(0),
    )?;
    if exists {
        return Err(Error::Invalid(format!(
            "Alkitab \"{name}\" sudah ada. Hapus dulu atau pakai nama lain."
        )));
    }

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO bibles (name, language, source) VALUES (?1, ?2, ?3)",
        params![name, bible.language, source],
    )?;
    let id = tx.last_insert_rowid();
    {
        let mut book_stmt =
            tx.prepare("INSERT INTO bible_books (bible_id, book, name, chapters) VALUES (?1, ?2, ?3, ?4)")?;
        let mut verse_stmt = tx.prepare(
            "INSERT INTO bible_verses (bible_id, book, chapter, verse, text) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT DO NOTHING",
        )?;
        for book in &bible.books {
            // Jumlah pasal dihitung dari teks, bukan dari tabel di header:
            // keduanya bisa berbeda (mis. versifikasi Yoel dan Maleakhi di TB).
            let chapters = book.verses.iter().map(|v| v.chapter).max().unwrap_or(0);
            book_stmt.execute(params![id, book.number, book.name, chapters])?;
            for v in &book.verses {
                verse_stmt.execute(params![id, book.number, v.chapter, v.verse, v.text])?;
            }
        }
    }
    tx.commit()?;

    list(conn)?
        .into_iter()
        .find(|b| b.id == id)
        .ok_or_else(|| Error::Invalid("Gagal membaca Alkitab yang baru diimpor".into()))
}

pub fn list(conn: &Connection) -> Result<Vec<BibleInfo>> {
    let mut stmt = conn.prepare_cached(
        "SELECT b.id, b.name, b.language, b.source,
                (SELECT COUNT(*) FROM bible_verses v WHERE v.bible_id = b.id)
         FROM bibles b ORDER BY b.name COLLATE NOCASE",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(BibleInfo {
            id: r.get(0)?,
            name: r.get(1)?,
            language: r.get(2)?,
            source: r.get(3)?,
            verse_count: r.get(4)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    conn.execute("DELETE FROM bibles WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn books(conn: &Connection, bible_id: i64) -> Result<Vec<BookInfo>> {
    let mut stmt = conn.prepare_cached(
        "SELECT book, name, chapters FROM bible_books WHERE bible_id = ?1 ORDER BY book",
    )?;
    let rows = stmt.query_map(params![bible_id], |r| {
        Ok(BookInfo { book: r.get(0)?, name: r.get(1)?, chapters: r.get(2)? })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

fn row_to_verse(r: &Row) -> rusqlite::Result<VerseRow> {
    Ok(VerseRow { book: r.get(0)?, chapter: r.get(1)?, verse: r.get(2)?, text: r.get(3)? })
}

/// Ayat dari (pasal, ayat) awal sampai (pasal, ayat) akhir, inklusif.
pub fn passage(conn: &Connection, q: &PassageQuery) -> Result<Vec<VerseRow>> {
    let mut stmt = conn.prepare_cached(
        "SELECT book, chapter, verse, text FROM bible_verses
         WHERE bible_id = ?1 AND book = ?2
           AND (chapter, verse) >= (?3, ?4) AND (chapter, verse) <= (?5, ?6)
         ORDER BY chapter, verse LIMIT ?7",
    )?;
    let rows = stmt.query_map(
        params![q.bible_id, q.book, q.start_chapter, q.start_verse, q.end_chapter, q.end_verse, MAX_PASSAGE],
        row_to_verse,
    )?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

/// Mencari ayat yang mengandung semua kata (tidak peka huruf besar/kecil).
pub fn search(conn: &Connection, bible_id: i64, query: &str, limit: u32) -> Result<Vec<VerseRow>> {
    let words: Vec<String> = query
        .split_whitespace()
        .take(6)
        .map(|w| format!("%{}%", w.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_")))
        .collect();
    if words.is_empty() {
        return Ok(Vec::new());
    }
    let filter = (0..words.len())
        .map(|i| format!("text LIKE ?{} ESCAPE '\\'", i + 3))
        .collect::<Vec<_>>()
        .join(" AND ");
    let sql = format!(
        "SELECT book, chapter, verse, text FROM bible_verses
         WHERE bible_id = ?1 AND {filter} ORDER BY book, chapter, verse LIMIT ?2"
    );
    let mut values: Vec<rusqlite::types::Value> = vec![bible_id.into(), i64::from(limit).into()];
    values.extend(words.into_iter().map(Into::into));
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(values), row_to_verse)?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::ewb::tests::build_ewb;

    fn sample() -> ewb::Bible {
        let file = build_ewb(
            "indonesian",
            &[
                ("Kej.", "1:1 Pada awal ada terang.\n1:2 Air dan darat.\n2:1 Pasal dua ayat satu.\n2:2 Terang lagi 100%."),
                ("Kel.", "1:1 Kitab kedua."),
            ],
        );
        ewb::parse(&file).unwrap()
    }

    #[test]
    fn import_list_and_books() {
        let mut conn = db::open_in_memory().unwrap();
        let info = import(&mut conn, " TB ", Some("TB.ewb"), &sample()).unwrap();
        assert_eq!(info.name, "TB");
        assert_eq!(info.verse_count, 5);
        assert_eq!(info.source.as_deref(), Some("TB.ewb"));
        assert_eq!(
            books(&conn, info.id).unwrap(),
            vec![
                BookInfo { book: 1, name: "Kej.".into(), chapters: 2 },
                BookInfo { book: 2, name: "Kel.".into(), chapters: 1 },
            ]
        );
        // Nama sama (beda huruf besar/kecil) ditolak.
        assert!(import(&mut conn, "tb", None, &sample()).is_err());
    }

    #[test]
    fn passage_ranges() {
        let mut conn = db::open_in_memory().unwrap();
        let id = import(&mut conn, "TB", None, &sample()).unwrap().id;
        let refs = |sc, sv, ec, ev| -> Vec<(i64, i64)> {
            let q = PassageQuery { bible_id: id, book: 1, start_chapter: sc, start_verse: sv, end_chapter: ec, end_verse: ev };
            passage(&conn, &q).unwrap().into_iter().map(|v| (v.chapter, v.verse)).collect()
        };
        assert_eq!(refs(1, 2, 1, 2), vec![(1, 2)]);
        assert_eq!(refs(2, 1, 2, 999), vec![(2, 1), (2, 2)]); // satu pasal penuh
        assert_eq!(refs(1, 2, 2, 1), vec![(1, 2), (2, 1)]); // lintas pasal
    }

    #[test]
    fn search_all_words() {
        let mut conn = db::open_in_memory().unwrap();
        let id = import(&mut conn, "TB", None, &sample()).unwrap().id;
        let found = |q: &str| -> Vec<(i64, i64)> {
            search(&conn, id, q, 50).unwrap().into_iter().map(|v| (v.chapter, v.verse)).collect()
        };
        assert_eq!(found("terang"), vec![(1, 1), (2, 2)]);
        assert_eq!(found("TERANG lagi"), vec![(2, 2)]);
        assert_eq!(found("100%"), vec![(2, 2)]);
        assert!(found("   ").is_empty());
    }

    #[test]
    fn delete_cascades() {
        let mut conn = db::open_in_memory().unwrap();
        let id = import(&mut conn, "TB", None, &sample()).unwrap().id;
        delete(&conn, id).unwrap();
        assert!(list(&conn).unwrap().is_empty());
        let left: i64 = conn.query_row("SELECT COUNT(*) FROM bible_verses", [], |r| r.get(0)).unwrap();
        assert_eq!(left, 0);
    }
}
