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
