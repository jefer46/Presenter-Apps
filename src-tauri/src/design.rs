//! Tampilan pilihan sebuah slide: template (khotbah, puji-pujian, sampul, …),
//! desain judul lagu, dan warna penanda P, J, P+J. Gambar desainnya ada di
//! aplikasi (slideTemplates.ts); di sini hanya id dan warna pilihan pengguna.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::live::hex_color;

const MAX_COLORS: usize = 24;

/// Warna per bagian: nama bagian → "#rrggbb".
pub type Colors = BTreeMap<String, String>;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesignRef {
    pub id: String,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub colors: Colors,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlideDesign {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub template: Option<DesignRef>,
    /// Desain judul lagu di atas lirik.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub song: Option<DesignRef>,
    /// Warna P, J, P+J: "leader", "leaderText", "leaderLine", dst.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub roles: Colors,
}

fn token(value: &str) -> bool {
    !value.is_empty() && value.len() <= 40 && value.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

fn clean_colors(colors: Colors) -> Colors {
    colors
        .into_iter()
        .filter(|(k, _)| token(k))
        .filter_map(|(k, v)| hex_color(Some(v)).map(|v| (k, v)))
        .take(MAX_COLORS)
        .collect()
}

impl DesignRef {
    fn normalized(self) -> Option<DesignRef> {
        token(&self.id).then(|| DesignRef { id: self.id, colors: clean_colors(self.colors) })
    }
}

impl SlideDesign {
    /// Membuang nilai yang tidak valid; `None` bila tidak ada yang tersisa.
    pub fn normalized(self) -> Option<SlideDesign> {
        let design = SlideDesign {
            template: self.template.and_then(DesignRef::normalized),
            song: self.song.and_then(DesignRef::normalized),
            roles: clean_colors(self.roles),
        };
        (design != SlideDesign::default()).then_some(design)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::layer::SlideLayer;
    use crate::live::SlideStyle;

    const DESIGN: &str = r##"{"template":{"id":"khotbah-1","colors":{"bg":"#AABBCC","x;":"#000000","c1":"red"}},"song":{"id":"bad id"},"roles":{"leader":"#FF0000"}}"##;

    #[test]
    fn designs_are_cleaned() {
        let design = serde_json::from_str::<SlideDesign>(DESIGN).unwrap().normalized().unwrap();
        let template = design.template.unwrap();
        assert_eq!(template.id, "khotbah-1");
        assert_eq!(template.colors, Colors::from([("bg".into(), "#aabbcc".into())]));
        assert_eq!(design.song, None);
        assert_eq!(design.roles["leader"], "#ff0000");
        assert_eq!(SlideDesign::default().normalized(), None);
    }

    #[test]
    fn a_design_alone_is_kept_in_styles_and_layers() {
        let style = SlideStyle::from_json(Some(format!(r#"{{"design":{DESIGN}}}"#))).unwrap();
        assert_eq!(SlideStyle::from_json(SlideStyle::to_json(&Some(style.clone()))), Some(style));
        let layer = SlideLayer::from_json(Some(format!(r#"{{"hideText":false,"elements":[],"design":{DESIGN}}}"#))).unwrap();
        assert_eq!(SlideLayer::from_json(SlideLayer::to_json(Some(layer.clone()))), Some(layer.clone()));
        assert_eq!(layer.design.unwrap().template.unwrap().id, "khotbah-1");
    }
}
