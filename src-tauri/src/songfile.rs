//! Membaca pustaka lagu aplikasi presenter lain, agar gereja mudah pindah:
//!
//! - OpenLP 2/3: `songs.sqlite` (lirik berupa XML), dan ekspor OpenLyrics (`.xml`);
//! - EasyWorship 6/7: `Songs.db` + `SongWords.db` (SQLite, lirik berupa RTF);
//! - EasyWorship 2009 dan sebelumnya: `Songs.DB` + `Songs.MB` (Paradox).
//!
//! Hasilnya lagu dengan format lirik RISEN (`[V1]`, `[C]`, … dan urutan tampil).
//! File dari luar aplikasi tidak dipercaya: ukuran dan offset diperiksa, dan
//! database dibaca dari salinan sementara supaya file asli tidak pernah berubah
//! (juga saat aplikasi asalnya sedang terbuka).

use std::path::{Path, PathBuf};

use quick_xml::events::Event;
use quick_xml::Reader;
use rusqlite::{types::ValueRef, Connection, OpenFlags, Row};
use serde::Serialize;

use crate::error::{Error, Result};

const MAX_FILE: u64 = 1024 * 1024 * 1024;
const MAX_XML: u64 = 8 * 1024 * 1024;
const MAX_SONGS: usize = 50_000;

/// Satu lagu dari file asal (bentuknya sama dengan `SongInput` di frontend).
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForeignSong {
    pub title: String,
    pub book: Option<String>,
    pub number: Option<String>,
    pub author: Option<String>,
    pub lyrics: String,
    pub sequence: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForeignLibrary {
    /// "EasyWorship" atau "OpenLP".
    pub app: String,
    pub songs: Vec<ForeignSong>,
    /// Lagu di file asal yang tidak punya judul atau lirik.
    pub empty: usize,
}

fn invalid(msg: &str) -> Error {
    Error::Invalid(msg.into())
}

// ---------- Mengenali file ----------

fn file_name(path: &Path) -> String {
    path.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default()
}

fn is_sqlite(path: &Path) -> bool {
    use std::io::Read;
    let mut head = [0u8; 16];
    std::fs::File::open(path).and_then(|mut f| f.read_exact(&mut head)).is_ok() && &head == b"SQLite format 3\0"
}

/// File pasangan: dicari di antara file yang dipilih, lalu di folder yang sama.
fn companion(paths: &[PathBuf], beside: &Path, name: &str) -> Option<PathBuf> {
    if let Some(p) = paths.iter().find(|p| file_name(p) == name) {
        return Some(p.clone());
    }
    let dir = beside.parent()?;
    std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).find(|p| file_name(p) == name)
}

/// Membaca file yang dipilih pengguna (satu database, atau beberapa XML).
pub fn read(paths: &[PathBuf]) -> Result<ForeignLibrary> {
    let first = paths.first().ok_or_else(|| invalid("Tidak ada file yang dipilih"))?;
    for p in paths {
        if std::fs::metadata(p)?.len() > MAX_FILE {
            return Err(invalid("File terlalu besar"));
        }
    }
    let (app, all) = if paths.iter().all(|p| file_name(p).ends_with(".xml")) {
        let mut songs = Vec::new();
        for p in paths.iter().take(MAX_SONGS) {
            songs.push(read_openlyrics(p)?);
        }
        ("OpenLP", songs)
    } else if let Some(p) = paths.iter().find(|p| is_sqlite(p) && is_openlp(p)) {
        ("OpenLP", read_openlp(p)?)
    } else if let Some(p) = paths.iter().find(|p| is_sqlite(p)) {
        let songs_db = if file_name(p) == "songwords.db" { companion(paths, p, "songs.db") } else { Some(p.clone()) };
        let songs_db = songs_db.ok_or_else(|| invalid("Songs.db tidak ditemukan. Pilih Songs.db dan SongWords.db bersama-sama."))?;
        if !has_table(&songs_db, "song") {
            return Err(invalid("File ini bukan database lagu EasyWorship atau OpenLP."));
        }
        let words = companion(paths, &songs_db, "songwords.db")
            .ok_or_else(|| invalid("SongWords.db tidak ditemukan. File itu berisi lirik dan harus berada di folder yang sama dengan Songs.db."))?;
        ("EasyWorship", read_easyworship(&songs_db, &words)?)
    } else if let Some(p) = paths.iter().find(|p| file_name(p).ends_with(".db")).or_else(|| paths.iter().find(|p| file_name(p).ends_with(".mb"))) {
        let stem = p.file_stem().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default();
        let db = companion(paths, p, &format!("{stem}.db")).ok_or_else(|| invalid("Songs.DB tidak ditemukan."))?;
        let mb = companion(paths, p, &format!("{stem}.mb"))
            .ok_or_else(|| invalid("Songs.MB tidak ditemukan. File itu berisi lirik dan harus berada di folder yang sama dengan Songs.DB."))?;
        ("EasyWorship", read_paradox(&std::fs::read(db)?, &std::fs::read(mb)?)?)
    } else {
        let _ = first;
        return Err(invalid("File ini bukan database lagu EasyWorship atau OpenLP."));
    };
    let total = all.len();
    let songs: Vec<ForeignSong> = all
        .into_iter()
        .filter(|s| !s.title.is_empty() && !s.lyrics.trim().is_empty())
        .take(MAX_SONGS)
        .map(with_book_from_title)
        .collect();
    Ok(ForeignLibrary { app: app.into(), empty: total - songs.len(), songs })
}

// ---------- SQLite ----------

/// Salinan sementara database; terhapus bersama nilainya.
struct TempDb {
    dir: PathBuf,
    conn: Option<Connection>,
}

