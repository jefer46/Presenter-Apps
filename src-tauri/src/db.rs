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
    // v6: asal lagu (nama file impor) agar pustaka bisa dipilah per file.
    // Lagu lama dari buku nyanyian dikelompokkan menurut nama bukunya.
    r#"
    ALTER TABLE songs ADD COLUMN source TEXT;
    UPDATE songs SET source = book WHERE book IS NOT NULL AND TRIM(book) <> '';
    CREATE INDEX idx_songs_source ON songs (source);
    "#,
    // v7: gaya teks (huruf, ukuran, warna) per butir dan untuk sampul/penutup, JSON.
    r#"
    ALTER TABLE service_items ADD COLUMN style TEXT;
    ALTER TABLE services ADD COLUMN cover_style TEXT;
    ALTER TABLE services ADD COLUMN closing_style TEXT;
    "#,
    // v8: asal ibadah (nama file Word/PowerPoint yang diimpor) untuk pustaka tata ibadah.
    r#"
    ALTER TABLE services ADD COLUMN source TEXT;
    "#,
    // v9: latar per slide (JSON: nomor slide → latar) serta latar khusus sampul dan penutup.
    r#"
    ALTER TABLE service_items ADD COLUMN slide_backgrounds TEXT;
    ALTER TABLE services ADD COLUMN cover_background TEXT;
    ALTER TABLE services ADD COLUMN closing_background TEXT;
    "#,
    // v10: lapisan bebas per slide (editor WYSIWYG: kotak teks, gambar, bentuk).
    r#"
    ALTER TABLE service_items ADD COLUMN slide_layers TEXT;
    ALTER TABLE services ADD COLUMN cover_layer TEXT;
    ALTER TABLE services ADD COLUMN closing_layer TEXT;
    "#,
    // v11: "Tema Saya", tema dari gambar/video milik pengguna.
    r#"
    CREATE TABLE custom_themes (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        config TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    "#,
    // v12: teks kecil di bawah sampul (tanggal) bisa diubah atau disembunyikan.
    r#"
    ALTER TABLE services ADD COLUMN cover_caption TEXT;
    "#,
    // v13: jenis butir "warta" (Warta Jemaat). SQLite tidak bisa mengubah CHECK,
    // jadi tabel dibangun ulang dengan isi yang sama.
    r#"
    CREATE TABLE service_items_new (
        id                INTEGER PRIMARY KEY,
        service_id        INTEGER NOT NULL REFERENCES services (id) ON DELETE CASCADE,
        position          INTEGER NOT NULL,
        kind              TEXT NOT NULL CHECK (kind IN ('song', 'text', 'bible', 'warta')),
        title             TEXT NOT NULL DEFAULT '',
        subtitle          TEXT,
        body              TEXT NOT NULL DEFAULT '',
        song_id           INTEGER REFERENCES songs (id) ON DELETE SET NULL,
        sequence          TEXT,
        background_id     INTEGER REFERENCES media (id) ON DELETE SET NULL,
        style             TEXT,
        slide_backgrounds TEXT,
        slide_layers      TEXT
    );
    INSERT INTO service_items_new
        (id, service_id, position, kind, title, subtitle, body, song_id, sequence,
         background_id, style, slide_backgrounds, slide_layers)
    SELECT id, service_id, position, kind, title, subtitle, body, song_id, sequence,
           background_id, style, slide_backgrounds, slide_layers
    FROM service_items;
    DROP TABLE service_items;
    ALTER TABLE service_items_new RENAME TO service_items;
    CREATE INDEX idx_service_items_service ON service_items (service_id, position);
    "#,
    // v14: butir "media" (foto/video sebagai butir ibadah) dan pustaka audio.
    r#"
    CREATE TABLE service_items_new (
        id                INTEGER PRIMARY KEY,
        service_id        INTEGER NOT NULL REFERENCES services (id) ON DELETE CASCADE,
        position          INTEGER NOT NULL,
        kind              TEXT NOT NULL CHECK (kind IN ('song', 'text', 'bible', 'warta', 'media')),
        title             TEXT NOT NULL DEFAULT '',
        subtitle          TEXT,
        body              TEXT NOT NULL DEFAULT '',
        song_id           INTEGER REFERENCES songs (id) ON DELETE SET NULL,
        sequence          TEXT,
        background_id     INTEGER REFERENCES media (id) ON DELETE SET NULL,
        style             TEXT,
        slide_backgrounds TEXT,
        slide_layers      TEXT
    );
    INSERT INTO service_items_new
        (id, service_id, position, kind, title, subtitle, body, song_id, sequence,
         background_id, style, slide_backgrounds, slide_layers)
    SELECT id, service_id, position, kind, title, subtitle, body, song_id, sequence,
           background_id, style, slide_backgrounds, slide_layers
    FROM service_items;
    DROP TABLE service_items;
    ALTER TABLE service_items_new RENAME TO service_items;
    CREATE INDEX idx_service_items_service ON service_items (service_id, position);
    CREATE TABLE audio (
        id          INTEGER PRIMARY KEY,
        name        TEXT NOT NULL,
        file        TEXT NOT NULL UNIQUE,    -- nama file di folder media
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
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
    /// Nama file asal impor; `None` = ditambahkan manual.
    pub source: Option<String>,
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
    /// Hanya dipakai saat lagu baru dibuat (impor); lagu yang diubah tetap di kelompoknya.
    #[serde(default)]
    pub source: Option<String>,
}

/// Satu kelompok di pustaka lagu: file impor, atau `None` untuk lagu manual.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSource {
    pub source: Option<String>,
    pub count: i64,
}

