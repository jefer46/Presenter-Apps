//! Pembaca dokumen Word (.docx) sederhana: mengambil paragraf beserta format
//! yang penting untuk mengenali struktur tata ibadah (tebal, miring, bernomor,
//! perataan, dan nama style). Pengenalan strukturnya sendiri ada di frontend
//! (`src/lib/liturgy.ts`) agar mudah diuji dan disesuaikan.
//!
//! File berasal dari luar aplikasi: ukuran isi dibatasi dan XML dibaca secara
//! streaming tanpa memuat entitas eksternal.

use std::io::Read;

use quick_xml::events::{BytesStart, Event};
use quick_xml::Reader;
use serde::Serialize;

use crate::error::{Error, Result};

/// document.xml tata ibadah biasa < 1 MB; batas ini menolak file yang janggal.
const MAX_DOCUMENT_XML: u64 = 32 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Emphasis {
    /// Semua teks di paragraf bergaya ini.
    All,
    /// Sebagian teks.
    Some,
    None,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocParagraph {
    pub text: String,
    pub bold: Emphasis,
    pub italic: Emphasis,
    /// Paragraf daftar bernomor/berpoin (mis. nomor bait lagu).
    pub numbered: bool,
    /// Perataan: "center", "both", "right", ... (None = kiri/bawaan).
    pub align: Option<String>,
    pub style: Option<String>,
}

fn invalid(msg: impl Into<String>) -> Error {
    Error::Invalid(format!("File Word tidak valid: {}", msg.into()))
}

pub fn read_paragraphs(data: &[u8]) -> Result<Vec<DocParagraph>> {
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(data))
        .map_err(|_| invalid("bukan file .docx (bukan arsip zip)"))?;
    let mut entry = archive
        .by_name("word/document.xml")
        .map_err(|_| invalid("word/document.xml tidak ditemukan; pastikan formatnya .docx, bukan .doc"))?;
    if entry.size() > MAX_DOCUMENT_XML {
        return Err(invalid("isi dokumen terlalu besar"));
    }
    let mut xml = Vec::new();
    entry.by_ref().take(MAX_DOCUMENT_XML + 1).read_to_end(&mut xml)?;
    if xml.len() as u64 > MAX_DOCUMENT_XML {
        return Err(invalid("isi dokumen terlalu besar"));
    }
    parse_document_xml(&xml)
}

#[derive(Default)]
struct Paragraph {
    text: String,
    runs_with_text: usize,
    bold_runs: usize,
    italic_runs: usize,
    numbered: bool,
    align: Option<String>,
    style: Option<String>,
}

#[derive(Default)]
struct Run {
    text: String,
    bold: bool,
    italic: bool,
}

impl Paragraph {
    fn finish(self) -> DocParagraph {
        let level = |n: usize| match n {
            0 => Emphasis::None,
            n if n == self.runs_with_text => Emphasis::All,
            _ => Emphasis::Some,
        };
        DocParagraph {
            bold: level(self.bold_runs),
            italic: level(self.italic_runs),
            text: self.text,
            numbered: self.numbered,
            align: self.align,
            style: self.style,
        }
    }
}

fn attr(e: &BytesStart, name: &str) -> Option<String> {
    e.attributes()
        .flatten()
        .find(|a| a.key.local_name().as_ref() == name)
        .map(|a| a.value.to_string())
}

/// `<w:b/>` berarti aktif; `<w:b w:val="0"/>` atau "false" berarti mati.
fn toggle_on(e: &BytesStart) -> bool {
    !matches!(attr(e, "val").as_deref(), Some("0" | "false" | "off" | "none"))
}

