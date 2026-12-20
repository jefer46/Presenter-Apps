//! Pembaca PowerPoint (.pptx) sederhana: urutan slide, judul, teks, catatan
//! pembicara, dan gambar latar tiap slide. Slide lalu dibuka sebagai ibadah
//! baru yang teksnya bisa diubah di aplikasi (lihat `src/lib/pptx.ts`).
//!
//! Tampilan asli (animasi, bentuk, posisi teks) tidak dibawa: teks ditata
//! ulang oleh tema aplikasi agar terbaca di proyektor. File berasal dari luar
//! aplikasi: ukuran tiap bagian dibatasi dan XML dibaca secara streaming.

use std::collections::HashMap;
use std::io::{Read, Seek};

use quick_xml::events::{BytesStart, Event};
use quick_xml::Reader;
use serde::Serialize;

use crate::error::{Error, Result};

const MAX_XML: u64 = 16 * 1024 * 1024;
pub const MAX_IMAGE: u64 = 64 * 1024 * 1024;
const MAX_SLIDES: usize = 1000;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PptSlide {
    /// Nomor slide di file (1, 2, …), termasuk slide tersembunyi yang dilewati.
    pub number: usize,
    pub title: Option<String>,
    /// Paragraf teks selain judul, urut dari atas ke bawah.
    pub lines: Vec<String>,
    pub notes: Option<String>,
    /// Bagian zip gambar latar (mis. "ppt/media/image3.jpg").
    pub image: Option<String>,
}

fn invalid(msg: impl Into<String>) -> Error {
    Error::Invalid(format!("File PowerPoint tidak valid: {}", msg.into()))
}

type Archive<R> = zip::ZipArchive<R>;

fn read_part<R: Read + Seek>(archive: &mut Archive<R>, name: &str, max: u64) -> Result<Option<Vec<u8>>> {
    let mut entry = match archive.by_name(name) {
        Ok(e) => e,
        Err(_) => return Ok(None),
    };
    if entry.size() > max {
        return Err(invalid(format!("{name} terlalu besar")));
    }
    let mut out = Vec::new();
    entry.by_ref().take(max + 1).read_to_end(&mut out)?;
    if out.len() as u64 > max {
        return Err(invalid(format!("{name} terlalu besar")));
    }
    Ok(Some(out))
}

/// Membaca gambar dari arsip (untuk disalin ke pustaka media).
pub fn read_image(data: &[u8], name: &str) -> Result<Vec<u8>> {
    let mut archive = open(data)?;
    read_part(&mut archive, name, MAX_IMAGE)?.ok_or_else(|| invalid(format!("{name} tidak ditemukan")))
}

fn open(data: &[u8]) -> Result<Archive<std::io::Cursor<&[u8]>>> {
    zip::ZipArchive::new(std::io::Cursor::new(data)).map_err(|_| invalid("bukan file .pptx (bukan arsip zip)"))
}

fn attr(e: &BytesStart, name: &str) -> Option<String> {
    e.attributes()
        .flatten()
        .find(|a| a.key.local_name().as_ref() == name)
        .map(|a| a.value.to_string())
}

/// Menggabungkan path bagian dengan target relasi ("../media/image1.png").
fn resolve(part: &str, target: &str) -> String {
    if let Some(abs) = target.strip_prefix('/') {
        return abs.to_string();
    }
    let mut segments: Vec<&str> = part.split('/').collect();
    segments.pop();
    for seg in target.split('/') {
        match seg {
            ".." => {
                segments.pop();
            }
            "." | "" => {}
            s => segments.push(s),
        }
    }
    segments.join("/")
}

/// Relasi sebuah bagian: Id → (path tujuan, jenis singkat seperti "slide").
fn relations<R: Read + Seek>(archive: &mut Archive<R>, part: &str) -> Result<HashMap<String, (String, String)>> {
    let (dir, file) = part.rsplit_once('/').unwrap_or(("", part));
    let rels_path = format!("{dir}/_rels/{file}.rels");
    let mut out = HashMap::new();
    let Some(xml) = read_part(archive, &rels_path, MAX_XML)? else {
        return Ok(out);
    };
    let mut reader = Reader::from_reader(xml.as_slice());
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf).map_err(|e| invalid(format!("XML rusak: {e}")))? {
            Event::Start(ref e) | Event::Empty(ref e) if e.local_name().as_ref() == "Relationship" => {
                if attr(e, "TargetMode").as_deref() == Some("External") {
                    continue;
                }
                if let (Some(id), Some(target), Some(kind)) = (attr(e, "Id"), attr(e, "Target"), attr(e, "Type")) {
                    let kind = kind.rsplit('/').next().unwrap_or_default().to_string();
                    out.insert(id, (resolve(part, &target), kind));
                }
            }
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }
    Ok(out)
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
enum ShapeKind {
    Title,
    #[default]
    Body,
    /// Nomor slide, tanggal, footer: tidak ikut diambil.
    Skip,
}

