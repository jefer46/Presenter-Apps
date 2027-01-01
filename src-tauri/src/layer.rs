//! Lapisan bebas sebuah slide (editor WYSIWYG): kotak teks, gambar/video,
//! dan bentuk yang diletakkan di mana saja di atas latar slide.
//!
//! Posisi dan ukuran disimpan dalam persen lebar/tinggi slide, huruf dalam
//! persen tinggi slide (cqh), sehingga tampilannya sama di proyektor,
//! pratinjau, dan thumbnail berukuran apa pun.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::live::{hex_color, LiveMedia};
use crate::design::SlideDesign;

const MAX_ELEMENTS: usize = 40;
const MAX_TEXT: usize = 2000;
const MAX_LAYERS: usize = 500;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlideElement {
    pub id: String,
    /// "text", "media", atau "shape".
    pub kind: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    /// Putaran dalam derajat (-180–180).
    #[serde(default, skip_serializing_if = "is_zero")]
    pub rotate: f64,
    /// Keburaman 0.05–1; `None` = penuh.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub opacity: Option<f64>,
    // ---- teks
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub font: Option<String>,
    /// Ukuran huruf dalam persen tinggi slide (1–40).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub bold: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub italic: bool,
    /// "left", "center", atau "right".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub align: Option<String>,
    /// "top", "middle", atau "bottom".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub valign: Option<String>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub shadow: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub underline: bool,
    /// Garis tepi huruf (outline), warna "#rrggbb".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub outline: Option<String>,
    /// Tebal garis tepi huruf dalam persen tinggi slide (0–2).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub outline_width: Option<f64>,
    // ---- gambar/video
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub media_id: Option<i64>,
    /// Media yang sudah dibuka (hanya untuk layar live, tidak disimpan).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub media: Option<LiveMedia>,
    /// "cover" atau "contain".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fit: Option<String>,
    // ---- bentuk (isi dan garis juga dipakai kotak teks)
    /// "rect", "ellipse", atau "line".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shape: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fill: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stroke: Option<String>,
    /// Tebal garis dalam persen tinggi slide (0–5).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stroke_width: Option<f64>,
    /// Sudut membulat dalam persen tinggi slide (0–50).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub radius: Option<f64>,
}

fn is_zero(v: &f64) -> bool {
    *v == 0.0
}

fn is_false(v: &bool) -> bool {
    !*v
}

fn clamp(value: f64, min: f64, max: f64) -> f64 {
    let v = if value.is_finite() { value.clamp(min, max) } else { min };
    (v * 100.0).round() / 100.0
}

fn clamp_opt(value: Option<f64>, min: f64, max: f64) -> Option<f64> {
    value.filter(|v| v.is_finite()).map(|v| clamp(v, min, max))
}

fn one_of(value: Option<String>, allowed: &[&str]) -> Option<String> {
    value.filter(|v| allowed.contains(&v.as_str()))
}

impl SlideElement {
    /// Membuang nilai yang tidak valid; `None` bila elemen tidak bisa dipakai.
    /// `live` = menyimpan media yang sudah dibuka (untuk layar), bukan untuk database.
    pub fn normalized(self, live: bool) -> Option<SlideElement> {
        let id: String = self.id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(40).collect();
        if id.is_empty() {
            return None;
        }
        let kind = one_of(Some(self.kind), &["text", "media", "shape"])?;
        let text = self.text.map(|t| t.replace("\r\n", "\n").chars().take(MAX_TEXT).collect::<String>());
        let font = self.font.map(|f| f.trim().to_string()).filter(|f| {
            !f.is_empty() && f.chars().count() <= 60 && f.chars().all(|c| c.is_alphanumeric() || c == ' ' || c == '-')
        });
        let media_id = self.media_id.filter(|id| *id > 0);
        if kind == "media" && media_id.is_none() {
            return None;
        }
        let shape = one_of(self.shape, &["rect", "ellipse", "line", "triangle", "diamond", "arrow", "star"]);
        let is = |k: &str| kind == k;
        Some(SlideElement {
            id,
            x: clamp(self.x, -50.0, 150.0),
            y: clamp(self.y, -50.0, 150.0),
            w: clamp(self.w, 0.5, 200.0),
            h: clamp(self.h, 0.5, 200.0),
            rotate: clamp(self.rotate, -180.0, 180.0),
            opacity: clamp_opt(self.opacity, 0.05, 1.0).filter(|o| *o < 1.0),
            text: if is("text") { text } else { None },
            font: if is("text") { font } else { None },
            size: if is("text") { clamp_opt(self.size, 1.0, 40.0) } else { None },
            color: if is("text") { hex_color(self.color) } else { None },
            bold: is("text") && self.bold,
            italic: is("text") && self.italic,
            align: if is("text") { one_of(self.align, &["left", "center", "right"]) } else { None },
            valign: if is("text") { one_of(self.valign, &["top", "middle", "bottom"]) } else { None },
            shadow: self.shadow,
            underline: is("text") && self.underline,
            outline: if is("text") { hex_color(self.outline) } else { None },
            outline_width: if is("text") { clamp_opt(self.outline_width, 0.0, 2.0).filter(|w| *w > 0.0) } else { None },
            media: if is("media") && live { self.media } else { None },
            media_id: if is("media") { media_id } else { None },
            fit: if is("media") { one_of(self.fit, &["cover", "contain"]) } else { None },
            shape: if is("shape") { Some(shape.unwrap_or_else(|| "rect".into())) } else { None },
            fill: if is("media") { None } else { hex_color(self.fill) },
            stroke: if is("media") { None } else { hex_color(self.stroke) },
            stroke_width: if is("media") { None } else { clamp_opt(self.stroke_width, 0.0, 5.0) },
            radius: clamp_opt(self.radius, 0.0, 50.0),
            kind,
        })
    }
}