impl Drop for TempDb {
    fn drop(&mut self) {
        drop(self.conn.take());
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

impl TempDb {
    fn open(path: &Path) -> Result<Self> {
        static N: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        let n = N.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("risen-impor-{}-{n}", std::process::id()));
        std::fs::create_dir_all(&dir)?;
        let mut db = TempDb { dir, conn: None };
        let copy = db.dir.join("lagu.db");
        std::fs::copy(path, &copy)?;
        // Perubahan yang belum ditulis ke file utama (aplikasi asal masih terbuka).
        let wal = PathBuf::from(format!("{}-wal", path.to_string_lossy()));
        if wal.is_file() {
            std::fs::copy(&wal, db.dir.join("lagu.db-wal"))?;
        }
        let conn = Connection::open_with_flags(&copy, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
        // EasyWorship memakai urutan huruf buatan sendiri.
        conn.create_collation("UTF8_U_CI", |a: &str, b: &str| a.to_lowercase().cmp(&b.to_lowercase()))?;
        db.conn = Some(conn);
        Ok(db)
    }

    fn conn(&self) -> &Connection {
        self.conn.as_ref().expect("database sementara terbuka")
    }

    fn has_table(&self, name: &str) -> bool {
        self.conn()
            .query_row("SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND lower(name) = ?1)", [name], |r| r.get(0))
            .unwrap_or(false)
    }

    fn has_column(&self, table: &str, column: &str) -> bool {
        self.conn()
            .query_row("SELECT EXISTS (SELECT 1 FROM pragma_table_info(?1) WHERE lower(name) = ?2)", [table, column], |r| r.get(0))
            .unwrap_or(false)
    }
}

/// Kolom urutan bait membedakannya dari database RISEN, yang juga punya tabel `songs`.
fn is_openlp(path: &Path) -> bool {
    TempDb::open(path).is_ok_and(|db| db.has_column("songs", "verse_order"))
}

fn has_table(path: &Path, name: &str) -> bool {
    TempDb::open(path).is_ok_and(|db| db.has_table(name))
}

/// Teks dari kolom apa pun (TEXT, BLOB, atau angka).
fn text(row: &Row, i: usize) -> String {
    match row.get_ref(i) {
        Ok(ValueRef::Text(t)) | Ok(ValueRef::Blob(t)) => String::from_utf8_lossy(t).trim_matches('\0').trim().to_string(),
        Ok(ValueRef::Integer(n)) => n.to_string(),
        _ => String::new(),
    }
}

fn some(s: String) -> Option<String> {
    let s = s.trim().to_string();
    (!s.is_empty()).then_some(s)
}

fn read_openlp(path: &Path) -> Result<Vec<ForeignSong>> {
    let db = TempDb::open(path)?;
    let conn = db.conn();
    let mut stmt = conn.prepare("SELECT id, title, lyrics, verse_order FROM songs ORDER BY id")?;
    let rows = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, text(r, 1), text(r, 2), text(r, 3))))?;

    let authors_sql = "SELECT a.display_name FROM authors a JOIN authors_songs s ON s.author_id = a.id WHERE s.song_id = ?1";
    let mut authors = if db.has_table("authors_songs") { Some(conn.prepare(authors_sql)?) } else { None };
    // OpenLP 2.4+: tabel penghubung; versi lama: kolom di tabel lagu.
    let book_sql = if db.has_table("songs_songbooks") {
        Some("SELECT b.name, s.entry FROM song_books b JOIN songs_songbooks s ON s.songbook_id = b.id WHERE s.song_id = ?1 LIMIT 1")
    } else if db.has_column("songs", "song_book_id") && db.has_column("songs", "song_number") {
        Some("SELECT b.name, s.song_number FROM song_books b JOIN songs s ON s.song_book_id = b.id WHERE s.id = ?1 LIMIT 1")
    } else {
        None
    };
    let mut books = book_sql.map(|sql| conn.prepare(sql)).transpose()?;

    let mut out = Vec::new();
    for row in rows.take(MAX_SONGS) {
        let (id, title, lyrics, order) = row?;
        let mut names: Vec<String> = Vec::new();
        if let Some(stmt) = authors.as_mut() {
            for name in stmt.query_map([id], |r| Ok(text(r, 0)))? {
                let name = name?;
                // Penanda bawaan OpenLP untuk lagu tanpa pencipta.
                if !name.is_empty() && name != "Author Unknown" && !names.contains(&name) {
                    names.push(name);
                }
            }
        }
        let book = match books.as_mut() {
            Some(stmt) => stmt.query_map([id], |r| Ok((text(r, 0), text(r, 1))))?.next().transpose()?,
            None => None,
        };
        let verses = openlp_verses(&lyrics);
        let (lyrics, sequence) = assemble(verses, &order);
        let (book, number) = match book {
            Some((b, n)) => (some(book_code(&b)), some(n)),
            None => (None, None),
        };
        out.push(ForeignSong { title, book, number, author: some(names.join(", ")), lyrics, sequence });
    }
    Ok(out)
}

fn read_easyworship(songs: &Path, words: &Path) -> Result<Vec<ForeignSong>> {
    let songs = TempDb::open(songs)?;
    let words = TempDb::open(words)?;
    if !words.has_table("word") {
        return Err(invalid("SongWords.db tidak berisi lirik EasyWorship."));
    }
    let mut lyrics_of: std::collections::HashMap<i64, String> = std::collections::HashMap::new();
    {
        let mut stmt = words.conn().prepare("SELECT song_id, words FROM word")?;
        for row in stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, text(r, 1))))? {
            let (id, rtf) = row?;
            lyrics_of.entry(id).or_insert(rtf);
        }
    }
    let mut stmt = songs.conn().prepare("SELECT rowid, title, author FROM song")?;
    let rows = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, text(r, 1), text(r, 2))))?;
    let mut out = Vec::new();
    for row in rows.take(MAX_SONGS) {
        let (id, title, author) = row?;
        let (lyrics, sequence) = lyrics_of.get(&id).map(|w| easyworship_lyrics(w)).unwrap_or_default();
        out.push(ForeignSong { title, author: some(author), lyrics, sequence, ..Default::default() });
    }
    Ok(out)
}

// ---------- Paradox (EasyWorship 2009 dan sebelumnya) ----------

fn le16(d: &[u8], at: usize) -> Option<u16> {
    Some(u16::from_le_bytes(d.get(at..at + 2)?.try_into().ok()?))
}

fn le32(d: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(d.get(at..at + 4)?.try_into().ok()?))
}

/// Ukuran kolom di dalam rekaman. Semua jenis menyimpan panjang sebenarnya.
struct Field {
    name: String,
    kind: u8,
    at: usize,
    len: usize,
}

fn read_paradox(db: &[u8], mb: &[u8]) -> Result<Vec<ForeignSong>> {
    parse_paradox(db, mb).ok_or_else(|| invalid("File ini bukan database lagu EasyWorship."))
}