/// Kelompok lagu per file impor, yang terbaru di depan; lagu manual terakhir.
pub fn song_sources(conn: &Connection) -> Result<Vec<SongSource>> {
    let mut stmt = conn.prepare(
        "SELECT source, COUNT(*) FROM songs GROUP BY source ORDER BY source IS NULL, MAX(id) DESC",
    )?;
    let rows = stmt.query_map([], |r| Ok(SongSource { source: r.get(0)?, count: r.get(1)? }))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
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
            .map_err(|_| Error::Invalid("Bukan file cadangan RISEN".into()))?;
        let has_songs: bool = check
            .query_row("SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'songs')", [], |r| r.get(0))
            .unwrap_or(false);
        if !has_songs || version < 1 {
            return Err(Error::Invalid("Bukan file cadangan RISEN".into()));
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
#[cfg(test)]
pub fn search_songs(conn: &Connection, query: &str, limit: u32) -> Result<Vec<SongSummary>> {
    search_songs_in(conn, query, limit, None)
}

/// Seperti `search_songs`, dibatasi satu kelompok: `Some("")` = lagu manual,
/// `Some(file)` = lagu dari file impor itu, `None` = semua.
pub fn search_songs_in(conn: &Connection, query: &str, limit: u32, source: Option<&str>) -> Result<Vec<SongSummary>> {
    let q = query.trim();
    let mut out = Vec::new();
    if q.is_empty() {
        let mut stmt = conn.prepare_cached(
            "SELECT id, title, book, number FROM songs
             WHERE ?2 IS NULL OR COALESCE(source, '') = ?2
             ORDER BY title COLLATE NOCASE LIMIT ?1",
        )?;
        for row in stmt.query_map(params![limit, source], row_to_summary)? {
            out.push(row?);
        }
        return Ok(out);
    }

    let compact: String = q.chars().filter(|c| !c.is_whitespace()).collect();
    let like = format!("%{}%", escape_like(q));
    let like_code = format!("%{}%", escape_like(&compact));
    let prefix = format!("{}%", escape_like(q));
    let words = search_words(q);

    // Setiap kata harus ada, urutannya bebas: "setia kasih" menemukan "Kasih Setia".
    let mut args: Vec<&dyn rusqlite::ToSql> = vec![&like, &like_code, &compact, &prefix, &limit, &source];
    let first = args.len() + 1;
    args.extend(words.iter().map(|w| w as &dyn rusqlite::ToSql));
    let all_in = |haystack: &str| {
        if words.is_empty() {
            return "0".to_string();
        }
        (0..words.len()).map(|i| format!(r"{haystack} LIKE ?{} ESCAPE '\'", first + i)).collect::<Vec<_>>().join(" AND ")
    };
    // Tanda petik dan hubung diabaikan: "setia mu" = "setia-Mu", "karna" = "kar'na".
    let plain = |expr: &str| format!("REPLACE(REPLACE(REPLACE({expr}, char(39), ''), '’', ''), '-', ' ')");
    let title_words = all_in(&plain("title"));
    let any_words = all_in(&plain("title || ' ' || COALESCE(book, '') || ' ' || COALESCE(number, '') || ' ' || COALESCE(author, '') || ' ' || lyrics"));

    let mut stmt = conn.prepare_cached(&format!(
        r"SELECT id, title, book, number FROM songs
          WHERE (title LIKE ?1 ESCAPE '\'
             OR lyrics LIKE ?1 ESCAPE '\'
             OR (COALESCE(book, '') || COALESCE(number, '')) LIKE ?2 ESCAPE '\'
             OR ({any_words}))
            AND (?6 IS NULL OR COALESCE(source, '') = ?6)
          ORDER BY
             CASE
               WHEN (COALESCE(book, '') || COALESCE(number, '')) = ?3 COLLATE NOCASE THEN 0
               WHEN title LIKE ?4 ESCAPE '\' THEN 1
               WHEN title LIKE ?1 ESCAPE '\' THEN 2
               WHEN {title_words} THEN 3
               WHEN lyrics LIKE ?1 ESCAPE '\' THEN 4
               ELSE 5
             END,
             title COLLATE NOCASE
          LIMIT ?5",
    ))?;
    for row in stmt.query_map(args.as_slice(), row_to_summary)? {
        out.push(row?);
    }
    Ok(out)
}

/// Kata-kata pencarian sebagai pola LIKE (paling banyak 12 kata).
fn search_words(query: &str) -> Vec<String> {
    query
        .replace(['\'', '’'], "")
        .split(|c: char| c.is_whitespace() || c == '-')
        .map(|w| w.trim_matches(|c: char| ",.;:!?\"()“”".contains(c)))
        .filter(|w| !w.is_empty())
        .take(12)
        .map(|w| format!("%{}%", escape_like(w)))
        .collect()
}

pub fn get_song(conn: &Connection, id: i64) -> Result<Option<Song>> {
    let song = conn
        .query_row(
            "SELECT id, title, book, number, author, lyrics, sequence, updated_at, source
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
                    source: row.get(8)?,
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
                "INSERT INTO songs (title, book, number, author, lyrics, sequence, source)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![title, book, number, author, lyrics, sequence, none_if_blank(input.source)],
            )?;
            conn.last_insert_rowid()
        }
    };

    get_song(conn, id)?.ok_or_else(|| Error::Invalid(format!("Lagu #{id} tidak ditemukan")))
}