/// Lapisan bebas satu slide.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlideLayer {
    /// Sembunyikan teks tata letak tema (isi slide hanya dari kotak teks sendiri).
    #[serde(default)]
    pub hide_text: bool,
    #[serde(default)]
    pub elements: Vec<SlideElement>,
    /// Template, desain judul lagu, dan warna P/J/P+J khusus slide ini.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub design: Option<SlideDesign>,
}

impl SlideLayer {
    pub fn normalized(self, live: bool) -> Option<SlideLayer> {
        let elements: Vec<SlideElement> =
            self.elements.into_iter().take(MAX_ELEMENTS).filter_map(|e| e.normalized(live)).collect();
        let layer = SlideLayer { hide_text: self.hide_text, elements, design: self.design.and_then(SlideDesign::normalized) };
        (layer != SlideLayer::default()).then_some(layer)
    }

    pub fn from_json(value: Option<String>) -> Option<SlideLayer> {
        value.and_then(|v| serde_json::from_str::<SlideLayer>(&v).ok()).and_then(|l| l.normalized(false))
    }

    pub fn to_json(value: Option<SlideLayer>) -> Option<String> {
        value.and_then(|l| l.normalized(false)).and_then(|l| serde_json::to_string(&l).ok())
    }
}

/// Lapisan per slide sebuah butir: nomor slide (mulai 0) → lapisan.
pub type SlideLayers = BTreeMap<u32, SlideLayer>;

pub fn layers_from_json(value: Option<String>) -> Option<SlideLayers> {
    let map = value.and_then(|v| serde_json::from_str::<BTreeMap<u32, serde_json::Value>>(&v).ok())?;
    let clean: SlideLayers = map
        .into_iter()
        .take(MAX_LAYERS)
        .filter_map(|(k, v)| serde_json::from_value::<SlideLayer>(v).ok().and_then(|l| l.normalized(false)).map(|l| (k, l)))
        .collect();
    (!clean.is_empty()).then_some(clean)
}

pub fn layers_to_json(value: Option<SlideLayers>) -> Option<String> {
    let clean: SlideLayers =
        value?.into_iter().take(MAX_LAYERS).filter_map(|(k, l)| l.normalized(false).map(|l| (k, l))).collect();
    if clean.is_empty() {
        None
    } else {
        serde_json::to_string(&clean).ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text_box(id: &str) -> SlideElement {
        SlideElement { id: id.into(), kind: "text".into(), x: 10.0, y: 10.0, w: 50.0, h: 20.0, text: Some("Halo".into()), ..Default::default() }
    }

    #[test]
    fn elements_are_cleaned() {
        let el = SlideElement {
            size: Some(99.0),
            color: Some("#FFAA00".into()),
            align: Some("justify".into()),
            media_id: Some(3),
            x: f64::NAN,
            opacity: Some(1.0),
            ..text_box("a b<c")
        }
        .normalized(false)
        .unwrap();
        assert_eq!(el.id, "abc");
        assert_eq!(el.size, Some(40.0));
        assert_eq!(el.color.as_deref(), Some("#ffaa00"));
        assert_eq!(el.align, None);
        assert_eq!(el.media_id, None, "text boxes hold no media");
        assert_eq!(el.x, -50.0);
        assert_eq!(el.opacity, None);

        let media = SlideElement { id: "m".into(), kind: "media".into(), w: 10.0, h: 10.0, ..Default::default() };
        assert_eq!(media.clone().normalized(false), None, "media needs a media id");
        let shown = SlideElement {
            media_id: Some(4),
            media: Some(LiveMedia { kind: "image".into(), src: "x".into(), ..Default::default() }),
            ..media
        };
        assert!(shown.clone().normalized(false).unwrap().media.is_none(), "resolved media is not stored");
        assert!(shown.normalized(true).unwrap().media.is_some());

        let bad = SlideElement { kind: "script".into(), ..text_box("x") };
        assert_eq!(bad.normalized(false), None);
        let shape = SlideElement { kind: "shape".into(), ..text_box("s") }.normalized(false).unwrap();
        assert_eq!(shape.shape.as_deref(), Some("rect"));
        assert_eq!(shape.text, None);
    }

    #[test]
    fn layers_round_trip_and_drop_empty_entries() {
        let mut map = SlideLayers::new();
        map.insert(0, SlideLayer { hide_text: false, elements: vec![text_box("a")], ..Default::default() });
        map.insert(1, SlideLayer { hide_text: false, elements: vec![], ..Default::default() });
        map.insert(2, SlideLayer { hide_text: true, elements: vec![], ..Default::default() });
        let json = layers_to_json(Some(map));
        let back = layers_from_json(json).unwrap();
        assert_eq!(back.keys().copied().collect::<Vec<_>>(), vec![0, 2]);
        assert_eq!(back[&0].elements[0].text.as_deref(), Some("Halo"));
        assert!(back[&2].hide_text);
        assert_eq!(layers_from_json(Some("[1,2]".into())), None);
        let many = SlideLayer { hide_text: false, elements: (0..60).map(|i| text_box(&format!("e{i}"))).collect(), ..Default::default() };
        assert_eq!(many.normalized(false).unwrap().elements.len(), MAX_ELEMENTS);
    }
}