fn parse_paradox(db: &[u8], mb: &[u8]) -> Option<Vec<ForeignSong>> {
    const HEADER: usize = 0x800;
    let record = le16(db, 0)? as usize;
    let block_size = *db.get(5)? as usize;
    let first_block = le16(db, 14)? as usize;
    let count = le16(db, 33)? as usize;
    if le16(db, 2)? as usize != HEADER || !(1..=32).contains(&block_size) || record == 0 || count == 0 || count > 255 {
        return None;
    }
    // Daftar kolom: jenis+panjang, lalu (setelah beberapa tabel) namanya.
    let names_at = 120 + count * 2 + 4 + count * 4 + 261;
    let mut names = db.get(names_at..HEADER)?.split(|b| *b == 0);
    let mut fields = Vec::new();
    let mut at = 0;
    for i in 0..count {
        let (kind, len) = (*db.get(120 + i * 2)?, *db.get(121 + i * 2)? as usize);
        fields.push(Field { name: String::from_utf8_lossy(names.next()?).to_lowercase(), kind, at, len });
        at += len;
    }
    if at > record {
        return None;
    }
    let find = |name: &str| fields.iter().find(|f| f.name == name);
    let (title, words) = (find("title")?, find("words")?);
    let author = find("author");

    let value = |rec: &[u8], f: &Field| -> String {
        let Some(raw) = rec.get(f.at..f.at + f.len) else { return String::new() };
        let bytes = match f.kind {
            0x0c | 0x0d => memo(raw, mb).unwrap_or_default(),
            _ => raw,
        };
        let end = bytes.iter().position(|b| *b == 0).unwrap_or(bytes.len());
        decode_cp1252(&bytes[..end]).trim().to_string()
    };

    let mut out = Vec::new();
    let mut block = first_block;
    let mut seen = std::collections::HashSet::new();
    while block != 0 && seen.insert(block) && out.len() < MAX_SONGS {
        let start = HEADER + (block - 1) * 1024 * block_size;
        let next = le16(db, start)? as usize;
        // Byte terakhir yang dipakai rekaman di blok ini; negatif = blok kosong.
        let last = le16(db, start + 4)? as i16;
        let records = if last < 0 { 0 } else { (last as usize + record) / record };
        for i in 0..records {
            let from = start + 6 + i * record;
            let Some(rec) = db.get(from..from + record) else { break };
            let (lyrics, sequence) = easyworship_lyrics(&value(rec, words));
            out.push(ForeignSong {
                title: value(rec, title),
                author: author.and_then(|f| some(value(rec, f))),
                lyrics,
                sequence,
                ..Default::default()
            });
        }
        block = next;
    }
    Some(out)
}

/// Isi kolom memo: penunjuk 10 byte di akhir kolom ke blok di file .MB.
fn memo<'a>(field: &[u8], mb: &'a [u8]) -> Option<&'a [u8]> {
    let at = field.len().checked_sub(10)?;
    let (pointer, size) = (le32(field, at)?, le32(field, at + 4)? as usize);
    if size == 0 {
        return None;
    }
    let (sub, block) = ((pointer & 0xff) as usize, (pointer & !0xff) as usize);
    let from = match *mb.get(block)? {
        2 if sub == 0xff => block + 9,
        3 if sub != 0xff => block + *mb.get(block + 12 + 5 * sub)? as usize * 16,
        _ => return None,
    };
    mb.get(from..from.checked_add(size)?)
}

const CP1252_HIGH: [char; 32] = [
    '€', '\u{81}', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', '\u{8d}', 'Ž', '\u{8f}', '\u{90}', '‘', '’', '“', '”', '•', '–', '—', '˜', '™',
    'š', '›', 'œ', '\u{9d}', 'ž', 'Ÿ',
];

fn cp1252(b: u8) -> char {
    match b {
        0x80..=0x9f => CP1252_HIGH[b as usize - 0x80],
        _ => b as char,
    }
}

fn decode_cp1252(bytes: &[u8]) -> String {
    // Versi baru menulis UTF-8; versi lama memakai kode halaman Windows.
    std::str::from_utf8(bytes).map(str::to_string).unwrap_or_else(|_| bytes.iter().map(|b| cp1252(*b)).collect())
}

// ---------- RTF ----------

/// Bagian RTF yang bukan isi teks.
const RTF_SKIP: &[&str] = &[
    "fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "header", "footer", "headerl", "headerr", "footerl", "footerr", "footnote", "generator",
    "listtable", "listoverridetable", "themedata", "datastore", "fldinst", "xe", "tc",
];