#[derive(Debug, Default)]
struct Shape {
    kind: ShapeKind,
    pos: Option<(i64, i64)>,
    paragraphs: Vec<String>,
}

#[derive(Debug, Default)]
struct SlideXml {
    hidden: bool,
    shapes: Vec<Shape>,
    /// (Id relasi, luas) gambar di slide.
    pictures: Vec<(String, i64)>,
    background: Option<String>,
}

fn parse_slide(xml: &[u8]) -> Result<SlideXml> {
    let mut reader = Reader::from_reader(xml);
    let mut buf = Vec::new();
    let mut skip = Vec::new();
    let mut out = SlideXml::default();
    // Bentuk bisa bersarang (grup); teks masuk ke bentuk terdalam.
    let mut shapes: Vec<Shape> = Vec::new();
    let mut picture: Option<(Option<String>, i64)> = None;
    let mut paragraph: Option<String> = None;
    let mut in_text = false;
    let mut in_bg = false;
    let mut in_xfrm = false;

    loop {
        let event = reader.read_event_into(&mut buf).map_err(|e| invalid(format!("XML rusak: {e}")))?;
        match event {
            Event::Start(ref e) | Event::Empty(ref e) => {
                let is_start = matches!(event, Event::Start(_));
                match e.local_name().as_ref() {
                    "sld" => out.hidden = attr(e, "show").as_deref() == Some("0"),
                    "Fallback" if is_start => {
                        reader
                            .read_to_end_into(e.name(), &mut skip)
                            .map_err(|e| invalid(format!("XML rusak: {e}")))?;
                    }
                    "sp" | "graphicFrame" if is_start => shapes.push(Shape::default()),
                    "pic" if is_start => picture = Some((None, 0)),
                    "bg" if is_start => in_bg = true,
                    "ph" => {
                        if let Some(s) = shapes.last_mut() {
                            s.kind = match attr(e, "type").as_deref() {
                                Some("title" | "ctrTitle") => ShapeKind::Title,
                                Some("sldNum" | "dt" | "ftr" | "hdr" | "sldImg") => ShapeKind::Skip,
                                _ => ShapeKind::Body,
                            };
                        }
                    }
                    "xfrm" => in_xfrm = is_start,
                    "off" if in_xfrm => {
                        let x = attr(e, "x").and_then(|v| v.parse().ok()).unwrap_or(0);
                        let y = attr(e, "y").and_then(|v| v.parse().ok()).unwrap_or(0);
                        if picture.is_none() {
                            if let Some(s) = shapes.last_mut() {
                                s.pos.get_or_insert((y, x));
                            }
                        }
                    }
                    "ext" if in_xfrm => {
                        if let Some(p) = picture.as_mut() {
                            let cx: i64 = attr(e, "cx").and_then(|v| v.parse().ok()).unwrap_or(0);
                            let cy: i64 = attr(e, "cy").and_then(|v| v.parse().ok()).unwrap_or(0);
                            p.1 = cx.saturating_mul(cy);
                        }
                    }
                    "blip" => {
                        let id = attr(e, "embed");
                        if in_bg {
                            out.background = out.background.take().or(id);
                        } else if let Some(p) = picture.as_mut() {
                            p.0 = p.0.take().or(id);
                        }
                    }
                    "p" if is_start && !shapes.is_empty() => paragraph = Some(String::new()),
                    "t" if is_start && paragraph.is_some() => in_text = true,
                    "br" => {
                        if let Some(p) = paragraph.as_mut() {
                            p.push('\n');
                        }
                    }
                    "tab" => {
                        if let Some(p) = paragraph.as_mut() {
                            p.push(' ');
                        }
                    }
                    _ => {}
                }
            }
            Event::Text(t) if in_text => {
                if let Some(p) = paragraph.as_mut() {
                    p.push_str(&t.xml10_content());
                }
            }
            Event::GeneralRef(entity) if in_text => {
                if let Some(p) = paragraph.as_mut() {
                    if let Some(ch) = entity.resolve_char_ref().ok().flatten() {
                        p.push(ch);
                    } else if let Some(s) = quick_xml::escape::resolve_predefined_entity(&entity) {
                        p.push_str(s);
                    }
                }
            }
            Event::End(ref e) => match e.local_name().as_ref() {
                "t" => in_text = false,
                "xfrm" => in_xfrm = false,
                "bg" => in_bg = false,
                "p" => {
                    if let (Some(text), Some(s)) = (paragraph.take(), shapes.last_mut()) {
                        let text = text.replace('\u{b}', "\n");
                        for line in text.split('\n') {
                            let line = line.split_whitespace().collect::<Vec<_>>().join(" ");
                            if !line.is_empty() {
                                s.paragraphs.push(line);
                            }
                        }
                    }
                }
                "sp" | "graphicFrame" => {
                    if let Some(s) = shapes.pop() {
                        out.shapes.push(s);
                    }
                }
                "pic" => {
                    if let Some((Some(id), area)) = picture.take() {
                        out.pictures.push((id, area));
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

fn image_supported(path: &str) -> bool {
    let ext = path.rsplit('.').next().unwrap_or_default().to_ascii_lowercase();
    matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp")
}

/// Ukuran slide (EMU) dari presentation.xml, untuk menilai gambar "layar penuh".
fn slide_area(xml: &[u8]) -> i64 {
    let mut reader = Reader::from_reader(xml);
    let mut buf = Vec::new();
    while let Ok(event) = reader.read_event_into(&mut buf) {
        match event {
            Event::Start(ref e) | Event::Empty(ref e) if e.local_name().as_ref() == "sldSz" => {
                let cx: i64 = attr(e, "cx").and_then(|v| v.parse().ok()).unwrap_or(0);
                let cy: i64 = attr(e, "cy").and_then(|v| v.parse().ok()).unwrap_or(0);
                return cx.saturating_mul(cy);
            }
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }
    12_192_000 * 6_858_000
}

fn slide_ids(xml: &[u8]) -> Result<Vec<String>> {
    let mut reader = Reader::from_reader(xml);
    let mut buf = Vec::new();
    let mut out = Vec::new();
    loop {
        match reader.read_event_into(&mut buf).map_err(|e| invalid(format!("XML rusak: {e}")))? {
            Event::Start(ref e) | Event::Empty(ref e) if e.local_name().as_ref() == "sldId" => {
                // r:id (relasi), bukan atribut id angka.
                if let Some(id) = e
                    .attributes()
                    .flatten()
                    .find(|a| a.key.local_name().as_ref() == "id" && a.key.prefix().is_some())
                    .map(|a| a.value.to_string())
                {
                    out.push(id);
                }
            }
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }
    Ok(out)
}

/// Latar bergambar dari layout atau master slide, bila slide tidak punya sendiri.
fn inherited_background<R: Read + Seek>(
    archive: &mut Archive<R>,
    part: &str,
    cache: &mut HashMap<String, Option<String>>,
    depth: u8,
) -> Result<Option<String>> {
    if let Some(hit) = cache.get(part) {
        return Ok(hit.clone());
    }
    let rels = relations(archive, part)?;
    let parent = rels
        .values()
        .find(|(_, kind)| kind == "slideLayout" || kind == "slideMaster")
        .map(|(path, _)| path.clone());
    let own = match read_part(archive, part, MAX_XML)? {
        Some(xml) => parse_slide(&xml)?.background,
        None => None,
    };
    let found = match own.and_then(|id| rels.get(&id).map(|(p, _)| p.clone())).filter(|p| image_supported(p)) {
        Some(path) => Some(path),
        None if depth < 2 => match parent {
            Some(parent) => inherited_background(archive, &parent, cache, depth + 1)?,
            None => None,
        },
        None => None,
    };
    cache.insert(part.to_string(), found.clone());
    Ok(found)
}

fn notes_text<R: Read + Seek>(archive: &mut Archive<R>, part: &str) -> Result<Option<String>> {
    let Some(xml) = read_part(archive, part, MAX_XML)? else {
        return Ok(None);
    };
    let notes = parse_slide(&xml)?;
    let text = notes
        .shapes
        .iter()
        .filter(|s| s.kind == ShapeKind::Body)
        .flat_map(|s| s.paragraphs.iter().cloned())
        .collect::<Vec<_>>()
        .join("\n");
    Ok((!text.is_empty()).then_some(text))
}

pub fn read_slides(data: &[u8]) -> Result<Vec<PptSlide>> {
    let mut archive = open(data)?;
    let presentation = "ppt/presentation.xml";
    let xml = read_part(&mut archive, presentation, MAX_XML)?
        .ok_or_else(|| invalid("ppt/presentation.xml tidak ditemukan; pastikan formatnya .pptx, bukan .ppt"))?;
    let full = slide_area(&xml);
    let ids = slide_ids(&xml)?;
    if ids.len() > MAX_SLIDES {
        return Err(invalid(format!("lebih dari {MAX_SLIDES} slide")));
    }
    let rels = relations(&mut archive, presentation)?;
    let mut inherited = HashMap::new();
    let mut out = Vec::new();

    for (index, id) in ids.iter().enumerate() {
        let Some((part, _)) = rels.get(id).cloned() else { continue };
        let Some(xml) = read_part(&mut archive, &part, MAX_XML)? else { continue };
        let mut slide = parse_slide(&xml)?;
        if slide.hidden {
            continue;
        }
        let slide_rels = relations(&mut archive, &part)?;
        let target = |rid: &str| slide_rels.get(rid).map(|(p, _)| p.clone()).filter(|p| image_supported(p));

        // Latar: gambar latar slide, lalu gambar terbesar yang menutupi
        // sebagian besar slide, lalu latar dari layout/master.
        slide.pictures.sort_by_key(|(_, area)| std::cmp::Reverse(*area));
        let image = match slide.background.as_deref().and_then(target) {
            Some(p) => Some(p),
            None => match slide.pictures.iter().find(|(_, area)| *area * 4 >= full).and_then(|(rid, _)| target(rid)) {
                Some(p) => Some(p),
                None => inherited_background(&mut archive, &part, &mut inherited, 0)?,
            },
        };

        let notes = match slide_rels.values().find(|(_, kind)| kind == "notesSlide") {
            Some((notes_part, _)) => notes_text(&mut archive, &notes_part.clone())?,
            None => None,
        };

        // Urutan baca: judul dulu, lalu dari atas ke bawah, kiri ke kanan.
        slide.shapes.retain(|s| s.kind != ShapeKind::Skip && !s.paragraphs.is_empty());
        slide.shapes.sort_by_key(|s| match (s.kind, s.pos) {
            (ShapeKind::Title, _) => (0, (i64::MIN, 0)),
            (_, Some(pos)) => (1, pos),
            (_, None) => (1, (i64::MAX, 0)),
        });
        let mut title = None;
        let mut lines = Vec::new();
        for shape in slide.shapes {
            if shape.kind == ShapeKind::Title && title.is_none() {
                title = Some(shape.paragraphs.join(" "));
            } else {
                lines.extend(shape.paragraphs);
            }
        }
        out.push(PptSlide { number: index + 1, title, lines, notes, image });
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    const P: &str = r#"xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships""#;
    const REL: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

    fn rels(entries: &[(&str, &str, &str)]) -> String {
        let body: String = entries
            .iter()
            .map(|(id, kind, target)| format!(r#"<Relationship Id="{id}" Type="{REL}/{kind}" Target="{target}"/>"#))
            .collect();
        format!(r#"<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{body}</Relationships>"#)
    }

    fn shape(ph: &str, y: i64, paragraphs: &[&str]) -> String {
        let ph = if ph.is_empty() { String::new() } else { format!(r#"<p:ph type="{ph}"/>"#) };
        let body: String = paragraphs.iter().map(|t| format!("<a:p><a:r><a:t>{t}</a:t></a:r></a:p>")).collect();
        format!(
            r#"<p:sp><p:nvSpPr><p:cNvPr id="2" name="s"/><p:cNvSpPr/><p:nvPr>{ph}</p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="{y}"/><a:ext cx="100" cy="100"/></a:xfrm></p:spPr><p:txBody>{body}</p:txBody></p:sp>"#
        )
    }

    fn pptx(slides: &[(&str, &str)], files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut out = Vec::new();
        {
            let mut zip = zip::ZipWriter::new(std::io::Cursor::new(&mut out));
            let opts = zip::write::SimpleFileOptions::default();
            let ids: String = (1..=slides.len()).map(|i| format!(r#"<p:sldId id="{}" r:id="rId{i}"/>"#, 255 + i)).collect();
            zip.start_file("ppt/presentation.xml", opts).unwrap();
            write!(zip, r#"<?xml version="1.0"?><p:presentation {P}><p:sldIdLst>{ids}</p:sldIdLst><p:sldSz cx="1000" cy="1000"/></p:presentation>"#).unwrap();
            let entries: Vec<(String, String)> =
                (1..=slides.len()).map(|i| (format!("rId{i}"), format!("slides/slide{i}.xml"))).collect();
            let refs: Vec<(&str, &str, &str)> = entries.iter().map(|(id, t)| (id.as_str(), "slide", t.as_str())).collect();
            zip.start_file("ppt/_rels/presentation.xml.rels", opts).unwrap();
            zip.write_all(rels(&refs).as_bytes()).unwrap();
            for (i, (body, slide_rels)) in slides.iter().enumerate() {
                zip.start_file(format!("ppt/slides/slide{}.xml", i + 1), opts).unwrap();
                write!(zip, r#"<?xml version="1.0"?>{body}"#).unwrap();
                if !slide_rels.is_empty() {
                    zip.start_file(format!("ppt/slides/_rels/slide{}.xml.rels", i + 1), opts).unwrap();
                    zip.write_all(slide_rels.as_bytes()).unwrap();
                }
            }
            for (name, bytes) in files {
                zip.start_file(*name, opts).unwrap();
                zip.write_all(bytes).unwrap();
            }
            zip.finish().unwrap();
        }
        out
    }

    fn sld(inner: &str, attrs: &str) -> String {
        format!(r#"<p:sld {P}{attrs}><p:cSld>{inner}</p:cSld></p:sld>"#)
    }

    #[test]
    fn reads_titles_text_order_and_backgrounds() {
        let first = sld(
            &format!(
                r#"<p:bg><p:bgPr><a:blipFill><a:blip r:embed="rIdBg"/></a:blipFill></p:bgPr></p:bg><p:spTree>{}{}{}{}</p:spTree>"#,
                shape("", 500, &["Baris bawah"]),
                shape("title", 0, &["Judul &amp; Salam"]),
                shape("", 100, &["P: Baris atas", "J: Jawaban"]),
                shape("sldNum", 900, &["1"]),
            ),
            "",
        );
        let first_rels = rels(&[("rIdBg", "image", "../media/bg.jpg")]);
        let hidden = sld(&format!("<p:spTree>{}</p:spTree>", shape("title", 0, &["Rahasia"])), r#" show="0""#);
        let third = sld(
            &format!(
                r#"<p:spTree><p:pic><p:blipFill><a:blip r:embed="rIdPic"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="900" cy="900"/></a:xfrm></p:spPr></p:pic>{}</p:spTree>"#,
                shape("", 10, &["Teks<a:br/>baris dua"]),
            ),
            "",
        );
        let third_rels = rels(&[("rIdPic", "image", "../media/foto.png")]);
        let file = pptx(
            &[(&first, &first_rels), (&hidden, ""), (&third, &third_rels)],
            &[("ppt/media/bg.jpg", b"jpg"), ("ppt/media/foto.png", b"png")],
        );

        let slides = read_slides(&file).unwrap();
        assert_eq!(slides.len(), 2);
        assert_eq!(slides[0].number, 1);
        assert_eq!(slides[0].title.as_deref(), Some("Judul & Salam"));
        assert_eq!(slides[0].lines, ["P: Baris atas", "J: Jawaban", "Baris bawah"]);
        assert_eq!(slides[0].image.as_deref(), Some("ppt/media/bg.jpg"));
        assert_eq!(slides[1].number, 3);
        assert_eq!(slides[1].title, None);
        assert_eq!(slides[1].lines, ["Teks", "baris dua"]);
        assert_eq!(slides[1].image.as_deref(), Some("ppt/media/foto.png"));
        assert_eq!(read_image(&file, "ppt/media/foto.png").unwrap(), b"png");
    }

    #[test]
    fn ignores_small_pictures_and_unsupported_images() {
        let slide = sld(
            r#"<p:spTree><p:pic><p:blipFill><a:blip r:embed="rIdA"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></a:xfrm></p:spPr></p:pic></p:spTree>"#,
            "",
        );
        let slide_rels = rels(&[("rIdA", "image", "../media/logo.png")]);
        let file = pptx(&[(&slide, &slide_rels)], &[]);
        assert_eq!(read_slides(&file).unwrap()[0].image, None);

        let emf = sld(r#"<p:bg><p:bgPr><a:blipFill><a:blip r:embed="rIdB"/></a:blipFill></p:bgPr></p:bg>"#, "");
        let emf_rels = rels(&[("rIdB", "image", "../media/image1.emf")]);
        let file = pptx(&[(&emf, &emf_rels)], &[]);
        assert_eq!(read_slides(&file).unwrap()[0].image, None);
    }

    #[test]
    fn resolves_relative_targets() {
        assert_eq!(resolve("ppt/slides/slide1.xml", "../media/a.png"), "ppt/media/a.png");
        assert_eq!(resolve("ppt/presentation.xml", "slides/slide2.xml"), "ppt/slides/slide2.xml");
        assert_eq!(resolve("ppt/slides/slide1.xml", "/ppt/media/b.jpg"), "ppt/media/b.jpg");
    }

    #[test]
    fn rejects_non_pptx() {
        assert!(read_slides(b"not a zip").is_err());
    }
}
