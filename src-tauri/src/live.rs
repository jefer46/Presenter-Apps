//! Status layar proyektor ("Live"). Disimpan di sisi Rust sebagai satu
//! sumber kebenaran: jendela operator dan jendela output sama-sama
//! membaca dan mendengarkan status yang sama.

use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};

pub const LIVE_EVENT: &str = "live://changed";

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveSlide {
    pub text: String,
    pub label: String,
    pub title: String,
    /// Keterangan kecil di bawah slide, mis. referensi ayat "Yohanes 3:16 (TB)".
    #[serde(default)]
    pub caption: Option<String>,
    /// Id tema tampilan, mis. "samudra". `None` = tema bawaan.
    #[serde(default)]
    pub theme: Option<String>,
    /// Tata letak: "cover" (sampul), "content" (isi), atau "closing" (penutup).
    #[serde(default)]
    pub layout: Option<String>,
    /// Foto/video latar; `None` = latar tema.
    #[serde(default)]
    pub background: Option<LiveMedia>,
    /// Judul lagu di atas lirik (tanpa kata "Menyanyi") dan nomornya, mis. "KJ 54".
    #[serde(default)]
    pub song_title: Option<String>,
    #[serde(default)]
    pub song_code: Option<String>,
    /// Huruf, ukuran, dan warna khusus slide ini; `None` = ikut tema/pengaturan.
    #[serde(default)]
    pub style: Option<SlideStyle>,
    /// Lapisan bebas (kotak teks, gambar, bentuk) di atas latar slide.
    #[serde(default)]
    pub layer: Option<crate::layer::SlideLayer>,
}

/// Gaya teks khusus satu butir (atau sampul/penutup).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlideStyle {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub font: Option<String>,
    /// Pengali ukuran teks, 0.6–1.6.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<f64>,
    /// Warna teks "#rrggbb".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    /// Latar warna polos "#rrggbb" (menggantikan latar tema dan foto/video).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub background: Option<String>,
    /// Garis tepi huruf "#rrggbb"; `Some("none")` = tanpa garis tepi walau ada bawaan.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub outline: Option<String>,
    /// Tebal garis tepi, persen ukuran huruf (1–15).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub outline_width: Option<f64>,
    /// Template slide, desain judul lagu, dan warna P/J/P+J.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub design: Option<crate::design::SlideDesign>,
}

/// "#rrggbb" huruf kecil, atau `None` bila tidak valid.
pub fn hex_color(value: Option<String>) -> Option<String> {
    value
        .map(|c| c.trim().to_ascii_lowercase())
        .filter(|c| c.len() == 7 && c.starts_with('#') && c[1..].bytes().all(|b| b.is_ascii_hexdigit()))
}

impl SlideStyle {
    /// Membuang nilai yang tidak valid; `None` bila tidak ada yang tersisa.
    pub fn normalized(self) -> Option<SlideStyle> {
        let font = self.font.map(|f| f.trim().to_string()).filter(|f| {
            !f.is_empty() && f.chars().count() <= 60 && f.chars().all(|c| c.is_alphanumeric() || c == ' ' || c == '-')
        });
        let size = self
            .size
            .filter(|s| s.is_finite())
            .map(|s| (s.clamp(0.6, 1.6) * 100.0).round() / 100.0)
            .filter(|s| (s - 1.0).abs() > f64::EPSILON);
        let color = hex_color(self.color);
        let background = hex_color(self.background);
        let outline = match self.outline.as_deref() {
            Some("none") => Some("none".to_string()),
            _ => hex_color(self.outline),
        };
        let outline_width = self.outline_width.filter(|w| w.is_finite()).map(|w| (w.clamp(1.0, 15.0) * 10.0).round() / 10.0);
        let style = SlideStyle {
            font,
            size,
            color,
            background,
            outline,
            outline_width,
            design: self.design.and_then(crate::design::SlideDesign::normalized),
        };
        (style != SlideStyle::default()).then_some(style)
    }

    /// Dari kolom JSON di database; data rusak diabaikan.
    pub fn from_json(value: Option<String>) -> Option<SlideStyle> {
        value.and_then(|v| serde_json::from_str::<SlideStyle>(&v).ok()).and_then(SlideStyle::normalized)
    }

    pub fn to_json(style: &Option<SlideStyle>) -> Option<String> {
        style.as_ref().and_then(|s| serde_json::to_string(s).ok())
    }
}

/// Foto/video yang tampil di layar, sebagai latar slide, logo, atau tayangan.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveMedia {
    /// "image" atau "video".
    pub kind: String,
    /// URL yang bisa dibuka webview (hasil `convertFileSrc`).
    pub src: String,
    /// Gambar kecil untuk pratinjau video.
    #[serde(default)]
    pub poster: Option<String>,
    /// Penggelapan dalam persen (0–90).
    #[serde(default)]
    pub dim: u8,
    /// "cover" (penuh, terpotong) atau "contain" (utuh).
    #[serde(default)]
    pub fit: Option<String>,
    /// Video diputar dengan suara (tayangan), bukan latar bisu.
    #[serde(default)]
    pub sound: bool,
    /// Video diulang terus (bawaan untuk latar).
    #[serde(default = "default_true", rename = "loop")]
    pub repeat: bool,
}

fn default_true() -> bool {
    true
}

