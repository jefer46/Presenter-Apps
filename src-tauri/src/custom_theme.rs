//! "Tema Saya": tema buatan pengguna dari gambar/video sendiri (mis. latar
//! yang diunduh gereja). Gambarnya tetap di pustaka media komputer ini; tema
//! hanya menyimpan id media dan pengaturan teksnya.

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::{Error, Result};
use crate::live::hex_color;

const MAX_THEMES: i64 = 200;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeConfig {
    /// Gambar/video latar sampul dan penutup (juga isi bila `content_media_id` kosong).
    #[serde(default)]
    pub media_id: Option<i64>,
    /// Latar khusus slide isi (mis. versi yang lebih polos).
    #[serde(default)]
    pub content_media_id: Option<i64>,
    /// Penggelapan latar dalam persen (0–80).
    #[serde(default)]
    pub dim: u8,
    /// Letak teks: "center", "left", atau "right" (untuk gambar berhias di satu sisi).
    #[serde(default)]
    pub position: Option<String>,
    /// Letak tegak teks: "top", "middle", atau "bottom".
    #[serde(default)]
    pub vertical: Option<String>,
    #[serde(default)]
    pub text_color: Option<String>,
    #[serde(default)]
    pub heading_color: Option<String>,
    #[serde(default)]
    pub accent_color: Option<String>,
    #[serde(default)]
    pub font: Option<String>,
    #[serde(default)]
    pub title_font: Option<String>,
    /// Bayangan teks agar terbaca di atas foto.
    #[serde(default = "default_true")]
    pub shadow: bool,
    /// "dark" atau "light": latar gelap (teks terang) atau sebaliknya.
    #[serde(default)]
    pub tone: Option<String>,
}

fn default_true() -> bool {
    true
}

fn font_name(value: Option<String>) -> Option<String> {
    value.map(|f| f.trim().to_string()).filter(|f| {
        !f.is_empty() && f.chars().count() <= 60 && f.chars().all(|c| c.is_alphanumeric() || c == ' ' || c == '-')
    })
}

fn one_of(value: Option<String>, allowed: &[&str]) -> Option<String> {
    value.filter(|v| allowed.contains(&v.as_str()))
}

impl ThemeConfig {
    pub fn normalized(self) -> ThemeConfig {
        ThemeConfig {
            media_id: self.media_id.filter(|id| *id > 0),
            content_media_id: self.content_media_id.filter(|id| *id > 0),
            dim: self.dim.min(80),
            position: one_of(self.position, &["center", "left", "right"]),
            vertical: one_of(self.vertical, &["top", "middle", "bottom"]),
            text_color: hex_color(self.text_color),
            heading_color: hex_color(self.heading_color),
            accent_color: hex_color(self.accent_color),
            font: font_name(self.font),
            title_font: font_name(self.title_font),
            shadow: self.shadow,
            tone: one_of(self.tone, &["dark", "light"]),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomTheme {
    pub id: i64,
    pub name: String,
    pub config: ThemeConfig,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomThemeInput {
    pub id: Option<i64>,
    pub name: String,
    pub config: ThemeConfig,
}

pub fn list(conn: &Connection) -> Result<Vec<CustomTheme>> {
    let mut stmt = conn.prepare_cached("SELECT id, name, config FROM custom_themes ORDER BY id")?;
    let rows = stmt.query_map([], |r| {
        let config: String = r.get(2)?;
        Ok(CustomTheme {
            id: r.get(0)?,
            name: r.get(1)?,
            config: serde_json::from_str::<ThemeConfig>(&config).unwrap_or_default().normalized(),
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn save(conn: &Connection, input: CustomThemeInput) -> Result<CustomTheme> {
    let name: String = input.name.trim().chars().take(60).collect();
    if name.is_empty() {
        return Err(Error::Invalid("Nama tema wajib diisi".into()));
    }
    let config = input.config.normalized();
    let json = serde_json::to_string(&config).map_err(|e| Error::Invalid(e.to_string()))?;
    let id = match input.id {
        Some(id) => {
            let changed = conn.execute("UPDATE custom_themes SET name = ?1, config = ?2 WHERE id = ?3", params![name, json, id])?;
            if changed == 0 {
                return Err(Error::Invalid(format!("Tema #{id} tidak ditemukan")));
            }
            id
        }
        None => {
            let count: i64 = conn.query_row("SELECT COUNT(*) FROM custom_themes", [], |r| r.get(0))?;
            if count >= MAX_THEMES {
                return Err(Error::Invalid(format!("Maksimal {MAX_THEMES} tema buatan sendiri")));
            }
            conn.execute("INSERT INTO custom_themes (name, config) VALUES (?1, ?2)", params![name, json])?;
            conn.last_insert_rowid()
        }
    };
    get(conn, id)?.ok_or_else(|| Error::Invalid(format!("Tema #{id} tidak ditemukan")))
}

fn get(conn: &Connection, id: i64) -> Result<Option<CustomTheme>> {
    Ok(conn
        .query_row("SELECT id, name, config FROM custom_themes WHERE id = ?1", params![id], |r| {
            let config: String = r.get(2)?;
            Ok(CustomTheme {
                id: r.get(0)?,
                name: r.get(1)?,
                config: serde_json::from_str::<ThemeConfig>(&config).unwrap_or_default().normalized(),
            })
        })
        .optional()?)
}

pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    conn.execute("DELETE FROM custom_themes WHERE id = ?1", params![id])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;

    #[test]
    fn custom_themes_are_saved_cleaned_and_deleted() {
        let conn = open_in_memory().unwrap();
        let config: ThemeConfig = serde_json::from_str(
            r##"{"mediaId":3,"contentMediaId":0,"dim":95,"position":"right","textColor":"#FFFFFF","headingColor":"red","font":"Lora;","tone":"dark"}"##,
        )
        .unwrap();
        assert!(config.shadow, "shadow is on by default");
        let saved = save(&conn, CustomThemeInput { id: None, name: "  Salib Biru ".into(), config }).unwrap();
        assert_eq!(saved.name, "Salib Biru");
        assert_eq!(saved.config.media_id, Some(3));
        assert_eq!(saved.config.content_media_id, None);
        assert_eq!(saved.config.dim, 80);
        assert_eq!(saved.config.position.as_deref(), Some("right"));
        assert_eq!(saved.config.text_color.as_deref(), Some("#ffffff"));
        assert_eq!(saved.config.heading_color, None);
        assert_eq!(saved.config.font, None);

        let renamed = save(&conn, CustomThemeInput { id: Some(saved.id), name: "Baru".into(), config: ThemeConfig::default() }).unwrap();
        assert_eq!(renamed.id, saved.id);
        assert_eq!(list(&conn).unwrap().len(), 1);
        assert!(save(&conn, CustomThemeInput { id: None, name: " ".into(), config: ThemeConfig::default() }).is_err());
        assert!(save(&conn, CustomThemeInput { id: Some(999), name: "x".into(), config: ThemeConfig::default() }).is_err());
        delete(&conn, saved.id).unwrap();
        assert!(list(&conn).unwrap().is_empty());
    }
}