/// Hasil impor banyak lagu sekaligus.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SongImportReport {
    /// Id lagu untuk setiap masukan (lagu baru atau lagu yang sudah ada).
    pub ids: Vec<i64>,
    pub added: u32,
    pub skipped: u32,
}

/// Huruf/angka saja, huruf kecil: "Kar'na Tuhan!" → "karnatuhan".
fn norm(text: &str) -> String {
    text.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

/// "NNBT", "nnbt." → "NNBT"; nomor "007" → "7".
fn norm_code(book: &str, number: &str) -> Option<String> {
    let book = norm(book).to_uppercase();
    let number = norm(number);
    let number = number.trim_start_matches('0');
    (!book.is_empty() && !number.is_empty()).then(|| format!("{book} {number}"))
}

/// Awal lirik (tanpa penanda bagian) untuk mengenali lagu yang sama dengan judul berbeda.
fn lyric_key(lyrics: &str) -> Option<String> {
    let body: String = lyrics.lines().filter(|l| !l.trim_start().starts_with('[')).collect::<Vec<_>>().join(" ");
    let key: String = norm(&body).chars().take(120).collect();
    (key.chars().count() >= 40).then_some(key)
}

/// Menyimpan banyak lagu dalam satu transaksi. Lagu yang sudah ada tidak
/// ditambahkan lagi: nomor buku sama (mis. NNBT 1), atau judul sama (bila
/// bukunya kosong/sama), atau awal liriknya sama.
pub fn import_songs(conn: &mut Connection, inputs: Vec<SongInput>) -> Result<SongImportReport> {
    use std::collections::HashMap;
    let tx = conn.transaction()?;
    let mut by_code: HashMap<String, i64> = HashMap::new();
    let mut by_title: HashMap<String, Vec<(i64, Option<String>)>> = HashMap::new();
    let mut by_lyrics: HashMap<String, i64> = HashMap::new();
    {
        let mut stmt = tx.prepare("SELECT id, title, book, number, lyrics FROM songs")?;
        let rows = stmt.query_map([], |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?, r.get::<_, Option<String>>(3)?, r.get::<_, String>(4)?))
        })?;
        for row in rows {
            let (id, title, book, number, lyrics) = row?;
            if let (Some(b), Some(n)) = (&book, &number) {
                if let Some(code) = norm_code(b, n) {
                    by_code.entry(code).or_insert(id);
                }
            }
            by_title.entry(norm(&title)).or_default().push((id, book.as_deref().map(|b| norm(b).to_uppercase())));
            if let Some(k) = lyric_key(&lyrics) {
                by_lyrics.entry(k).or_insert(id);
            }
        }
    }

    let mut report = SongImportReport { ids: Vec::with_capacity(inputs.len()), added: 0, skipped: 0 };
    for input in inputs {
        let title = input.title.trim();
        if title.is_empty() || input.lyrics.trim().is_empty() {
            report.ids.push(0);
            report.skipped += 1;
            continue;
        }
        let book = none_if_blank(input.book.clone());
        let code = match (&book, none_if_blank(input.number.clone())) {
            (Some(b), Some(n)) => norm_code(b, &n),
            _ => None,
        };
        let book_key = book.as_deref().map(|b| norm(b).to_uppercase());
        let title_key = norm(title);
        let existing = code
            .as_ref()
            .and_then(|c| by_code.get(c).copied())
            .or_else(|| {
                by_title.get(&title_key).and_then(|list| {
                    list.iter().find(|(_, b)| b.is_none() || book_key.is_none() || *b == book_key).map(|(id, _)| *id)
                })
            })
            .or_else(|| lyric_key(&input.lyrics).and_then(|k| by_lyrics.get(&k).copied()));
        if let Some(id) = existing {
            report.ids.push(id);
            report.skipped += 1;
            continue;
        }
        let lyrics_key = lyric_key(&input.lyrics);
        let song = save_song(&tx, SongInput { id: None, ..input })?;
        if let Some(c) = code {
            by_code.insert(c, song.id);
        }
        by_title.entry(title_key).or_default().push((song.id, book_key));
        if let Some(k) = lyrics_key {
            by_lyrics.insert(k, song.id);
        }
        report.ids.push(song.id);
        report.added += 1;
    }
    tx.commit()?;
    Ok(report)
}

