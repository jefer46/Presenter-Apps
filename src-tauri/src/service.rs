//! Susunan ibadah: daftar urut butir (lagu, teks liturgi, bacaan Alkitab).

use std::collections::{BTreeMap, HashSet};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::db::{self, Song};
use crate::error::{Error, Result};
use crate::layer::{layers_from_json, layers_to_json, SlideLayer, SlideLayers};
use crate::live::{hex_color, SlideStyle};

/// Latar khusus satu slide (atau sampul/penutup): latar tema, warna polos, atau foto/video.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum SlideBackground {
    Theme,
    Color {
        color: String,
    },
    Media {
        #[serde(rename = "mediaId")]
        media_id: i64,
    },
}

impl SlideBackground {
    fn normalized(self) -> Option<SlideBackground> {
        match self {
            SlideBackground::Color { color } => hex_color(Some(color)).map(|color| SlideBackground::Color { color }),
            SlideBackground::Media { media_id } if media_id > 0 => Some(SlideBackground::Media { media_id }),
            SlideBackground::Media { .. } => None,
            SlideBackground::Theme => Some(SlideBackground::Theme),
        }
    }

    fn from_json(value: Option<String>) -> Option<SlideBackground> {
        value.and_then(|v| serde_json::from_str::<SlideBackground>(&v).ok()).and_then(SlideBackground::normalized)
    }

    fn to_json(value: Option<SlideBackground>) -> Option<String> {
        value.and_then(SlideBackground::normalized).and_then(|b| serde_json::to_string(&b).ok())
    }
}

/// Latar per slide sebuah butir: nomor slide (mulai 0) → latar.
pub type SlideBackgrounds = BTreeMap<u32, SlideBackground>;

const MAX_SLIDE_BACKGROUNDS: usize = 500;

fn slide_backgrounds_from_json(value: Option<String>) -> Option<SlideBackgrounds> {
    let map = value.and_then(|v| serde_json::from_str::<BTreeMap<u32, serde_json::Value>>(&v).ok())?;
    let clean: SlideBackgrounds = map
        .into_iter()
        .filter_map(|(k, v)| serde_json::from_value::<SlideBackground>(v).ok().and_then(SlideBackground::normalized).map(|b| (k, b)))
        .collect();
    (!clean.is_empty()).then_some(clean)
}