/// Teks polos dari RTF; baris = `\par`/`\line`. Teks bukan RTF dikembalikan apa adanya.
fn strip_rtf(rtf: &str) -> String {
    if !rtf.trim_start().starts_with("{\\rtf") {
        return rtf.replace("\r\n", "\n").replace('\r', "\n");
    }
    #[derive(Clone, Copy)]
    struct Group {
        skip: bool,
        /// Jumlah karakter pengganti setelah \u.
        uc: usize,
    }
    let b = rtf.as_bytes();
    let mut out = String::new();
    let mut stack: Vec<Group> = Vec::new();
    let mut g = Group { skip: false, uc: 1 };
    let mut pending = 0usize; // karakter pengganti \u yang harus dilewati
    let mut high: Option<u32> = None; // paruh pertama pasangan UTF-16
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'{' => {
                stack.push(g);
                pending = 0;
                i += 1;
            }
            b'}' => {
                g = stack.pop().unwrap_or(Group { skip: false, uc: 1 });
                pending = 0;
                i += 1;
            }
            b'\r' | b'\n' => i += 1,
            b'\\' => {
                let Some(&c) = b.get(i + 1) else { break };
                if c == b'\'' {
                    let hex = rtf.get(i + 2..i + 4).and_then(|h| u8::from_str_radix(h, 16).ok());
                    i += 4;
                    if pending > 0 {
                        pending -= 1;
                    } else if let (Some(v), false) = (hex, g.skip) {
                        out.push(cp1252(v));
                    }
                } else if c.is_ascii_alphabetic() {
                    let start = i + 1;
                    let mut j = start;
                    while j < b.len() && b[j].is_ascii_alphabetic() {
                        j += 1;
                    }
                    let word = &rtf[start..j];
                    let num_at = j;
                    if b.get(j) == Some(&b'-') {
                        j += 1;
                    }
                    while j < b.len() && b[j].is_ascii_digit() {
                        j += 1;
                    }
                    let num: Option<i32> = rtf[num_at..j].parse().ok();
                    if b.get(j) == Some(&b' ') {
                        j += 1;
                    }
                    i = j;
                    if RTF_SKIP.contains(&word) {
                        g.skip = true;
                    }
                    if g.skip {
                        continue;
                    }
                    match word {
                        "par" | "line" | "sect" | "page" => out.push('\n'),
                        "tab" => out.push(' '),
                        "emdash" => out.push('—'),
                        "endash" => out.push('–'),
                        "lquote" => out.push('‘'),
                        "rquote" => out.push('’'),
                        "ldblquote" => out.push('“'),
                        "rdblquote" => out.push('”'),
                        "bullet" => out.push('•'),
                        "uc" => g.uc = num.unwrap_or(1).clamp(0, 8) as usize,
                        "u" => {
                            let unit = (num.unwrap_or(0) as i64).rem_euclid(65536) as u32;
                            pending = g.uc;
                            match (high.take(), unit) {
                                (_, 0xd800..=0xdbff) => high = Some(unit),
                                (Some(h), 0xdc00..=0xdfff) => {
                                    out.extend(char::from_u32(0x10000 + ((h - 0xd800) << 10) + (unit - 0xdc00)));
                                }
                                _ => out.extend(char::from_u32(unit)),
                            }
                        }
                        _ => {}
                    }
                } else {
                    i += 2;
                    match c {
                        b'*' => g.skip = true,
                        _ if g.skip => {}
                        b'~' => out.push(' '),
                        b'\\' | b'{' | b'}' => out.push(c as char),
                        b'\r' | b'\n' => out.push('\n'),
                        _ => {}
                    }
                }
            }
            _ => {
                let c = rtf[i..].chars().next().unwrap_or(' ');
                i += c.len_utf8();
                if pending > 0 {
                    pending -= 1;
                } else if !g.skip && c != '\0' {
                    out.push(c);
                }
            }
        }
    }
    out
}

// ---------- Bagian lagu ----------

/// Nama bagian (Inggris dan Indonesia) → huruf penanda RISEN. Yang lebih panjang lebih dulu.
const PARTS: &[(&str, &str)] = &[
    ("pre-chorus", "P"),
    ("pre chorus", "P"),
    ("prechorus", "P"),
    ("pre-reff", "P"),
    ("pre reff", "P"),
    ("prereff", "P"),
    ("interlude", "I"),
    ("chorus", "C"),
    ("refrain", "C"),
    ("bridge", "B"),
    ("ending", "E"),
    ("verse", "V"),
    ("intro", "I"),
    ("outro", "E"),
    ("slide", "T"),
    ("koor", "C"),
    ("korus", "C"),
    ("reff", "C"),
    ("bait", "V"),
    ("ayat", "V"),
    ("coda", "E"),
    ("ref", "C"),
    ("tag", "T"),
    ("end", "E"),
];

/// "Verse 2", "Chorus (x2)", "Reff:" → ("V", "2"). Baris lirik biasa → `None`.
fn part_header(line: &str) -> Option<(&'static str, String)> {
    let l = line.trim().trim_matches(['[', ']']).trim_end_matches(':').trim().to_lowercase();
    let (name, tag) = PARTS.iter().find(|(name, _)| l.starts_with(name))?;
    let rest = l[name.len()..].trim_start();
    let digits: String = rest.chars().take_while(char::is_ascii_digit).collect();
    let tail = rest[digits.len()..].trim();
    // Huruf varian ("1a"), pengulangan ("x2"), atau catatan dalam kurung.
    let plain = tail.is_empty()
        || tail.starts_with('(')
        || (tail.len() == 1 && !digits.is_empty() && tail.chars().all(|c| c.is_ascii_lowercase()))
        || (tail.len() <= 3 && tail.starts_with('x') && tail[1..].chars().all(|c| c.is_ascii_digit()));
    plain.then_some((tag, digits))
}

/// Lirik EasyWorship: paragraf dipisah baris kosong; baris pertama bisa nama bagian.
fn easyworship_lyrics(rtf: &str) -> (String, Option<String>) {
    let plain = strip_rtf(rtf);
    let mut verses: Vec<Verse> = Vec::new();
    let mut paragraph: Vec<&str> = Vec::new();
    for line in plain.lines().map(str::trim).chain(std::iter::once("")) {
        if !line.is_empty() {
            paragraph.push(line);
            continue;
        }
        let Some(first) = paragraph.first() else { continue };
        if let Some((tag, number)) = part_header(first) {
            verses.push(Verse { tag: tag.into(), number, text: paragraph[1..].join("\n") });
        } else {
            let text = paragraph.join("\n");
            // Lanjutan bagian sebelumnya: slide berikutnya di bagian yang sama.
            match verses.last_mut() {
                Some(v) if v.text.is_empty() => v.text = text,
                Some(v) => v.text = format!("{}\n\n{text}", v.text),
                None => verses.push(Verse { tag: String::new(), number: String::new(), text }),
            }
        }
        paragraph.clear();
    }
    assemble(verses, "")
}

#[derive(Debug, Clone, Default, PartialEq)]
struct Verse {
    /// Huruf penanda RISEN; kosong = tanpa penanda.
    tag: String,
    number: String,
    text: String,
}

/// "v1", "c", "b2", "v1a" (penanda OpenLP/OpenLyrics) → (huruf RISEN, nomor).
fn openlp_tag(name: &str) -> (String, String) {
    let lower = name.trim().to_lowercase();
    let letters: String = lower.chars().take_while(|c| c.is_ascii_alphabetic()).collect();
    let digits: String = lower[letters.len()..].chars().take_while(char::is_ascii_digit).collect();
    let tag = match letters.chars().next() {
        Some('v') => "V",
        Some('c') | Some('r') => "C",
        Some('p') => "P",
        Some('b') => "B",
        Some('i') => "I",
        Some('e') => "E",
        _ => "T",
    };
    (tag.to_string(), digits)
}