/// Menghapus lagu. Hasilnya: id butir ibadah yang tertaut ke lagu itu, agar
/// tautannya bisa dipulihkan bila penghapusan diurungkan.
pub fn delete_song(conn: &Connection, id: i64) -> Result<Vec<i64>> {
    let linked = conn
        .prepare("SELECT id FROM service_items WHERE song_id = ?1")?
        .query_map(params![id], |r| r.get(0))?
        .collect::<rusqlite::Result<Vec<i64>>>()?;
    conn.execute("DELETE FROM songs WHERE id = ?1", params![id])?;
    Ok(linked)
}

/// Mengembalikan lagu yang dihapus (urungkan): memakai id lamanya bila masih
/// bebas, lalu menautkan kembali butir ibadah `linked` yang belum punya lagu.
pub fn restore_song(conn: &mut Connection, mut input: SongInput, linked: &[i64]) -> Result<Song> {
    if input.title.trim().is_empty() {
        return Err(Error::Invalid("Judul lagu wajib diisi".into()));
    }
    let tx = conn.transaction()?;
    if let Some(id) = input.id {
        let taken: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM songs WHERE id = ?1)", params![id], |r| r.get(0))?;
        if taken {
            input.id = None;
        } else {
            tx.execute("INSERT INTO songs (id, title) VALUES (?1, ?2)", params![id, input.title.trim()])?;
        }
    }
    let source = none_if_blank(input.source.clone());
    let mut song = save_song(&tx, input)?;
    // Lagu yang dipulihkan kembali ke kelompok file asalnya.
    tx.execute("UPDATE songs SET source = ?1 WHERE id = ?2", params![source, song.id])?;
    song.source = source;
    for item in linked {
        tx.execute(
            "UPDATE service_items SET song_id = ?1 WHERE id = ?2 AND song_id IS NULL",
            params![song.id, item],
        )?;
    }
    tx.commit()?;
    Ok(song)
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
    fn warta_items_survive_the_v13_rebuild() {
        let conn = open_in_memory().unwrap();
        conn.execute("INSERT INTO services (title) VALUES ('Ibadah Contoh')", []).unwrap();
        conn.execute(
            "INSERT INTO service_items (service_id, position, kind, title, body, style) VALUES (1, 0, 'warta', 'Warta', '{}', 'x')",
            [],
        )
        .unwrap();
        let kind: String = conn.query_row("SELECT kind FROM service_items", [], |r| r.get(0)).unwrap();
        assert_eq!(kind, "warta");
        // Kolom tambahan dari migrasi lama tetap ada.
        let style: String = conn.query_row("SELECT style FROM service_items", [], |r| r.get(0)).unwrap();
        assert_eq!(style, "x");
        assert!(conn
            .execute("INSERT INTO service_items (service_id, position, kind) VALUES (1, 1, 'lain')", [])
            .is_err());
        // Menghapus ibadah tetap menghapus butirnya (ON DELETE CASCADE).
        conn.execute("DELETE FROM services", []).unwrap();
        let n: i64 = conn.query_row("SELECT COUNT(*) FROM service_items", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 0);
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

    #[test]
    fn search_words_in_any_order() {
        let conn = open_in_memory().unwrap();
        save_song(&conn, input("Kasih Setia", Some("KJ"), Some("25"), "bait satu")).unwrap();
        save_song(&conn, input("Besar Setia-Mu", None, None, "kar'na kasih-Mu besar,\nya Tuhan")).unwrap();
        save_song(&conn, input("Lagu Lain", None, None, "hanya setia")).unwrap();
        let titles = |q: &str| -> Vec<String> { search_songs(&conn, q, 50).unwrap().into_iter().map(|s| s.title).collect() };
        // Cocok di judul didahulukan dari yang katanya tersebar di lirik.
        assert_eq!(titles("setia kasih"), ["Kasih Setia", "Besar Setia-Mu"]);
        assert_eq!(titles("Setia, KASIH!"), ["Kasih Setia", "Besar Setia-Mu"]);
        // Kata di baris dan kolom yang berbeda, tanda petik dan hubung diabaikan.
        assert_eq!(titles("tuhan karna"), ["Besar Setia-Mu"]);
        assert_eq!(titles("besar setia mu"), ["Besar Setia-Mu"]);
        assert_eq!(titles("kasih kj"), ["Kasih Setia"]);
        assert!(titles("setia damai").is_empty());
        // Hanya tanda baca: tidak menampilkan semua lagu.
        assert!(titles("?!").is_empty());
    }

    #[test]
    fn import_songs_skips_existing() {
        let mut conn = open_in_memory().unwrap();
        let lyrics = "[V1]\nBaris contoh pertama untuk lagu uji coba ini\nBaris contoh kedua untuk lagu uji coba";
        save_song(&conn, input("Lagu Lama", Some("NNBT"), Some("1"), lyrics)).unwrap();
        let report = import_songs(
            &mut conn,
            vec![
                input("LAGU LAMA versi lain", Some("nnbt."), Some("001"), "[V1]\nlain"),
                input("Lagu Baru", Some("NNBT"), Some("2"), "[V1]\nIsi lagu baru yang cukup panjang untuk dikenali kembali"),
                input("lagu baru", None, None, "[V1]\nbeda"),
                input("Judul Lain", None, None, lyrics),
                input("Lagu Baru Kedua", None, None, "[V1]\nIsi lagu kedua"),
            ],
        )
        .unwrap();
        assert_eq!(report.added, 2);
        assert_eq!(report.skipped, 3);
        assert_eq!(report.ids[0], report.ids[3]);
        assert_eq!(report.ids[1], report.ids[2]);
        // Lagu contoh bawaan + lagu lama + 2 lagu baru.
        assert_eq!(search_songs(&conn, "", 50).unwrap().len(), 4);
    }

    #[test]
    fn imported_songs_are_grouped_by_source_file() {
        let mut conn = open_in_memory().unwrap();
        let with_source = |title: &str, source: Option<&str>| SongInput {
            title: title.into(),
            lyrics: format!("[V1]\n{title} baris"),
            source: source.map(Into::into),
            ..Default::default()
        };
        import_songs(&mut conn, vec![with_source("Satu", Some("buku-a.pdf")), with_source("Dua", Some("buku-a.pdf"))]).unwrap();
        import_songs(&mut conn, vec![with_source("Tiga", Some("ibadah.docx")), with_source("Satu", Some("ibadah.docx"))]).unwrap();
        save_song(&conn, with_source("Manual", None)).unwrap();

        let sources = song_sources(&conn).unwrap();
        let summary: Vec<(Option<&str>, i64)> = sources.iter().map(|s| (s.source.as_deref(), s.count)).collect();
        // "Satu" sudah ada: tetap di kelompok file pertama, tidak digandakan.
        // Lagu contoh bawaan (dibuat saat database baru) termasuk lagu manual.
        assert_eq!(summary[0], (Some("ibadah.docx"), 1));
        assert_eq!(summary[1], (Some("buku-a.pdf"), 2));
        assert_eq!(summary[2].0, None);

        let titles = |source: Option<&str>, q: &str| -> Vec<String> {
            search_songs_in(&conn, q, 50, source).unwrap().into_iter().map(|s| s.title).collect()
        };
        assert_eq!(titles(Some("buku-a.pdf"), ""), ["Dua", "Satu"]);
        assert_eq!(titles(Some("ibadah.docx"), "baris"), ["Tiga"]);
        assert!(titles(Some(""), "").contains(&"Manual".to_string()));
        assert_eq!(titles(None, "Tiga"), ["Tiga"]);
    }
}
