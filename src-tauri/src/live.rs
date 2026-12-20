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
        let color = self.color.map(|c| c.trim().to_ascii_lowercase()).filter(|c| {
            c.len() == 7 && c.starts_with('#') && c[1..].bytes().all(|b| b.is_ascii_hexdigit())
        });
        if font.is_none() && size.is_none() && color.is_none() {
            None
        } else {
            Some(SlideStyle { font, size, color })
        }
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
}

impl LiveState {
    /// Menampilkan slide baru. Menampilkan slide adalah tindakan eksplisit
    /// operator, jadi mode Hitam/Kosongkan otomatis dilepas.
    pub fn show(&mut self, slide: Option<LiveSlide>) {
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
        let style = SlideStyle { font: Some(" Lora ".into()), size: Some(9.0), color: Some("#FFAA00".into()) };
        assert_eq!(
            style.normalized(),
            Some(SlideStyle { font: Some("Lora".into()), size: Some(1.6), color: Some("#ffaa00".into()) })
        );
        let junk = SlideStyle { font: Some("x;}".into()), size: Some(1.0), color: Some("red".into()) };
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
    fn serializes_for_frontend() {
        let state = LiveState { mode: LiveMode::Clear, ..Default::default() };
        assert_eq!(
            serde_json::to_string(&state).unwrap(),
            r#"{"mode":"clear","slide":null,"next":null,"message":null,"countdown":null}"#
        );
        let media: LiveMedia = serde_json::from_str(r#"{"kind":"video","src":"x"}"#).unwrap();
        assert!(media.repeat);
        assert!(!media.sound);
    }
}