/// Menyusun lirik RISEN. Bagian dengan isi yang sama ditulis sekali dan diulang
/// lewat urutan tampil; `order` = urutan dari aplikasi asal (mis. "v1 c1 v2 c1").
fn assemble(verses: Vec<Verse>, order: &str) -> (String, Option<String>) {
    // Satu-satunya reff/bridge tidak perlu nomor: "C1" → "C".
    let mut many: std::collections::HashMap<String, std::collections::BTreeSet<String>> = Default::default();
    for v in &verses {
        many.entry(v.tag.clone()).or_default().insert(v.number.clone());
    }
    let key_of = |tag: &str, number: &str| -> String {
        let alone = many.get(tag).is_none_or(|n| n.len() <= 1);
        match tag {
            "" => String::new(),
            "V" if number.is_empty() => "V1".into(),
            "V" => format!("V{number}"),
            _ if alone && (number.is_empty() || number == "1") => tag.to_string(),
            _ => format!("{tag}{number}"),
        }
    };

    let mut parts: Vec<(String, String)> = Vec::new();
    let mut played: Vec<String> = Vec::new();
    for v in verses {
        let text = v.text.trim();
        let mut key = key_of(&v.tag, &v.number);
        if text.is_empty() {
            // "Chorus" tanpa isi = ulangi reff yang sudah ditulis.
            if !key.is_empty() && parts.iter().any(|(k, _)| *k == key) {
                played.push(key);
            }
            continue;
        }
        if !key.is_empty() {
            if let Some((_, old)) = parts.iter().find(|(k, _)| *k == key) {
                if old != text {
                    // Penanda sama, isi berbeda: nomor berikutnya yang masih bebas.
                    let base = v.tag.clone();
                    key = (2..).map(|n| format!("{base}{n}")).find(|k| parts.iter().all(|(p, t)| p != k || t == text)).unwrap_or(key);
                }
            }
            played.push(key.clone());
            if parts.iter().any(|(k, _)| *k == key) {
                continue;
            }
        }
        parts.push((key, text.to_string()));
    }

    let lyrics = parts.iter().map(|(k, t)| if k.is_empty() { t.clone() } else { format!("[{k}]\n{t}") }).collect::<Vec<_>>().join("\n\n");
    let keys: Vec<&String> = parts.iter().map(|(k, _)| k).filter(|k| !k.is_empty()).collect();
    let mut sequence: Vec<String> = order
        .split([' ', ','])
        .filter(|t| !t.trim().is_empty())
        .map(|t| {
            let (tag, number) = openlp_tag(t);
            key_of(&tag, &number)
        })
        .filter(|k| keys.contains(&k))
        .collect();
    // "v1a v1b" menunjuk bagian yang sama.
    sequence.dedup();
    if sequence.is_empty() {
        sequence = played;
    }
    let same = sequence.iter().collect::<Vec<_>>() == keys;
    // Urutan hanya dipakai bila semua bagian punya penanda.
    let usable = !same && !sequence.is_empty() && keys.len() == parts.len();
    (lyrics, usable.then(|| sequence.join(" ")))
}

// ---------- XML OpenLP ----------

/// Tag format `{b}…{/b}`, pemisah slide `[---]`, dan chord `[G]` di lirik OpenLP.
fn clean_openlp_text(text: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(c) = rest.chars().next() {
        if c == '{' {
            if let Some(end) = rest.find('}').filter(|e| *e <= 24) {
                rest = &rest[end + 1..];
                continue;
            }
        }
        out.push(c);
        rest = &rest[c.len_utf8()..];
    }
    out.replace("\r\n", "\n")
        .lines()
        .map(|l| {
            let t = l.trim();
            if matches!(t, "[---]" | "[===]" | "[--}{--]") { "" } else { t }
        })
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string()
}

fn push_verse(verses: &mut Vec<Verse>, tag: String, number: String, text: String) {
    let text = clean_openlp_text(&text);
    if text.is_empty() {
        return;
    }
    match verses.last_mut() {
        // "1a", "1b": slide berikutnya dari bagian yang sama.
        Some(v) if v.tag == tag && v.number == number && v.text != text => v.text = format!("{}\n\n{text}", v.text),
        _ => verses.push(Verse { tag, number, text }),
    }
}

fn xml_entity(name: &str) -> Option<String> {
    if let Some(n) = name.strip_prefix('#') {
        let code = match n.strip_prefix(['x', 'X']) {
            Some(h) => u32::from_str_radix(h, 16).ok(),
            None => n.parse().ok(),
        };
        return code.and_then(char::from_u32).map(String::from);
    }
    quick_xml::escape::resolve_predefined_entity(name).map(str::to_string)
}