fn slide_backgrounds_to_json(value: Option<SlideBackgrounds>) -> Option<String> {
    let clean: SlideBackgrounds = value?
        .into_iter()
        .take(MAX_SLIDE_BACKGROUNDS)
        .filter_map(|(k, b)| b.normalized().map(|b| (k, b)))
        .collect();
    if clean.is_empty() {
        None
    } else {
        serde_json::to_string(&clean).ok()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ItemKind {
    Song,
    Text,
    Bible,
    /// Warta Jemaat: isi butir = JSON isian warta.
    Warta,
    /// Foto/video ditayangkan utuh: `background_id` = media, isi butir = JSON pilihan putar.
    Media,
}

impl ItemKind {
    fn as_str(self) -> &'static str {
        match self {
            ItemKind::Song => "song",
            ItemKind::Text => "text",
            ItemKind::Bible => "bible",
            ItemKind::Warta => "warta",
            ItemKind::Media => "media",
        }
    }

    fn parse(s: &str) -> rusqlite::Result<Self> {
        match s {
            "song" => Ok(ItemKind::Song),
            "text" => Ok(ItemKind::Text),
            "bible" => Ok(ItemKind::Bible),
            "warta" => Ok(ItemKind::Warta),
            "media" => Ok(ItemKind::Media),
            other => Err(rusqlite::Error::InvalidColumnType(0, other.into(), rusqlite::types::Type::Text)),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceSummary {
    pub id: i64,
    pub title: String,
    pub date: Option<String>,
    pub item_count: i64,
    /// Nama file asal bila ibadah dibuat dari impor Word/PowerPoint.
    pub source: Option<String>,
    /// Waktu dibuat (UTC, `YYYY-MM-DD HH:MM:SS`).
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceItem {
    pub id: i64,
    pub kind: ItemKind,
    pub title: String,
    pub subtitle: Option<String>,
    pub body: String,
    pub song_id: Option<i64>,
    pub sequence: Option<String>,
    /// Foto/video latar khusus butir ini; `None` = ikut latar ibadah.
    pub background_id: Option<i64>,
    /// Lagu dari pustaka (bila tertaut), agar frontend tidak perlu memanggil lagi.
    pub song: Option<Song>,
    /// Huruf/ukuran/warna khusus butir ini; `None` = ikut tema dan pengaturan.
    pub style: Option<SlideStyle>,
    /// Latar khusus slide tertentu (nomor slide mulai 0).
    pub slide_backgrounds: Option<SlideBackgrounds>,
    /// Lapisan bebas (kotak teks, gambar, bentuk) per slide.
    pub slide_layers: Option<SlideLayers>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Service {
    pub id: i64,
    pub title: String,
    pub date: Option<String>,
    /// Id tema tampilan (lihat `src/lib/themes.ts`); `None` = tema bawaan operator.
    pub theme: Option<String>,
    /// Teks slide sampul; `None` = dibuat otomatis dari judul dan tanggal.
    pub cover_text: Option<String>,
    /// Teks slide penutup; `None` = teks penutup bawaan.
    pub closing_text: Option<String>,
    /// Teks kecil di bawah sampul; `None` = tanggal ibadah, `""` = tidak ditampilkan.
    pub cover_caption: Option<String>,
    /// Foto/video latar untuk seluruh ibadah; `None` = latar tema.
    pub background_id: Option<i64>,
    pub cover_style: Option<SlideStyle>,
    pub closing_style: Option<SlideStyle>,
    /// Latar khusus sampul dan penutup; `None` = ikut latar ibadah.
    pub cover_background: Option<SlideBackground>,
    pub closing_background: Option<SlideBackground>,
    /// Lapisan bebas sampul dan penutup.
    pub cover_layer: Option<SlideLayer>,
    pub closing_layer: Option<SlideLayer>,
    /// Nama file asal bila ibadah dibuat dari impor Word/PowerPoint.
    pub source: Option<String>,
    /// Waktu dibuat (UTC), agar urungkan-hapus mengembalikan waktu aslinya.
    pub created_at: String,
    pub items: Vec<ServiceItem>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceItemInput {
    pub id: Option<i64>,
    pub kind: ItemKind,
    #[serde(default)]
    pub title: String,
    pub subtitle: Option<String>,
    #[serde(default)]
    pub body: String,
    pub song_id: Option<i64>,
    pub sequence: Option<String>,
    #[serde(default)]
    pub background_id: Option<i64>,
    #[serde(default)]
    pub style: Option<SlideStyle>,
    #[serde(default)]
    pub slide_backgrounds: Option<SlideBackgrounds>,
    #[serde(default)]
    pub slide_layers: Option<SlideLayers>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceInput {
    pub id: Option<i64>,
    pub title: String,
    pub date: Option<String>,
    #[serde(default)]
    pub theme: Option<String>,
    #[serde(default)]
    pub cover_text: Option<String>,
    #[serde(default)]
    pub closing_text: Option<String>,
    #[serde(default)]
    pub cover_caption: Option<String>,
    #[serde(default)]
    pub background_id: Option<i64>,
    #[serde(default)]
    pub cover_style: Option<SlideStyle>,
    #[serde(default)]
    pub closing_style: Option<SlideStyle>,
    #[serde(default)]
    pub cover_background: Option<SlideBackground>,
    #[serde(default)]
    pub closing_background: Option<SlideBackground>,
    #[serde(default)]
    pub cover_layer: Option<SlideLayer>,
    #[serde(default)]
    pub closing_layer: Option<SlideLayer>,
    /// Nama file asal; `None` saat menyimpan ulang mempertahankan nilai lama.
    #[serde(default)]
    pub source: Option<String>,
    /// Hanya dipakai saat memulihkan ibadah yang dihapus.
    #[serde(default)]
    pub created_at: Option<String>,
    pub items: Vec<ServiceItemInput>,
}

/// Batas wajar agar data rusak tidak membuat layar operator macet.
const MAX_ITEMS: usize = 500;

fn blank_to_none(value: Option<String>) -> Option<String> {
    value.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

/// Teks slide (sampul/penutup): baris kosong di awal dan akhir dibuang.
fn slide_text(value: Option<String>) -> Option<String> {
    blank_to_none(value.map(|s| s.replace("\r\n", "\n")))
}

fn valid_theme(theme: &str) -> bool {
    !theme.is_empty() && theme.len() <= 32 && theme.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

pub fn list(conn: &Connection) -> Result<Vec<ServiceSummary>> {
    let mut stmt = conn.prepare_cached(
        "SELECT s.id, s.title, s.date, COUNT(i.id), s.source, s.created_at
         FROM services s LEFT JOIN service_items i ON i.service_id = s.id
         GROUP BY s.id
         ORDER BY s.date IS NULL, s.date DESC, s.updated_at DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(ServiceSummary {
            id: r.get(0)?,
            title: r.get(1)?,
            date: r.get(2)?,
            item_count: r.get(3)?,
            source: r.get(4)?,
            created_at: r.get(5)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn get(conn: &Connection, id: i64) -> Result<Option<Service>> {
    let head = conn
        .query_row(
            "SELECT id, title, date, theme, cover_text, closing_text, background_id, cover_style, closing_style, source, created_at,
                    cover_background, closing_background, cover_layer, closing_layer, cover_caption
             FROM services WHERE id = ?1",
            params![id],
            |r| {
                Ok(Service {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    date: r.get(2)?,
                    theme: r.get(3)?,
                    cover_text: r.get(4)?,
                    closing_text: r.get(5)?,
                    background_id: r.get(6)?,
                    cover_style: SlideStyle::from_json(r.get(7)?),
                    closing_style: SlideStyle::from_json(r.get(8)?),
                    source: r.get(9)?,
                    created_at: r.get(10)?,
                    cover_background: SlideBackground::from_json(r.get(11)?),
                    closing_background: SlideBackground::from_json(r.get(12)?),
                    cover_layer: SlideLayer::from_json(r.get(13)?),
                    closing_layer: SlideLayer::from_json(r.get(14)?),
                    cover_caption: r.get(15)?,
                    items: Vec::new(),
                })
            },
        )
        .optional()?;
    let Some(mut service) = head else { return Ok(None) };
    let id = service.id;

    let mut stmt = conn.prepare_cached(
        "SELECT id, kind, title, subtitle, body, song_id, sequence, background_id, style, slide_backgrounds, slide_layers
         FROM service_items WHERE service_id = ?1 ORDER BY position, id",
    )?;
    let rows = stmt.query_map(params![id], |r| {
        Ok(ServiceItem {
            id: r.get(0)?,
            kind: ItemKind::parse(&r.get::<_, String>(1)?)?,
            title: r.get(2)?,
            subtitle: r.get(3)?,
            body: r.get(4)?,
            song_id: r.get(5)?,
            sequence: r.get(6)?,
            background_id: r.get(7)?,
            song: None,
            style: SlideStyle::from_json(r.get(8)?),
            slide_backgrounds: slide_backgrounds_from_json(r.get(9)?),
            slide_layers: layers_from_json(r.get(10)?),
        })
    })?;
    let mut items = rows.collect::<rusqlite::Result<Vec<_>>>()?;
    for item in &mut items {
        if let Some(song_id) = item.song_id {
            item.song = db::get_song(conn, song_id)?;
        }
    }
    service.items = items;
    Ok(Some(service))
}

/// Menyimpan seluruh susunan ibadah dalam satu transaksi. Butir yang punya
/// `id` diperbarui (id tetap, agar slide yang sedang live tetap dikenali),
/// butir baru ditambahkan, dan butir yang tidak dikirim lagi dihapus.
pub fn save(conn: &mut Connection, input: ServiceInput) -> Result<Service> {
    let title = input.title.trim().to_string();
    if title.is_empty() {
        return Err(Error::Invalid("Nama ibadah wajib diisi".into()));
    }
    if input.items.len() > MAX_ITEMS {
        return Err(Error::Invalid(format!("Maksimal {MAX_ITEMS} butir per ibadah")));
    }
    let date = blank_to_none(input.date);
    let theme = blank_to_none(input.theme);
    if let Some(theme) = &theme {
        if !valid_theme(theme) {
            return Err(Error::Invalid(format!("Id tema tidak valid: {theme}")));
        }
    }
    let cover_text = slide_text(input.cover_text);
    let closing_text = slide_text(input.closing_text);
    let cover_caption = input.cover_caption.map(|s| s.trim().chars().take(200).collect::<String>());
    let cover_style = SlideStyle::to_json(&input.cover_style.and_then(SlideStyle::normalized));
    let closing_style = SlideStyle::to_json(&input.closing_style.and_then(SlideStyle::normalized));
    let cover_background = SlideBackground::to_json(input.cover_background);
    let closing_background = SlideBackground::to_json(input.closing_background);
    let cover_layer = SlideLayer::to_json(input.cover_layer);
    let closing_layer = SlideLayer::to_json(input.closing_layer);
    let source = blank_to_none(input.source).map(|s| s.chars().take(200).collect::<String>());

    let tx = conn.transaction()?;
    let id = match input.id {
        Some(id) => {
            let changed = tx.execute(
                "UPDATE services
                 SET title = ?1, date = ?2, theme = ?3, cover_text = ?4, closing_text = ?5, background_id = ?6,
                     cover_style = ?7, closing_style = ?8, source = COALESCE(?10, source),
                     cover_background = ?11, closing_background = ?12, cover_layer = ?13, closing_layer = ?14,
                     cover_caption = ?15, updated_at = datetime('now')
                 WHERE id = ?9",
                params![
                    title,
                    date,
                    theme,
                    cover_text,
                    closing_text,
                    input.background_id,
                    cover_style,
                    closing_style,
                    id,
                    source,
                    cover_background,
                    closing_background,
                    cover_layer,
                    closing_layer,
                    cover_caption
                ],
            )?;
            if changed == 0 {
                return Err(Error::Invalid(format!("Ibadah #{id} tidak ditemukan")));
            }
            id
        }
        None => {
            tx.execute(
                "INSERT INTO services (title, date, theme, cover_text, closing_text, background_id, cover_style, closing_style, source,
                                       cover_background, closing_background, cover_layer, closing_layer, cover_caption)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
                params![
                    title,
                    date,
                    theme,
                    cover_text,
                    closing_text,
                    input.background_id,
                    cover_style,
                    closing_style,
                    source,
                    cover_background,
                    closing_background,
                    cover_layer,
                    closing_layer,
                    cover_caption
                ],
            )?;
            tx.last_insert_rowid()
        }
    };

    let mut kept = HashSet::new();
    for (position, item) in input.items.into_iter().enumerate() {
        let subtitle = blank_to_none(item.subtitle);
        let sequence = blank_to_none(item.sequence);
        let title = item.title.trim().to_string();
        let body = item.body.replace("\r\n", "\n");
        let style = SlideStyle::to_json(&item.style.and_then(SlideStyle::normalized));
        let slide_backgrounds = slide_backgrounds_to_json(item.slide_backgrounds);
        let slide_layers = layers_to_json(item.slide_layers);
        let updated = match item.id {
            Some(item_id) => tx.execute(
                "UPDATE service_items
                 SET position = ?1, kind = ?2, title = ?3, subtitle = ?4, body = ?5, song_id = ?6, sequence = ?7,
                     background_id = ?8, style = ?11, slide_backgrounds = ?12, slide_layers = ?13
                 WHERE id = ?9 AND service_id = ?10",
                params![
                    position as i64,
                    item.kind.as_str(),
                    title,
                    subtitle,
                    body,
                    item.song_id,
                    sequence,
                    item.background_id,
                    item_id,
                    id,
                    style,
                    slide_backgrounds,
                    slide_layers
                ],
            )? == 1,
            None => false,
        };
        let item_id = if updated {
            item.id.unwrap()
        } else {
            tx.execute(
                "INSERT INTO service_items
                    (service_id, position, kind, title, subtitle, body, song_id, sequence, background_id, style, slide_backgrounds, slide_layers)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                params![
                    id,
                    position as i64,
                    item.kind.as_str(),
                    title,
                    subtitle,
                    body,
                    item.song_id,
                    sequence,
                    item.background_id,
                    style,
                    slide_backgrounds,
                    slide_layers
                ],
            )?;
            tx.last_insert_rowid()
        };
        kept.insert(item_id);
    }

    let existing: Vec<i64> = tx
        .prepare("SELECT id FROM service_items WHERE service_id = ?1")?
        .query_map(params![id], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    for old in existing.into_iter().filter(|old| !kept.contains(old)) {
        tx.execute("DELETE FROM service_items WHERE id = ?1", params![old])?;
    }
    tx.commit()?;

    get(conn, id)?.ok_or_else(|| Error::Invalid(format!("Ibadah #{id} tidak ditemukan")))
}

/// Mengembalikan ibadah yang dihapus (urungkan), dengan id lamanya bila masih bebas
/// sehingga tab dan riwayat tetap merujuk ke ibadah yang sama.
pub fn restore(conn: &mut Connection, mut input: ServiceInput) -> Result<Service> {
    if input.title.trim().is_empty() {
        return Err(Error::Invalid("Nama ibadah wajib diisi".into()));
    }
    if let Some(id) = input.id {
        let taken: bool = conn.query_row("SELECT EXISTS(SELECT 1 FROM services WHERE id = ?1)", params![id], |r| r.get(0))?;
        if taken {
            input.id = None;
        } else {
            let created = input.created_at.as_deref().filter(|c| c.len() == 19);
            conn.execute(
                "INSERT INTO services (id, title, created_at) VALUES (?1, ?2, COALESCE(?3, datetime('now')))",
                params![id, input.title.trim(), created],
            )?;
        }
    }
    save(conn, input)
}

pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    conn.execute("DELETE FROM services WHERE id = ?1", params![id])?;
    Ok(())
}

/// Menyalin ibadah (mis. tata ibadah minggu lalu) dengan nama dan tanggal baru.
pub fn duplicate(conn: &mut Connection, id: i64, title: String, date: Option<String>) -> Result<Service> {
    let source = get(conn, id)?.ok_or_else(|| Error::Invalid(format!("Ibadah #{id} tidak ditemukan")))?;
    let items = source
        .items
        .into_iter()
        .map(|i| ServiceItemInput {
            id: None,
            kind: i.kind,
            title: i.title,
            subtitle: i.subtitle,
            body: i.body,
            song_id: i.song_id,
            sequence: i.sequence,
            background_id: i.background_id,
            style: i.style,
            slide_backgrounds: i.slide_backgrounds,
            slide_layers: i.slide_layers,
        })
        .collect();
    save(
        conn,
        ServiceInput {
            id: None,
            title,
            date,
            theme: source.theme,
            // Sampul otomatis mengikuti judul/tanggal baru; teks buatan sendiri disalin.
            cover_text: source.cover_text,
            closing_text: source.closing_text,
            cover_caption: source.cover_caption,
            background_id: source.background_id,
            cover_style: source.cover_style,
            closing_style: source.closing_style,
            cover_background: source.cover_background,
            closing_background: source.closing_background,
            cover_layer: source.cover_layer,
            closing_layer: source.closing_layer,
            // Salinan dibuat di aplikasi, bukan hasil impor.
            source: None,
            created_at: None,
            items,
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{open_in_memory, save_song, SongInput};

    fn item(kind: ItemKind, title: &str) -> ServiceItemInput {
        ServiceItemInput {
            id: None,
            kind,
            title: title.into(),
            subtitle: None,
            body: String::new(),
            song_id: None,
            sequence: None,
            background_id: None,
            style: None,
            slide_backgrounds: None,
            slide_layers: None,
        }
    }

    fn input(items: Vec<ServiceItemInput>) -> ServiceInput {
        ServiceInput {
            id: None,
            title: "Ibadah Minggu".into(),
            date: Some("2026-08-02".into()),
            theme: None,
            cover_text: None,
            closing_text: None,
            cover_caption: None,
            background_id: None,
            cover_style: None,
            closing_style: None,
            cover_background: None,
            closing_background: None,
            cover_layer: None,
            closing_layer: None,
            source: None,
            created_at: None,
            items,
        }
    }

    #[test]
    fn import_source_is_listed_kept_on_resave_and_not_copied() {
        let mut conn = open_in_memory().unwrap();
        let imported =
            save(&mut conn, ServiceInput { source: Some("Tata Ibadah.docx".into()), ..input(vec![item(ItemKind::Text, "A")]) })
                .unwrap();
        assert_eq!(imported.source.as_deref(), Some("Tata Ibadah.docx"));
        // Menyimpan ulang tanpa asal (mis. dari editor) tidak menghapus asalnya.
        let resaved = save(&mut conn, ServiceInput { id: Some(imported.id), ..input(vec![]) }).unwrap();
        assert_eq!(resaved.source.as_deref(), Some("Tata Ibadah.docx"));
        let copy = duplicate(&mut conn, imported.id, "Salinan".into(), None).unwrap();
        assert_eq!(copy.source, None);

        let listed = list(&conn).unwrap();
        let row = listed.iter().find(|s| s.id == imported.id).unwrap();
        assert_eq!(row.source.as_deref(), Some("Tata Ibadah.docx"));
        assert_eq!(row.created_at.len(), 19);
        assert_eq!(listed.iter().find(|s| s.id == copy.id).unwrap().source, None);
    }

    #[test]
    fn item_and_cover_styles_are_saved_and_duplicated() {
        let mut conn = open_in_memory().unwrap();
        let styled = SlideStyle { font: Some("Lora".into()), size: Some(1.3), color: Some("#ffcc00".into()), background: None, ..Default::default() };
        let mut text = item(ItemKind::Text, "Votum");
        text.style = Some(styled.clone());
        let saved = save(
            &mut conn,
            ServiceInput {
                cover_style: Some(SlideStyle { size: Some(0.8), ..Default::default() }),
                closing_style: Some(SlideStyle { color: Some("nope".into()), ..Default::default() }),
                ..input(vec![text, item(ItemKind::Text, "Salam")])
            },
        )
        .unwrap();
        assert_eq!(saved.items[0].style, Some(styled.clone()));
        assert_eq!(saved.items[1].style, None);
        assert_eq!(saved.cover_style.as_ref().and_then(|s| s.size), Some(0.8));
        assert_eq!(saved.closing_style, None);
        let copy = duplicate(&mut conn, saved.id, "Salinan".into(), None).unwrap();
        assert_eq!(copy.items[0].style, Some(styled));
        assert_eq!(copy.cover_style, saved.cover_style);
    }

    #[test]
    fn slide_layers_are_saved_and_duplicated() {
        let mut conn = open_in_memory().unwrap();
        let layer: SlideLayer = serde_json::from_str(
            r#"{"hideText":true,"elements":[{"id":"t1","kind":"text","x":5,"y":5,"w":40,"h":20,"text":"Halo","size":9},
                {"id":"m1","kind":"media","x":50,"y":50,"w":30,"h":30,"mediaId":4,"media":{"kind":"image","src":"x"}}]}"#,
        )
        .unwrap();
        let mut text = item(ItemKind::Text, "Votum");
        text.slide_layers = Some(SlideLayers::from([(1, layer.clone())]));
        let saved = save(&mut conn, ServiceInput { cover_layer: Some(layer), ..input(vec![text]) }).unwrap();
        let got = &saved.items[0].slide_layers.as_ref().unwrap()[&1];
        assert!(got.hide_text);
        assert_eq!(got.elements.len(), 2);
        assert_eq!(got.elements[1].media_id, Some(4));
        assert!(got.elements[1].media.is_none());
        assert!(saved.cover_layer.is_some());
        assert!(saved.closing_layer.is_none());
        let copy = duplicate(&mut conn, saved.id, "Salinan".into(), None).unwrap();
        assert_eq!(copy.items[0].slide_layers, saved.items[0].slide_layers);
        assert_eq!(copy.cover_layer, saved.cover_layer);
    }

    #[test]
    fn slide_backgrounds_are_saved_cleaned_and_duplicated() {
        let mut conn = open_in_memory().unwrap();
        let mut text = item(ItemKind::Text, "Votum");
        let mut map = SlideBackgrounds::new();
        map.insert(0, SlideBackground::Color { color: "#AA0000".into() });
        map.insert(2, SlideBackground::Media { media_id: 7 });
        map.insert(3, SlideBackground::Color { color: "red".into() });
        map.insert(4, SlideBackground::Theme);
        text.slide_backgrounds = Some(map);
        let saved = save(
            &mut conn,
            ServiceInput {
                cover_background: Some(SlideBackground::Media { media_id: 3 }),
                closing_background: Some(SlideBackground::Media { media_id: 0 }),
                ..input(vec![text, item(ItemKind::Text, "Salam")])
            },
        )
        .unwrap();
        let got = saved.items[0].slide_backgrounds.clone().unwrap();
        assert_eq!(got.len(), 3);
        assert_eq!(got[&0], SlideBackground::Color { color: "#aa0000".into() });
        assert_eq!(got[&2], SlideBackground::Media { media_id: 7 });
        assert_eq!(got[&4], SlideBackground::Theme);
        assert_eq!(saved.items[1].slide_backgrounds, None);
        assert_eq!(saved.cover_background, Some(SlideBackground::Media { media_id: 3 }));
        assert_eq!(saved.closing_background, None);
        let copy = duplicate(&mut conn, saved.id, "Salinan".into(), None).unwrap();
        assert_eq!(copy.items[0].slide_backgrounds, saved.items[0].slide_backgrounds);
        assert_eq!(copy.cover_background, saved.cover_background);
        // Bentuk JSON yang dipakai antarmuka.
        assert_eq!(
            serde_json::to_string(&SlideBackground::Media { media_id: 5 }).unwrap(),
            r#"{"kind":"media","mediaId":5}"#
        );
    }

    #[test]
    fn save_reorder_keeps_ids_and_removes_missing() {
        let mut conn = open_in_memory().unwrap();
        let created = save(&mut conn, input(vec![item(ItemKind::Text, "A"), item(ItemKind::Text, "B"), item(ItemKind::Bible, "C")])).unwrap();
        let ids: Vec<i64> = created.items.iter().map(|i| i.id).collect();

        // Tukar urutan A dan C, hapus B, tambah D.
        let mut c = item(ItemKind::Bible, "C");
        c.id = Some(ids[2]);
        let mut a = item(ItemKind::Text, "A");
        a.id = Some(ids[0]);
        let updated = save(
            &mut conn,
            ServiceInput { id: Some(created.id), ..input(vec![c, a, item(ItemKind::Song, "D")]) },
        )
        .unwrap();
        let titles: Vec<&str> = updated.items.iter().map(|i| i.title.as_str()).collect();
        assert_eq!(titles, ["C", "A", "D"]);
        assert_eq!(updated.items[0].id, ids[2]);
        assert_eq!(updated.items[1].id, ids[0]);
        assert_eq!(list(&conn).unwrap()[0].item_count, 3);
    }

    #[test]
    fn restore_brings_back_a_deleted_service_with_its_id_and_song_links() {
        let mut conn = open_in_memory().unwrap();
        let song = save_song(&conn, SongInput { title: "Lagu".into(), lyrics: "[V1]\nx".into(), ..Default::default() }).unwrap();
        let mut s = item(ItemKind::Song, "Lagu");
        s.song_id = Some(song.id);
        let service = save(&mut conn, input(vec![item(ItemKind::Text, "A"), s])).unwrap();

        // Hapus ibadah, lalu urungkan: id dan isi kembali.
        let snapshot = ServiceInput {
            id: Some(service.id),
            items: service
                .items
                .iter()
                .map(|i| ServiceItemInput { id: Some(i.id), song_id: i.song_id, ..item(i.kind, &i.title) })
                .collect(),
            source: Some("Tata Ibadah.docx".into()),
            created_at: Some("2026-01-04 08:30:00".into()),
            ..input(vec![])
        };
        delete(&conn, service.id).unwrap();
        let back = restore(&mut conn, snapshot.clone()).unwrap();
        assert_eq!(back.id, service.id);
        assert_eq!(back.created_at, "2026-01-04 08:30:00");
        assert_eq!(back.source.as_deref(), Some("Tata Ibadah.docx"));
        assert_eq!(back.items.iter().map(|i| i.title.as_str()).collect::<Vec<_>>(), ["A", "Lagu"]);
        assert_eq!(back.items[1].song.as_ref().unwrap().id, song.id);

        // Id sudah dipakai ibadah lain: dipulihkan dengan id baru.
        let other = restore(&mut conn, snapshot).unwrap();
        assert_ne!(other.id, service.id);
        assert_eq!(list(&conn).unwrap().len(), 2);
    }

    #[test]
    fn restore_song_relinks_service_items() {
        let mut conn = open_in_memory().unwrap();
        let song = save_song(&conn, SongInput { title: "Lagu".into(), lyrics: "[V1]\nx".into(), ..Default::default() }).unwrap();
        let mut s = item(ItemKind::Song, "Lagu");
        s.song_id = Some(song.id);
        let service = save(&mut conn, input(vec![s])).unwrap();

        let linked = db::delete_song(&conn, song.id).unwrap();
        assert_eq!(linked, vec![service.items[0].id]);
        let back = db::restore_song(
            &mut conn,
            SongInput { id: Some(song.id), title: "Lagu".into(), lyrics: "[V1]\nx".into(), ..Default::default() },
            &linked,
        )
        .unwrap();
        assert_eq!(back.id, song.id);
        assert_eq!(get(&conn, service.id).unwrap().unwrap().items[0].song_id, Some(song.id));
    }

    #[test]
    fn linked_song_is_included_and_survives_song_deletion() {
        let mut conn = open_in_memory().unwrap();
        let song = save_song(&conn, SongInput { title: "Lagu".into(), lyrics: "[V1]\nx".into(), ..Default::default() }).unwrap();
        let mut s = item(ItemKind::Song, "Lagu");
        s.song_id = Some(song.id);
        let service = save(&mut conn, input(vec![s])).unwrap();
        assert_eq!(service.items[0].song.as_ref().unwrap().id, song.id);

        db::delete_song(&conn, song.id).unwrap();
        let after = get(&conn, service.id).unwrap().unwrap();
        assert_eq!(after.items[0].song_id, None);
        assert!(after.items[0].song.is_none());
    }

    #[test]
    fn duplicate_and_cascade_delete() {
        let mut conn = open_in_memory().unwrap();
        let service = save(&mut conn, input(vec![item(ItemKind::Text, "A")])).unwrap();
        let copy = duplicate(&mut conn, service.id, "Salinan".into(), None).unwrap();
        assert_ne!(copy.id, service.id);
        assert_ne!(copy.items[0].id, service.items[0].id);
        assert_eq!(copy.items[0].title, "A");

        delete(&conn, service.id).unwrap();
        assert!(get(&conn, service.id).unwrap().is_none());
        let left: i64 = conn.query_row("SELECT COUNT(*) FROM service_items", [], |r| r.get(0)).unwrap();
        assert_eq!(left, 1); // hanya butir salinan
    }

    #[test]
    fn theme_and_cover_are_saved_and_duplicated() {
        let mut conn = open_in_memory().unwrap();
        let service = save(
            &mut conn,
            ServiceInput {
                theme: Some("fajar".into()),
                cover_text: Some("\r\n# Ibadah Raya\r\nMinggu\n".into()),
                closing_text: Some("   ".into()),
                cover_caption: Some("".into()),
                ..input(vec![])
            },
        )
        .unwrap();
        assert_eq!(service.theme.as_deref(), Some("fajar"));
        assert_eq!(service.cover_text.as_deref(), Some("# Ibadah Raya\nMinggu"));
        assert_eq!(service.closing_text, None);
        // "" = tanggal disembunyikan (berbeda dari None = tanggal otomatis).
        assert_eq!(service.cover_caption.as_deref(), Some(""));

        let copy = duplicate(&mut conn, service.id, "Salinan".into(), None).unwrap();
        assert_eq!(copy.theme.as_deref(), Some("fajar"));
        assert_eq!(copy.cover_text, service.cover_text);
        assert_eq!(copy.cover_caption.as_deref(), Some(""));

        let bad = ServiceInput { theme: Some("../x".into()), ..input(vec![]) };
        assert!(save(&mut conn, bad).is_err());
    }

    #[test]
    fn validation() {
        let mut conn = open_in_memory().unwrap();
        assert!(save(&mut conn, ServiceInput { title: "  ".into(), ..input(vec![]) }).is_err());
        assert!(save(&mut conn, ServiceInput { id: Some(42), ..input(vec![]) }).is_err());
    }
}
