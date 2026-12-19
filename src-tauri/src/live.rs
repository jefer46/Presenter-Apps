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
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveState {
    pub mode: LiveMode,
    pub slide: Option<LiveSlide>,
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
        let mut state = LiveState { mode: LiveMode::Black, slide: None };
        state.show(Some(LiveSlide { text: "a".into(), ..Default::default() }));
        assert_eq!(state.mode, LiveMode::Normal);
        assert_eq!(state.slide.unwrap().text, "a");
    }

    #[test]
    fn serializes_for_frontend() {
        let state = LiveState { mode: LiveMode::Clear, slide: None };
        assert_eq!(serde_json::to_string(&state).unwrap(), r#"{"mode":"clear","slide":null}"#);
    }
}