/// Hitung mundur sebelum ibadah dimulai. Layar menghitung sendiri dari
/// waktu target, jadi tetap akurat tanpa pesan dari operator tiap detik.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Countdown {
    /// Waktu target (milidetik sejak epoch Unix).
    pub until: i64,
    pub title: String,
    #[serde(default)]
    pub theme: Option<String>,
    #[serde(default)]
    pub background: Option<LiveMedia>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LiveMode {
    /// Slide tampil normal.
    #[default]
    Normal,
    /// Seluruh layar hitam.
    Black,
    /// Teks disembunyikan, latar tetap tampil.
    Clear,
    /// Logo gereja.
    Logo,
    /// Hitung mundur (lihat `LiveState::countdown`).
    Countdown,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveState {
    pub mode: LiveMode,
    pub slide: Option<LiveSlide>,
    /// Slide berikutnya, untuk layar panggung.
    pub next: Option<LiveSlide>,
    /// Pesan berjalan di bawah layar (mis. pengumuman mendadak).
    pub message: Option<String>,
    pub countdown: Option<Countdown>,
    /// Lapisan latar (foto/video) dibersihkan; teks tetap tampil di atas hitam.
    pub hide_background: bool,
    /// Props di pojok layar.
    pub props: LiveProps,
}

/// Lapisan props: logo dan jam kecil di pojok layar, di atas slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveProps {
    pub logo: bool,
    pub clock: bool,
}

impl LiveState {
    /// Menampilkan slide baru. Menampilkan slide adalah tindakan eksplisit
    /// operator, jadi mode Hitam/Kosongkan otomatis dilepas. Latar yang
    /// dibersihkan muncul lagi bila slide baru memakai latar yang berbeda.
    pub fn show(&mut self, slide: Option<LiveSlide>) {
        let slide = slide.map(|mut s| {
            s.layer = s.layer.take().and_then(|l| l.normalized(true));
            if let Some(style) = s.style.as_mut() {
                style.design = style.design.take().and_then(crate::design::SlideDesign::normalized);
            }
            s
        });
        let old = self.slide.as_ref().and_then(|s| s.background.as_ref()).map(|b| b.src.clone());
        let new = slide.as_ref().and_then(|s| s.background.as_ref()).map(|b| b.src.clone());
        if old != new {
            self.hide_background = false;
        }
        self.slide = slide;
        self.mode = LiveMode::Normal;
    }
}

#[derive(Default)]
pub struct Live(Mutex<LiveState>);

impl Live {
    /// Mengambil kunci status. Bila thread lain pernah panic saat memegang
    /// kunci, status tetap dipakai: layar ibadah tidak boleh ikut mati.
    pub fn lock(&self) -> MutexGuard<'_, LiveState> {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slide_style_drops_invalid_values() {
        let style = SlideStyle { font: Some(" Lora ".into()), size: Some(9.0), color: Some("#FFAA00".into()), background: Some("#0A0B0C".into()), outline: Some("#000000".into()), outline_width: Some(40.0), ..Default::default() };
        assert_eq!(
            style.normalized(),
            Some(SlideStyle {
                font: Some("Lora".into()),
                size: Some(1.6),
                color: Some("#ffaa00".into()),
                background: Some("#0a0b0c".into()),
                outline: Some("#000000".into()),
                outline_width: Some(15.0),
                ..Default::default()
            })
        );
        let junk = SlideStyle { font: Some("x;}".into()), size: Some(1.0), color: Some("red".into()), background: Some("blue".into()), ..Default::default() };
        assert_eq!(junk.normalized(), None);
        assert_eq!(SlideStyle::from_json(Some("not json".into())), None);
        let json = SlideStyle::to_json(&Some(SlideStyle { size: Some(1.2), ..Default::default() }));
        assert_eq!(SlideStyle::from_json(json).and_then(|s| s.size), Some(1.2));
    }

    #[test]
    fn showing_a_slide_resets_mode() {
        let mut state = LiveState { mode: LiveMode::Black, ..Default::default() };
        state.show(Some(LiveSlide { text: "a".into(), ..Default::default() }));
        assert_eq!(state.mode, LiveMode::Normal);
        assert_eq!(state.slide.unwrap().text, "a");
    }

    #[test]
    fn cleared_background_returns_when_the_background_changes() {
        let bg = |src: &str| Some(LiveMedia { kind: "image".into(), src: src.into(), ..Default::default() });
        let mut state = LiveState::default();
        state.show(Some(LiveSlide { background: bg("a"), ..Default::default() }));
        state.hide_background = true;
        state.show(Some(LiveSlide { text: "next".into(), background: bg("a"), ..Default::default() }));
        assert!(state.hide_background, "same background stays cleared");
        state.show(Some(LiveSlide { background: bg("b"), ..Default::default() }));
        assert!(!state.hide_background, "a new background is shown again");
    }

    #[test]
    fn serializes_for_frontend() {
        let state = LiveState { mode: LiveMode::Clear, ..Default::default() };
        assert_eq!(
            serde_json::to_string(&state).unwrap(),
            r#"{"mode":"clear","slide":null,"next":null,"message":null,"countdown":null,"hideBackground":false,"props":{"logo":false,"clock":false}}"#
        );
        let media: LiveMedia = serde_json::from_str(r#"{"kind":"video","src":"x"}"#).unwrap();
        assert!(media.repeat);
        assert!(!media.sound);
    }
}
