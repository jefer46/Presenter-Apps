//! Penyimpanan lokal (SQLite). Semua data ada di komputer gereja,
//! sehingga aplikasi tetap jalan tanpa internet.

use std::path::Path;
use std::sync::Mutex;

use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};

use crate::error::{Error, Result};

pub struct Db(pub Mutex<Connection>);

impl Db {
    /// Kunci koneksi; tetap dipakai walau thread lain pernah panic.
    pub fn lock(&self) -> std::sync::MutexGuard<'_, Connection> {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// Migrasi berurutan. Jangan ubah entri lama; tambahkan entri baru di akhir.
/// Versi skema disimpan di `PRAGMA user_version`.
const MIGRATIONS: &[&str] = &[
    // v1: pustaka lagu
    r#"
    CREATE TABLE songs (
        id          INTEGER PRIMARY KEY,
        title       TEXT NOT NULL,
        book        TEXT,           -- mis. "KJ", "PKJ", "NKB"
        number      TEXT,           -- nomor di buku nyanyian
        author      TEXT,
        lyrics      TEXT NOT NULL DEFAULT '',
        sequence    TEXT,           -- urutan tampil, mis. "V1 C V2 C B C"
        created_at  TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX idx_songs_title ON songs (title COLLATE NOCASE);
    CREATE INDEX idx_songs_book_number ON songs (book, number);
    "#,
    // v2: Alkitab hasil impor (teks hanya ada di database lokal pengguna)
    r#"
    CREATE TABLE bibles (
        id           INTEGER PRIMARY KEY,
        name         TEXT NOT NULL,          -- singkatan versi, mis. "TB"
        language     TEXT,
        source       TEXT,                   -- nama file asal
        imported_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX idx_bibles_name ON bibles (name COLLATE NOCASE);
    CREATE TABLE bible_books (
        bible_id  INTEGER NOT NULL REFERENCES bibles (id) ON DELETE CASCADE,
        book      INTEGER NOT NULL,          -- urutan kanon, Kejadian = 1
        name      TEXT NOT NULL,             -- nama/singkatan dari file
        chapters  INTEGER NOT NULL,
        PRIMARY KEY (bible_id, book)
    ) WITHOUT ROWID;
    CREATE TABLE bible_verses (
        bible_id  INTEGER NOT NULL REFERENCES bibles (id) ON DELETE CASCADE,
        book      INTEGER NOT NULL,
        chapter   INTEGER NOT NULL,
        verse     INTEGER NOT NULL,
        text      TEXT NOT NULL,
        PRIMARY KEY (bible_id, book, chapter, verse)
    ) WITHOUT ROWID;
    "#,
    // v3: susunan ibadah
    r#"
    CREATE TABLE services (
        id          INTEGER PRIMARY KEY,
        title       TEXT NOT NULL,
        date        TEXT,                    -- YYYY-MM-DD
        created_at  TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE service_items (
        id          INTEGER PRIMARY KEY,
        service_id  INTEGER NOT NULL REFERENCES services (id) ON DELETE CASCADE,
        position    INTEGER NOT NULL,
        kind        TEXT NOT NULL CHECK (kind IN ('song', 'text', 'bible')),
        title       TEXT NOT NULL DEFAULT '',
        subtitle    TEXT,                    -- mis. "KJ 54" atau "Jemaat berdiri"
        -- text: isi slide (format lirik); song: lirik dari tata ibadah (bila kosong,
        -- lirik dari pustaka); bible: referensi, mis. "Yeremia 31:1-14"
        body        TEXT NOT NULL DEFAULT '',
        song_id     INTEGER REFERENCES songs (id) ON DELETE SET NULL,
        sequence    TEXT
    );
    CREATE INDEX idx_service_items_service ON service_items (service_id, position);
    "#,
    // v4: tema per ibadah, serta teks slide sampul dan penutup (NULL = otomatis)
    r#"
    ALTER TABLE services ADD COLUMN theme TEXT;
    ALTER TABLE services ADD COLUMN cover_text TEXT;
    ALTER TABLE services ADD COLUMN closing_text TEXT;
    "#,
    // v5: pustaka media (foto/video latar), latar per ibadah dan per butir, pengaturan
    r#"
    CREATE TABLE media (
        id          INTEGER PRIMARY KEY,
        kind        TEXT NOT NULL CHECK (kind IN ('image', 'video')),
        name        TEXT NOT NULL,
        file        TEXT NOT NULL UNIQUE,    -- nama file di folder media
        thumb       TEXT,                    -- gambar kecil (jpg) di folder media
        dim         INTEGER NOT NULL DEFAULT 40 CHECK (dim BETWEEN 0 AND 90),
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    ALTER TABLE services ADD COLUMN background_id INTEGER REFERENCES media (id) ON DELETE SET NULL;
    ALTER TABLE service_items ADD COLUMN background_id INTEGER REFERENCES media (id) ON DELETE SET NULL;
    CREATE TABLE settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    "#,
];

/// Lirik contoh buatan sendiri (bukan lagu berhak cipta) untuk
/// menunjukkan format penulisan lirik.
const SAMPLE_LYRICS: &str = "[V1]
Ini contoh bait pertama
Baris kedua dari bait ini

Baris kosong memisahkan slide
Jadi ini slide kedua bait satu

[C]
Ini bagian reff
Ditulis sekali saja
Lalu diulang lewat kolom urutan

[V2]
Ini contoh bait kedua
Silakan hapus lagu contoh ini";

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Song {
    pub id: i64,
    pub title: String,
    pub book: Option<String>,
    pub number: Option<String>,
    pub author: Option<String>,
    pub lyrics: String,
    pub sequence: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSummary {
    pub id: i64,
    pub title: String,
    pub book: Option<String>,
    pub number: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongInput {
    pub id: Option<i64>,
    pub title: String,
    pub book: Option<String>,
    pub number: Option<String>,
    pub author: Option<String>,
    pub lyrics: String,
    pub sequence: Option<String>,
}

pub fn open(path: &Path) -> Result<Connection> {
    let conn = Connection::open(path)?;
    init(conn)
}

#[cfg(test)]
pub fn open_in_memory() -> Result<Connection> {
    init(Connection::open_in_memory()?)
}

fn init(mut conn: Connection) -> Result<Connection> {
    // WAL: aman bila aplikasi mati mendadak, dan baca tidak memblokir tulis.
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    let fresh = migrate(&mut conn)?;
    if fresh {
        seed(&conn)?;
    }
    Ok(conn)
}

/// Menjalankan migrasi yang belum diterapkan. Mengembalikan `true`
/// bila database baru dibuat (sebelumnya versi 0).
fn migrate(conn: &mut Connection) -> Result<bool> {
    let current: i64 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    let current = usize::try_from(current).unwrap_or(usize::MAX);
    if current > MIGRATIONS.len() {
        return Err(Error::Invalid(format!(
            "database dibuat oleh versi aplikasi yang lebih baru (skema v{current})"
        )));
    }
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(current) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", (i + 1) as i64)?;
        tx.commit()?;
    }
    Ok(current == 0)
}

/// Menyalin seluruh database ke file cadangan (aman walau aplikasi sedang dipakai).
pub fn backup(conn: &Connection, dest: &Path) -> Result<()> {
    if dest.exists() {
        std::fs::remove_file(dest)?;
    }
    conn.backup(rusqlite::MAIN_DB, dest, None::<fn(rusqlite::backup::Progress)>)?;
    Ok(())
}

/// Memulihkan database dari file cadangan. File diperiksa dulu: harus
/// database aplikasi ini dan tidak lebih baru dari versi aplikasi.
pub fn restore(conn: &mut Connection, src: &Path) -> Result<()> {
    {
        let check = Connection::open_with_flags(src, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|_| Error::Invalid("File cadangan tidak bisa dibuka".into()))?;
        let version: i64 = check
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .map_err(|_| Error::Invalid("Bukan file cadangan Presenter Gereja".into()))?;
        let has_songs: bool = check
            .query_row("SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'songs')", [], |r| r.get(0))
            .unwrap_or(false);
        if !has_songs || version < 1 {
            return Err(Error::Invalid("Bukan file cadangan Presenter Gereja".into()));
        }
        if version as usize > MIGRATIONS.len() {
            return Err(Error::Invalid("File cadangan dibuat oleh versi aplikasi yang lebih baru".into()));
        }
    }
    conn.restore(rusqlite::MAIN_DB, src, None::<fn(rusqlite::backup::Progress)>)?;
    // Cadangan dari versi lama dinaikkan ke skema terbaru.
    migrate(conn)?;
    Ok(())
}

fn seed(conn: &Connection) -> Result<()> {
    conn.execute(
        "INSERT INTO songs (title, lyrics, sequence) VALUES (?1, ?2, ?3)",
        params!["Contoh Lagu (format lirik)", SAMPLE_LYRICS, "V1 C V2 C"],
    )?;
    Ok(())
}

fn none_if_blank(value: Option<String>) -> Option<String> {
    value
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn escape_like(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

fn row_to_summary(row: &Row) -> rusqlite::Result<SongSummary> {
    Ok(SongSummary {
        id: row.get(0)?,
        title: row.get(1)?,
        book: row.get(2)?,
        number: row.get(3)?,
    })
}

/// Mencari lagu berdasarkan judul, lirik, atau buku+nomor ("KJ 25", "kj25").
pub fn search_songs(conn: &Connection, query: &str, limit: u32) -> Result<Vec<SongSummary>> {
    let q = query.trim();
    let mut out = Vec::new();
    if q.is_empty() {
        let mut stmt = conn.prepare_cached(
            "SELECT id, title, book, number FROM songs
             ORDER BY title COLLATE NOCASE LIMIT ?1",
        )?;
        for row in stmt.query_map(params![limit], row_to_summary)? {
            out.push(row?);
        }
        return Ok(out);
    }

    let compact: String = q.chars().filter(|c| !c.is_whitespace()).collect();
    let like = format!("%{}%", escape_like(q));
    let like_code = format!("%{}%", escape_like(&compact));
    let prefix = format!("{}%", escape_like(q));

    let mut stmt = conn.prepare_cached(
        r"SELECT id, title, book, number FROM songs
          WHERE title LIKE ?1 ESCAPE '\'
             OR lyrics LIKE ?1 ESCAPE '\'
             OR (COALESCE(book, '') || COALESCE(number, '')) LIKE ?2 ESCAPE '\'
          ORDER BY
             CASE
               WHEN (COALESCE(book, '') || COALESCE(number, '')) = ?3 COLLATE NOCASE THEN 0
               WHEN title LIKE ?4 ESCAPE '\' THEN 1
               WHEN title LIKE ?1 ESCAPE '\' THEN 2
               ELSE 3
             END,
             title COLLATE NOCASE
          LIMIT ?5",
    )?;
    for row in stmt.query_map(params![like, like_code, compact, prefix, limit], row_to_summary)? {
        out.push(row?);
    }
    Ok(out)
}

pub fn get_song(conn: &Connection, id: i64) -> Result<Option<Song>> {
    let song = conn
        .query_row(
            "SELECT id, title, book, number, author, lyrics, sequence, updated_at
             FROM songs WHERE id = ?1",
            params![id],
            |row| {
                Ok(Song {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    book: row.get(2)?,
                    number: row.get(3)?,
                    author: row.get(4)?,
                    lyrics: row.get(5)?,
                    sequence: row.get(6)?,
                    updated_at: row.get(7)?,
                })
            },
        )
        .optional()?;
    Ok(song)
}

/// Menyimpan lagu baru (tanpa `id`) atau memperbarui lagu yang ada.
pub fn save_song(conn: &Connection, input: SongInput) -> Result<Song> {
    let title = input.title.trim().to_string();
    if title.is_empty() {
        return Err(Error::Invalid("Judul lagu wajib diisi".into()));
    }
    let lyrics = input.lyrics.replace("\r\n", "\n");
    let book = none_if_blank(input.book);
    let number = none_if_blank(input.number);
    let author = none_if_blank(input.author);
    let sequence = none_if_blank(input.sequence);

    let id = match input.id {
        Some(id) => {
            let changed = conn.execute(
                "UPDATE songs
                 SET title = ?1, book = ?2, number = ?3, author = ?4, lyrics = ?5,
                     sequence = ?6, updated_at = datetime('now')
                 WHERE id = ?7",
                params![title, book, number, author, lyrics, sequence, id],
            )?;
            if changed == 0 {
                return Err(Error::Invalid(format!("Lagu #{id} tidak ditemukan")));
            }
            id
        }
        None => {
            conn.execute(
                "INSERT INTO songs (title, book, number, author, lyrics, sequence)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![title, book, number, author, lyrics, sequence],
            )?;
            conn.last_insert_rowid()
        }
    };

    get_song(conn, id)?.ok_or_else(|| Error::Invalid(format!("Lagu #{id} tidak ditemukan")))
}

pub fn delete_song(conn: &Connection, id: i64) -> Result<()> {
    conn.execute("DELETE FROM songs WHERE id = ?1", params![id])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input(title: &str, book: Option<&str>, number: Option<&str>, lyrics: &str) -> SongInput {
        SongInput {
            title: title.into(),
            book: book.map(Into::into),
            number: number.map(Into::into),
            lyrics: lyrics.into(),
            ..Default::default()
        }
    }

    #[test]
    fn fresh_database_is_migrated_and_seeded() {
        let conn = open_in_memory().unwrap();
        let version: i64 = conn
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(version, MIGRATIONS.len() as i64);
        assert_eq!(search_songs(&conn, "", 50).unwrap().len(), 1);
    }

    #[test]
    fn backup_and_restore_round_trip() {
        let dir = std::env::temp_dir().join(format!("presenter-backup-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("cadangan.db");

        let source = open_in_memory().unwrap();
        save_song(&source, input("Lagu Cadangan", Some("KJ"), Some("1"), "[V1]\nx")).unwrap();
        backup(&source, &file).unwrap();

        let mut target = open_in_memory().unwrap();
        save_song(&target, input("Akan Hilang", None, None, "y")).unwrap();
        restore(&mut target, &file).unwrap();
        let titles: Vec<String> = search_songs(&target, "", 50).unwrap().into_iter().map(|s| s.title).collect();
        assert!(titles.contains(&"Lagu Cadangan".to_string()));
        assert!(!titles.contains(&"Akan Hilang".to_string()));

        // File yang bukan cadangan ditolak tanpa mengubah data.
        let junk = dir.join("bukan.db");
        std::fs::write(&junk, b"bukan database").unwrap();
        assert!(restore(&mut target, &junk).is_err());
        assert_eq!(search_songs(&target, "Cadangan", 5).unwrap().len(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn migrate_is_idempotent() {
        let mut conn = open_in_memory().unwrap();
        assert!(!migrate(&mut conn).unwrap());
    }

    #[test]
    fn save_update_and_delete() {
        let conn = open_in_memory().unwrap();
        let song = save_song(&conn, input("  Lagu A ", Some("KJ"), Some("1"), "[V1]\r\nhalo")).unwrap();
        assert_eq!(song.title, "Lagu A");
        assert_eq!(song.lyrics, "[V1]\nhalo");

        let updated = save_song(
            &conn,
            SongInput { id: Some(song.id), author: Some("   ".into()), ..input("Lagu B", None, None, "x") },
        )
        .unwrap();
        assert_eq!(updated.id, song.id);
        assert_eq!(updated.title, "Lagu B");
        assert_eq!(updated.book, None);
        assert_eq!(updated.author, None);

        delete_song(&conn, song.id).unwrap();
        assert_eq!(get_song(&conn, song.id).unwrap(), None);
    }

    #[test]
    fn rejects_empty_title_and_unknown_id() {
        let conn = open_in_memory().unwrap();
        assert!(save_song(&conn, input("   ", None, None, "")).is_err());
        assert!(save_song(&conn, SongInput { id: Some(999), ..input("X", None, None, "") }).is_err());
    }

    #[test]
    fn search_by_title_lyrics_and_book_number() {
        let conn = open_in_memory().unwrap();
        save_song(&conn, input("Kasih Setia", Some("KJ"), Some("25"), "bait satu")).unwrap();
        save_song(&conn, input("Lagu Lain", Some("KJ"), Some("250"), "kasih karunia")).unwrap();
        save_song(&conn, input("100% Bahagia", None, None, "")).unwrap();

        let titles = |q: &str| -> Vec<String> {
            search_songs(&conn, q, 50).unwrap().into_iter().map(|s| s.title).collect()
        };

        // Nomor buku yang persis cocok muncul paling atas.
        assert_eq!(titles("KJ 25"), vec!["Kasih Setia", "Lagu Lain"]);
        assert_eq!(titles("kj250"), vec!["Lagu Lain"]);
        // Judul cocok di depan didahulukan dari kecocokan lirik.
        assert_eq!(titles("kasih"), vec!["Kasih Setia", "Lagu Lain"]);
        // Karakter khusus LIKE diperlakukan sebagai teks biasa.
        assert_eq!(titles("100%"), vec!["100% Bahagia"]);
        assert!(titles("tidak-ada").is_empty());
    }
}