fn parse_document_xml(xml: &[u8]) -> Result<Vec<DocParagraph>> {
    let mut reader = Reader::from_reader(xml);
    let mut buf = Vec::new();
    let mut skip = Vec::new();
    let mut out = Vec::new();
    // Tumpukan: paragraf di dalam kotak teks bisa bersarang di paragraf lain.
    let mut paragraphs: Vec<Paragraph> = Vec::new();
    let mut run: Option<Run> = None;
    let mut in_run_props = false;
    let mut in_text = false;

    loop {
        let event = reader.read_event_into(&mut buf).map_err(|e| invalid(format!("XML rusak: {e}")))?;
        match event {
            Event::Start(ref e) | Event::Empty(ref e) => {
                let is_start = matches!(event, Event::Start(_));
                let name = e.local_name();
                match name.as_ref() {
                    // Salinan cadangan (mc:Fallback), kode field, dan teks yang dihapus (track changes).
                    "Fallback" | "instrText" | "delText" | "del" if is_start => {
                        reader
                            .read_to_end_into(e.name(), &mut skip)
                            .map_err(|e| invalid(format!("XML rusak: {e}")))?;
                    }
                    "p" if is_start => paragraphs.push(Paragraph::default()),
                    "r" if is_start => run = Some(Run::default()),
                    "rPr" if run.is_some() => in_run_props = is_start,
                    "b" if in_run_props => {
                        if let Some(r) = run.as_mut() {
                            r.bold = toggle_on(e);
                        }
                    }
                    "i" if in_run_props => {
                        if let Some(r) = run.as_mut() {
                            r.italic = toggle_on(e);
                        }
                    }
                    "t" if is_start && run.is_some() => in_text = true,
                    "tab" if run.is_some() => run.as_mut().unwrap().text.push('\t'),
                    "br" | "cr" if run.is_some() => run.as_mut().unwrap().text.push('\n'),
                    "numPr" => {
                        if let Some(p) = paragraphs.last_mut() {
                            p.numbered = true;
                        }
                    }
                    "jc" if run.is_none() => {
                        if let Some(p) = paragraphs.last_mut() {
                            p.align = attr(e, "val");
                        }
                    }
                    "pStyle" => {
                        if let Some(p) = paragraphs.last_mut() {
                            p.style = attr(e, "val");
                        }
                    }
                    _ => {}
                }
            }
            Event::Text(t) if in_text => {
                if let Some(r) = run.as_mut() {
                    // Entitas (&amp; dll.) datang sebagai event GeneralRef terpisah.
                    r.text.push_str(&t.xml10_content());
                }
            }
            Event::GeneralRef(entity) if in_text => {
                if let Some(r) = run.as_mut() {
                    if let Some(ch) = entity.resolve_char_ref().ok().flatten() {
                        r.text.push(ch);
                    } else {
                        if let Some(s) = quick_xml::escape::resolve_predefined_entity(&entity) {
                            r.text.push_str(s);
                        }
                    }
                }
            }
            Event::End(ref e) => match e.local_name().as_ref() {
                "t" => in_text = false,
                "rPr" => in_run_props = false,
                "r" => {
                    if let (Some(r), Some(p)) = (run.take(), paragraphs.last_mut()) {
                        if !r.text.trim().is_empty() {
                            p.runs_with_text += 1;
                            p.bold_runs += usize::from(r.bold);
                            p.italic_runs += usize::from(r.italic);
                        }
                        p.text.push_str(&r.text);
                    }
                }
                "p" => {
                    if let Some(p) = paragraphs.pop() {
                        out.push(p.finish());
                    }
                }
                _ => {}
            },
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    const W: &str = r#"xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006""#;

    fn docx(body: &str) -> Vec<u8> {
        let mut out = Vec::new();
        {
            let mut zip = zip::ZipWriter::new(std::io::Cursor::new(&mut out));
            let opts = zip::write::SimpleFileOptions::default();
            zip.start_file("word/document.xml", opts).unwrap();
            write!(zip, r#"<?xml version="1.0"?><w:document {W}><w:body>{body}</w:body></w:document>"#).unwrap();
            zip.finish().unwrap();
        }
        out
    }

    #[test]
    fn reads_text_and_formatting() {
        let file = docx(concat!(
            r#"<w:p><w:pPr><w:jc w:val="center"/><w:rPr><w:b/></w:rPr></w:pPr>"#,
            r#"<w:r><w:rPr><w:b/></w:rPr><w:t>SALAM</w:t></w:r></w:p>"#,
            r#"<w:p><w:r><w:t>P</w:t></w:r><w:r><w:tab/><w:t xml:space="preserve">Kasih &amp; damai</w:t></w:r></w:p>"#,
            r#"<w:p><w:pPr><w:pStyle w:val="NoSpacing"/><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr>"#,
            r#"<w:r><w:rPr><w:b/><w:i/></w:rPr><w:t>Menyanyi </w:t></w:r><w:r><w:rPr><w:b w:val="0"/></w:rPr><w:t>KJ</w:t></w:r></w:p>"#,
        ));
        let paras = read_paragraphs(&file).unwrap();
        assert_eq!(paras.len(), 3);
        assert_eq!(paras[0].text, "SALAM");
        assert_eq!(paras[0].bold, Emphasis::All);
        assert_eq!(paras[0].align.as_deref(), Some("center"));
        assert_eq!(paras[1].text, "P\tKasih & damai");
        assert_eq!(paras[1].bold, Emphasis::None);
        assert_eq!(paras[2].bold, Emphasis::Some);
        assert_eq!(paras[2].italic, Emphasis::Some);
        assert!(paras[2].numbered);
        assert_eq!(paras[2].style.as_deref(), Some("NoSpacing"));
    }

    #[test]
    fn skips_fallback_and_deleted_text() {
        let file = docx(concat!(
            r#"<w:p><w:r><w:t>A</w:t></w:r>"#,
            r#"<mc:AlternateContent><mc:Choice/><mc:Fallback><w:r><w:t>DUPLIKAT</w:t></w:r></mc:Fallback></mc:AlternateContent>"#,
            r#"<w:del><w:r><w:delText>hapus</w:delText></w:r></w:del><w:r><w:t>B</w:t></w:r></w:p>"#,
        ));
        assert_eq!(read_paragraphs(&file).unwrap()[0].text, "AB");
    }

    #[test]
    fn rejects_non_docx() {
        assert!(read_paragraphs(b"bukan zip").is_err());
    }

    /// `DOCX_FILE=/path/tata.docx [DOCX_JSON_OUT=/path/out.json] cargo test -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn reads_real_file() {
        let path = std::env::var("DOCX_FILE").expect("set DOCX_FILE");
        let paras = read_paragraphs(&std::fs::read(path).unwrap()).unwrap();
        println!("{} paragraf", paras.len());
        if let Ok(out) = std::env::var("DOCX_JSON_OUT") {
            std::fs::write(out, serde_json::to_string_pretty(&paras).unwrap()).unwrap();
        }
        assert!(!paras.is_empty());
    }
}