/// Kolom lirik OpenLP: `<song><lyrics><verse type="v" label="1"><![CDATA[…]]></verse>…`.
/// Lagu dari versi sangat lama berupa teks biasa.
fn openlp_verses(xml: &str) -> Vec<Verse> {
    if !xml.trim_start().starts_with('<') {
        return vec![Verse { text: clean_openlp_text(xml), ..Default::default() }];
    }
    let mut reader = Reader::from_str(xml);
    let mut verses = Vec::new();
    let mut current: Option<(String, String, String)> = None;
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) if e.local_name().as_ref() == "verse" => {
                let attr = |name: &str| {
                    e.attributes().flatten().find(|a| a.key.as_ref() == name).map(|a| a.value.to_string()).unwrap_or_default()
                };
                let (tag, number) = openlp_tag(&format!("{}{}", attr("type"), attr("label")));
                current = Some((tag, number, String::new()));
            }
            Ok(Event::CData(t)) => {
                if let Some(c) = current.as_mut() {
                    c.2.push_str(&t);
                }
            }
            Ok(Event::Text(t)) => {
                if let Some(c) = current.as_mut() {
                    c.2.push_str(&t);
                }
            }
            Ok(Event::GeneralRef(r)) => {
                if let Some(c) = current.as_mut() {
                    c.2.push_str(&xml_entity(&r).unwrap_or_default());
                }
            }
            Ok(Event::End(e)) if e.local_name().as_ref() == "verse" => {
                if let Some((tag, number, text)) = current.take() {
                    push_verse(&mut verses, tag, number, text);
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    verses
}

/// Satu file OpenLyrics (`.xml`), format ekspor lagu OpenLP.
fn read_openlyrics(path: &Path) -> Result<ForeignSong> {
    if std::fs::metadata(path)?.len() > MAX_XML {
        return Err(invalid("File terlalu besar"));
    }
    let bytes = std::fs::read(path)?;
    let xml = decode_cp1252(&bytes);
    parse_openlyrics(xml.trim_start_matches('\u{feff}'))
        .ok_or_else(|| Error::Invalid(format!("{} bukan file lagu OpenLyrics.", path.file_name().unwrap_or_default().to_string_lossy())))
}

fn parse_openlyrics(xml: &str) -> Option<ForeignSong> {
    let mut reader = Reader::from_str(xml);
    let mut song = ForeignSong::default();
    let mut authors: Vec<String> = Vec::new();
    let mut order = String::new();
    let mut verses: Vec<Verse> = Vec::new();
    let mut names: Vec<(String, String)> = Vec::new(); // (nama bait, bahasa) yang sudah dibaca
    let mut verse: Option<(String, String, String)> = None;
    let mut field = String::new();
    let mut buf = String::new();
    let mut in_lines = false;
    let mut hidden = 0; // di dalam <comment> atau <chord>
    let mut is_song = false;
    loop {
        let event = reader.read_event().ok()?;
        let attr = |e: &quick_xml::events::BytesStart, name: &str| {
            e.attributes().flatten().find(|a| a.key.as_ref() == name).map(|a| a.value.to_string()).unwrap_or_default()
        };
        match &event {
            Event::Start(e) | Event::Empty(e) => {
                let start = matches!(event, Event::Start(_));
                let name = e.local_name().as_ref().to_string();
                match name.as_str() {
                    "song" => is_song = true,
                    "title" | "author" | "verseOrder" if start => {
                        field = name;
                        buf.clear();
                    }
                    "songbook" if song.book.is_none() => {
                        song.book = some(book_code(&attr(e, "name")));
                        song.number = some(attr(e, "entry"));
                    }
                    "verse" if start => {
                        let (key, lang) = (attr(e, "name"), attr(e, "lang"));
                        // Terjemahan bait yang sama (bahasa lain) dilewati.
                        let other = names.iter().any(|(k, l)| *k == key && *l != lang);
                        names.push((key.clone(), lang));
                        let (tag, number) = openlp_tag(&key);
                        verse = (!other).then_some((tag, number, String::new()));
                    }
                    "lines" if start => {
                        in_lines = true;
                        if let Some(v) = verse.as_mut().filter(|v| !v.2.trim().is_empty()) {
                            v.2.push_str("\n\n");
                        }
                    }
                    "br" => {
                        if let Some(v) = verse.as_mut().filter(|_| in_lines) {
                            v.2.push('\n');
                        }
                    }
                    "comment" if start => hidden += 1,
                    _ => {}
                }
            }
            Event::Text(_) | Event::CData(_) | Event::GeneralRef(_) => {
                let t: String = match &event {
                    Event::Text(t) => t.to_string(),
                    Event::CData(t) => t.to_string(),
                    Event::GeneralRef(r) => xml_entity(r).unwrap_or_default(),
                    _ => String::new(),
                };
                if hidden > 0 {
                    continue;
                }
                if in_lines {
                    if let Some(v) = verse.as_mut() {
                        // Ganti baris di XML hanya kerapian file, bukan baris lirik.
                        let mut space = v.2.ends_with(char::is_whitespace);
                        for c in t.chars() {
                            if c.is_whitespace() {
                                if !space {
                                    v.2.push(' ');
                                }
                                space = true;
                            } else {
                                v.2.push(c);
                                space = false;
                            }
                        }
                    }
                } else if !field.is_empty() {
                    buf.push_str(&t);
                }
            }
            Event::End(e) => match e.local_name().as_ref() {
                "title" => {
                    if song.title.is_empty() {
                        song.title = buf.trim().to_string();
                    }
                    field.clear();
                }
                "author" => {
                    if let Some(a) = some(buf.clone()).filter(|a| !authors.contains(a)) {
                        authors.push(a);
                    }
                    field.clear();
                }
                "verseOrder" => {
                    order = buf.trim().to_string();
                    field.clear();
                }
                "comment" => hidden = (hidden - 1).max(0),
                "lines" => in_lines = false,
                "verse" => {
                    if let Some((tag, number, text)) = verse.take() {
                        push_verse(&mut verses, tag, number, text);
                    }
                }
                _ => {}
            },
            Event::Eof => break,
            _ => {}
        }
    }
    if !is_song {
        return None;
    }
    song.author = some(authors.join(", "));
    (song.lyrics, song.sequence) = assemble(verses, &order);
    Some(song)
}

// ---------- Buku nyanyian ----------

/// Nama buku nyanyian → singkatan yang dipakai di RISEN ("Kidung Jemaat" → "KJ").
fn book_code(name: &str) -> String {
    match name.trim().to_lowercase().as_str() {
        "kidung jemaat" => "KJ".into(),
        "pelengkap kidung jemaat" => "PKJ".into(),
        "nyanyikanlah kidung baru" => "NKB".into(),
        "nyanyikanlah nyanyian baru bagi tuhan" => "NNBT".into(),
        "mazmur dan kidung jemaat" => "MKJ".into(),
        _ => name.trim().to_string(),
    }
}

const BOOKS: &[&str] = &["NNBT", "PKJ", "NKB", "NKI", "MKJ", "KPRI", "NR", "DSL", "KJ", "KC", "PKL", "BE"];

/// EasyWorship tidak punya kolom buku, jadi nomor sering ditulis di judul:
/// "KJ 54 Besar Setia-Mu" atau "KJ. 054 - Besar Setia-Mu".
fn with_book_from_title(mut song: ForeignSong) -> ForeignSong {
    if song.book.is_some() && song.number.is_some() {
        return song;
    }
    let title = song.title.trim();
    for book in BOOKS {
        let Some(head) = title.get(..book.len()).filter(|h| h.eq_ignore_ascii_case(book)) else { continue };
        let rest = title[head.len()..].trim_start_matches([' ', '.', '-', ':', '#']);
        let number: String = rest.chars().take_while(char::is_ascii_digit).collect();
        let after = &rest[number.len()..];
        let suffix: String = after.chars().take(1).filter(|c| c.is_ascii_lowercase()).collect();
        let tail = &after[suffix.len()..];
        // Setelah nomor harus ada pemisah, bukan sambungan kata.
        if number.is_empty() || !tail.starts_with([' ', '.', '-', ':', ',', '–']) {
            continue;
        }
        let name = tail.trim_start_matches([' ', '.', '-', ':', ',', '–']).trim();
        if name.is_empty() {
            continue;
        }
        song.book = Some(book.to_string());
        song.number = Some(format!("{}{suffix}", number.trim_start_matches('0')));
        song.title = name.to_string();
        break;
    }
    song
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("presenter-songfile-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    const RTF: &str = r"{\rtf1\ansi\deff0\sdeasyworship2{\fonttbl{\f0 Tahoma;}}{\colortbl ;\red255\green255\blue255;}{\*\generator x;}
\pard\sdfsauto\f0 {\sdlistformat Verse 1\par}
Baris pertama bait satu\par
Kar\'92na kasih\u8217?nya\line baris ketiga\par
\par
Slide kedua bait satu\par
\par
Chorus\par
Ini reff\par
\par
Verse 2\par
Endapan bait dua\par
\par
Chorus\par
Ini reff\par
}";

    #[test]
    fn rtf_to_plain_text() {
        let t = strip_rtf(RTF);
        assert!(t.starts_with("Verse 1\nBaris pertama bait satu\nKar’na kasih’nya\nbaris ketiga\n\nSlide kedua"), "{t}");
        assert!(!t.contains("Tahoma") && !t.contains("generator"));
        assert_eq!(strip_rtf(r"{\rtf1 \u-10179?\u-8704?\{x\}}"), "😀{x}");
        assert_eq!(strip_rtf("biasa\r\nsaja"), "biasa\nsaja");
        // RTF terpotong tidak membuat panik.
        for n in 0..RTF.len() {
            if RTF.is_char_boundary(n) {
                strip_rtf(&RTF[..n]);
            }
        }
    }

    #[test]
    fn easyworship_sections_and_repeats() {
        let (lyrics, sequence) = easyworship_lyrics(RTF);
        assert_eq!(
            lyrics,
            "[V1]\nBaris pertama bait satu\nKar’na kasih’nya\nbaris ketiga\n\nSlide kedua bait satu\n\n[C]\nIni reff\n\n[V2]\nEndapan bait dua"
        );
        assert_eq!(sequence.as_deref(), Some("V1 C V2 C"));
        // Tanpa nama bagian: paragraf tetap menjadi slide, tanpa penanda.
        assert_eq!(easyworship_lyrics("satu\ndua\n\ntiga"), ("satu\ndua\n\ntiga".into(), None));
    }

    #[test]
    fn part_headers_are_not_confused_with_lyrics() {
        assert_eq!(part_header("Verse 2"), Some(("V", "2".into())));
        assert_eq!(part_header("CHORUS (x2)"), Some(("C", "".into())));
        assert_eq!(part_header("Pre-Chorus:"), Some(("P", "".into())));
        assert_eq!(part_header("Bait 1"), Some(("V", "1".into())));
        assert_eq!(part_header("Reff x2"), Some(("C", "".into())));
        assert_eq!(part_header("Endless love that never dies"), None);
        assert_eq!(part_header("Referensi kasih"), None);
        assert_eq!(part_header("Bridge over troubled water"), None);
        assert_eq!(part_header("Ayat-ayat-Nya"), None);
    }

    #[test]
    fn same_tag_with_different_text_gets_a_new_number() {
        let (lyrics, seq) = easyworship_lyrics("Verse\nsatu\n\nVerse\ndua\n\nChorus\nreff");
        assert_eq!(lyrics, "[V1]\nsatu\n\n[V2]\ndua\n\n[C]\nreff");
        assert_eq!(seq, None);
    }

    #[test]
    fn reads_easyworship_databases() {
        let dir = temp_dir("ew6");
        let songs = Connection::open(dir.join("Songs.db")).unwrap();
        songs.create_collation("UTF8_U_CI", |a: &str, b: &str| a.cmp(b)).unwrap();
        songs
            .execute_batch(
                "CREATE TABLE song (song_item_uid TEXT, title TEXT COLLATE UTF8_U_CI, author TEXT COLLATE UTF8_U_CI, vendor_id INTEGER);
                 CREATE INDEX song_title ON song (title);
                 INSERT INTO song VALUES ('a', 'KJ 054 - Lagu Uji', 'Penulis', 0), ('b', 'Tanpa Lirik', NULL, 0);",
            )
            .unwrap();
        let words = Connection::open(dir.join("SongWords.db")).unwrap();
        words.execute_batch("CREATE TABLE word (song_id INTEGER, words TEXT)").unwrap();
        words.execute("INSERT INTO word VALUES (1, ?1)", [RTF]).unwrap();
        drop((songs, words));

        let lib = read(&[dir.join("Songs.db")]).unwrap();
        assert_eq!((lib.app.as_str(), lib.songs.len(), lib.empty), ("EasyWorship", 1, 1));
        let s = &lib.songs[0];
        assert_eq!((s.title.as_str(), s.book.as_deref(), s.number.as_deref()), ("Lagu Uji", Some("KJ"), Some("54")));
        assert_eq!(s.author.as_deref(), Some("Penulis"));
        // Memilih SongWords.db pun tetap menemukan pasangannya.
        assert_eq!(read(&[dir.join("SongWords.db")]).unwrap(), lib);
        std::fs::remove_file(dir.join("SongWords.db")).unwrap();
        assert!(read(&[dir.join("Songs.db")]).unwrap_err().to_string().contains("SongWords.db"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn reads_openlp_database() {
        let dir = temp_dir("openlp");
        let file = dir.join("songs.sqlite");
        let c = Connection::open(&file).unwrap();
        c.execute_batch(
            "CREATE TABLE songs (id INTEGER PRIMARY KEY, title TEXT, lyrics TEXT, verse_order TEXT);
             CREATE TABLE authors (id INTEGER PRIMARY KEY, display_name TEXT);
             CREATE TABLE authors_songs (author_id INTEGER, song_id INTEGER, author_type TEXT);
             CREATE TABLE song_books (id INTEGER PRIMARY KEY, name TEXT);
             CREATE TABLE songs_songbooks (songbook_id INTEGER, song_id INTEGER, entry TEXT);
             INSERT INTO authors VALUES (1, 'Penulis A'), (2, 'Penulis B');
             INSERT INTO authors_songs VALUES (1, 1, 'words'), (1, 1, 'music'), (2, 1, '');
             INSERT INTO song_books VALUES (1, 'Kidung Jemaat');
             INSERT INTO songs_songbooks VALUES (1, 1, '12');",
        )
        .unwrap();
        c.execute(
            "INSERT INTO songs VALUES (1, 'Lagu Uji', ?1, 'v1 c1 v2 c1')",
            ["<?xml version='1.0' encoding='UTF-8'?>\n<song version=\"1.0\"><lyrics><verse type=\"v\" label=\"1\"><![CDATA[{b}Satu{/b}\ndua]]></verse><verse type=\"v\" label=\"2\"><![CDATA[Tiga\n[---]\nempat]]></verse><verse type=\"c\" label=\"1\"><![CDATA[Reff & lagi]]></verse></lyrics></song>"],
        )
        .unwrap();
        drop(c);
        let lib = read(&[file]).unwrap();
        assert_eq!(lib.app, "OpenLP");
        assert_eq!(
            lib.songs,
            vec![ForeignSong {
                title: "Lagu Uji".into(),
                book: Some("KJ".into()),
                number: Some("12".into()),
                author: Some("Penulis A, Penulis B".into()),
                lyrics: "[V1]\nSatu\ndua\n\n[V2]\nTiga\n\nempat\n\n[C]\nReff & lagi".into(),
                sequence: Some("V1 C V2 C".into()),
            }]
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn reads_openlyrics() {
        let s = parse_openlyrics(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.8">
  <properties><titles><title>Lagu &amp; Uji</title><title>Judul lain</title></titles>
  <verseOrder>v1 c v1</verseOrder><authors><author type="words">Penulis</author></authors>
  <songbooks><songbook name="NKB" entry="7"/></songbooks></properties>
  <lyrics>
    <verse name="v1"><lines><chord name="D"/>Baris satu<br/>baris <tag name="b">dua</tag>
       sambung<comment>catatan</comment></lines><lines>slide dua</lines></verse>
    <verse name="v1" lang="en"><lines>Line one</lines></verse>
    <verse name="c"><lines>Reff</lines></verse>
  </lyrics>
</song>"#,
        )
        .unwrap();
        assert_eq!(s.title, "Lagu & Uji");
        assert_eq!((s.book.as_deref(), s.number.as_deref()), (Some("NKB"), Some("7")));
        assert_eq!(s.lyrics, "[V1]\nBaris satu\nbaris dua sambung\n\nslide dua\n\n[C]\nReff");
        assert_eq!(s.sequence.as_deref(), Some("V1 C V1"));
        assert!(parse_openlyrics("<html><body>x</body></html>").is_none());
    }

    /// Database Paradox kecil seperti Songs.DB/Songs.MB EasyWorship 2009.
    fn paradox(title: &str, rtf: &str) -> (Vec<u8>, Vec<u8>) {
        let fields: [(&str, u8, u8); 3] = [("Title", 1, 50), ("Author", 1, 20), ("Words", 0x0c, 20)];
        let record = 90usize;
        let mut db = vec![0u8; 0x800];
        db[0..2].copy_from_slice(&(record as u16).to_le_bytes());
        db[2..4].copy_from_slice(&0x800u16.to_le_bytes());
        db[5] = 2;
        db[14..16].copy_from_slice(&1u16.to_le_bytes());
        db[33..35].copy_from_slice(&3u16.to_le_bytes());
        for (i, (_, kind, len)) in fields.iter().enumerate() {
            db[120 + i * 2] = *kind;
            db[121 + i * 2] = *len;
        }
        let mut at = 120 + 6 + 4 + 12 + 261;
        for (name, ..) in fields {
            db[at..at + name.len()].copy_from_slice(name.as_bytes());
            at += name.len() + 1;
        }
        let mut block = vec![0u8; 2048];
        block[6..6 + title.len()].copy_from_slice(title.as_bytes());
        let pointer = 6 + 70 + 10;
        block[pointer..pointer + 4].copy_from_slice(&(0x1000u32 | 0xff).to_le_bytes());
        block[pointer + 4..pointer + 8].copy_from_slice(&(rtf.len() as u32).to_le_bytes());
        db.extend(block);
        let mut mb = vec![0u8; 0x1000];
        mb.push(2);
        mb.extend([0u8; 8]);
        mb.extend(rtf.as_bytes());
        (db, mb)
    }

    #[test]
    fn reads_old_easyworship_paradox() {
        let (db, mb) = paradox("Lagu Lama", RTF);
        let songs = read_paradox(&db, &mb).unwrap();
        assert_eq!(songs.len(), 1);
        assert_eq!(songs[0].title, "Lagu Lama");
        assert_eq!(songs[0].sequence.as_deref(), Some("V1 C V2 C"));
        // File terpotong atau rusak ditolak atau dibaca sebagian, tidak pernah panik.
        for n in (0..db.len()).step_by(37) {
            let _ = parse_paradox(&db[..n], &mb);
        }
        let _ = parse_paradox(&db, &mb[..0x1005]);
        assert!(read_paradox(b"bukan database", b"").is_err());

        let dir = temp_dir("paradox");
        std::fs::write(dir.join("Songs.DB"), &db).unwrap();
        assert!(read(&[dir.join("Songs.DB")]).unwrap_err().to_string().contains("Songs.MB"));
        std::fs::write(dir.join("Songs.MB"), &mb).unwrap();
        assert_eq!(read(&[dir.join("Songs.DB")]).unwrap().songs.len(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn book_number_from_title() {
        let t = |title: &str| {
            let s = with_book_from_title(ForeignSong { title: title.into(), ..Default::default() });
            (s.book.unwrap_or_default(), s.number.unwrap_or_default(), s.title)
        };
        assert_eq!(t("KJ 54 Besar Setia-Mu"), ("KJ".into(), "54".into(), "Besar Setia-Mu".into()));
        assert_eq!(t("nnbt. 007: Judul"), ("NNBT".into(), "7".into(), "Judul".into()));
        assert_eq!(t("PKJ 12a - Judul"), ("PKJ".into(), "12a".into(), "Judul".into()));
        assert_eq!(t("Be Still"), ("".into(), "".into(), "Be Still".into()));
        assert_eq!(t("KJ 54"), ("".into(), "".into(), "KJ 54".into()));
    }
}
