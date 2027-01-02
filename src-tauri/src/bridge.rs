//! Jembatan layar proyektor untuk tablet (Android).
//!
//! Di Android hanya ada satu webview Tauri (operator). Layar HDMI ditangani
//! MainActivity dengan `Presentation` berisi WebView biasa yang memuat
//! tampilan proyektor dari server kecil ini di 127.0.0.1. Server hanya
//! melayani perangkat itu sendiri dan hanya membaca. Di desktop server yang sama
//! dinyalakan dari Pengaturan → OBS: OBS memuat `/index.html?window=obs`.
//! Alamatnya:
//!
//! - `/index.html`, `/assets/…`: frontend yang sama (dari aset aplikasi);
//! - `POST /bridge/invoke/<perintah>`: perintah baca yang dipakai proyektor;
//! - `GET /bridge/events?since=n`: event Live/pengaturan/video (long-poll);
//! - `GET /bridge/asset?path=…`: foto/video di folder media (mendukung Range).

use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Listener, Manager, Runtime};

use crate::commands::{MEDIA_CONTROL_EVENT, REMOTE_KEY_EVENT};
use crate::db::Db;
use crate::live::{Live, LIVE_EVENT};
use crate::media::MediaDir;
use crate::settings::SETTINGS_EVENT;

/// Port tetap: MainActivity memuat http://127.0.0.1:47811/index.html?window=output.
pub const BRIDGE_PORT: u16 = 47811;
const MAX_EVENTS: usize = 64;
const POLL_WAIT: Duration = Duration::from_secs(20);
/// Proyektor dianggap terhubung bila menarik event dalam waktu ini.
const CONNECTED_FOR: Duration = Duration::from_secs(30);
const CHUNK: u64 = 1 << 20;

#[derive(Default)]
struct Inner {
    events: Mutex<VecDeque<(u64, String, Value)>>,
    seq: AtomicU64,
    wake: Condvar,
    last_poll: Mutex<Option<Instant>>,
    started: AtomicBool,
    /// Mati = semua permintaan ditolak (pengaturan OBS dimatikan).
    enabled: AtomicBool,
    error: Mutex<Option<String>>,
}

/// Status tampilan OBS untuk layar Pengaturan.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeStatus {
    pub running: bool,
    /// Halaman OBS sedang terbuka (menarik event dalam 30 detik terakhir).
    pub connected: bool,
    pub url: String,
    pub error: Option<String>,
}

#[derive(Default, Clone)]
pub struct Bridge {
    inner: Arc<Inner>,
}

impl Bridge {
    pub fn status(&self) -> BridgeStatus {
        let error = self.inner.error.lock().ok().and_then(|e| e.clone());
        let running = self.inner.enabled.load(Ordering::SeqCst) && self.inner.started.load(Ordering::SeqCst);
        BridgeStatus {
            running,
            connected: running && self.output_connected(),
            url: format!("http://127.0.0.1:{BRIDGE_PORT}/index.html?window=obs"),
            error,
        }
    }

    pub fn disable(&self) {
        self.inner.enabled.store(false, Ordering::SeqCst);
        if let Ok(mut e) = self.inner.error.lock() {
            *e = None;
        }
    }

    pub fn output_connected(&self) -> bool {
        self.inner.last_poll.lock().map(|t| t.is_some_and(|t| t.elapsed() < CONNECTED_FOR)).unwrap_or(false)
    }

    fn push(&self, name: &str, payload: Value) {
        let Ok(mut q) = self.inner.events.lock() else { return };
        let n = self.inner.seq.fetch_add(1, Ordering::SeqCst) + 1;
        q.push_back((n, name.to_string(), payload));
        while q.len() > MAX_EVENTS {
            q.pop_front();
        }
        self.inner.wake.notify_all();
    }

    /// Event sesudah `since`; menunggu sampai ada event baru atau batas waktu.
    fn wait(&self, since: u64) -> (u64, Vec<Value>) {
        if let Ok(mut t) = self.inner.last_poll.lock() {
            *t = Some(Instant::now());
        }
        let current = self.inner.seq.load(Ordering::SeqCst);
        if since == 0 || since > current {
            return (current, vec![]);
        }
        let Ok(q) = self.inner.events.lock() else { return (current, vec![]) };
        let (q, _) = self
            .inner
            .wake
            .wait_timeout_while(q, POLL_WAIT, |_| self.inner.seq.load(Ordering::SeqCst) <= since)
            .unwrap_or_else(|e| e.into_inner());
        let list = q
            .iter()
            .filter(|(n, ..)| *n > since)
            .map(|(_, name, payload)| json!({ "event": name, "payload": payload }))
            .collect();
        (self.inner.seq.load(Ordering::SeqCst), list)
    }
}

/// Menyalakan jembatan. Server dibuka sekali; sesudahnya hanya dinyalakan lagi.
/// Event yang dibutuhkan proyektor diteruskan ke antrean.
pub fn start<R: Runtime>(app: &AppHandle<R>) {
    let bridge = app.state::<Bridge>().inner().clone();
    bridge.inner.enabled.store(true, Ordering::SeqCst);
    if bridge.inner.started.load(Ordering::SeqCst) {
        return;
    }
    let listener = match TcpListener::bind(("127.0.0.1", BRIDGE_PORT)) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("jembatan proyektor: {e}");
            if let Ok(mut slot) = bridge.inner.error.lock() {
                *slot = Some(format!("Port {BRIDGE_PORT} sedang dipakai program lain ({e})."));
            }
            return;
        }
    };
    bridge.inner.started.store(true, Ordering::SeqCst);
    if let Ok(mut slot) = bridge.inner.error.lock() {
        *slot = None;
    }
    for name in [LIVE_EVENT, SETTINGS_EVENT, MEDIA_CONTROL_EVENT] {
        let b = bridge.clone();
        app.listen_any(name, move |e| {
            let payload = serde_json::from_str(e.payload()).unwrap_or(Value::Null);
            b.push(name, payload);
        });
    }
    let app = app.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let (app, bridge) = (app.clone(), bridge.clone());
            std::thread::spawn(move || {
                let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
                let _ = stream.set_write_timeout(Some(Duration::from_secs(30)));
                if let Err(e) = handle(&stream, &app, &bridge) {
                    if e.kind() != std::io::ErrorKind::BrokenPipe {
                        eprintln!("jembatan proyektor: {e}");
                    }
                }
            });
        }
    });
}

struct Request {
    method: String,
    path: String,
    query: String,
    range: Option<String>,
    host: String,
    origin: Option<String>,
    body: Vec<u8>,
}

/// Hanya halaman dari server ini sendiri. Situs lain yang terbuka di browser
/// komputer yang sama ditolak (Origin asing, atau nama domain yang diarahkan ke 127.0.0.1).
fn is_local(host: &str, origin: Option<&str>) -> bool {
    let hosts = [format!("127.0.0.1:{BRIDGE_PORT}"), format!("localhost:{BRIDGE_PORT}")];
    hosts.iter().any(|h| h == host) && origin.is_none_or(|o| hosts.iter().any(|h| o == format!("http://{h}")))
}

fn read_request(stream: &TcpStream) -> Option<Request> {
    let mut reader = BufReader::new(stream.take(1 << 20));
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let mut parts = line.split_whitespace();
    let method = parts.next()?.to_string();
    let target = parts.next()?.to_string();
    let (path, query) = target.split_once('?').map_or((target.clone(), String::new()), |(p, q)| (p.into(), q.into()));
    let (mut length, mut range, mut host, mut origin) = (0usize, None, String::new(), None);
    loop {
        line.clear();
        if reader.read_line(&mut line).ok()? == 0 {
            return None;
        }
        let l = line.trim_end();
        if l.is_empty() {
            break;
        }
        if let Some((name, value)) = l.split_once(':') {
            match name.trim().to_ascii_lowercase().as_str() {
                "content-length" => length = value.trim().parse().ok()?,
                "host" => host = value.trim().to_ascii_lowercase(),
                "origin" => origin = Some(value.trim().to_ascii_lowercase()),
                "range" => range = Some(value.trim().to_string()),
                _ => {}
            }
        }
    }
    let mut body = vec![0; length.min(64 * 1024)];
    reader.read_exact(&mut body).ok()?;
    Some(Request { method, path, query, range, host, origin, body })
}

fn head(stream: &mut &TcpStream, status: u16, kind: &str, len: u64, extra: &[(&str, String)]) -> std::io::Result<()> {
    let reason = match status {
        200 => "OK",
        206 => "Partial Content",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        416 => "Range Not Satisfiable",
        _ => "Error",
    };
    let mut h = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: {kind}\r\nContent-Length: {len}\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n"
    );
    for (k, v) in extra {
        h.push_str(&format!("{k}: {v}\r\n"));
    }
    h.push_str("\r\n");
    stream.write_all(h.as_bytes())
}

fn respond(mut stream: &TcpStream, status: u16, kind: &str, body: &[u8]) -> std::io::Result<()> {
    head(&mut stream, status, kind, body.len() as u64, &[])?;
    stream.write_all(body)?;
    stream.flush()
}

fn json_ok(stream: &TcpStream, value: &Value) -> std::io::Result<()> {
    respond(stream, 200, "application/json; charset=utf-8", value.to_string().as_bytes())
}

fn query_param(query: &str, key: &str) -> Option<String> {
    query.split('&').find_map(|kv| {
        let (k, v) = kv.split_once('=')?;
        (k == key).then(|| percent_decode(v))
    })
}

pub fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = bytes.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok());
        match (bytes[i], hex) {
            (b'%', Some(b)) => {
                out.push(b);
                i += 3;
            }
            (b'+', _) => {
                out.push(b' ');
                i += 1;
            }
            (b, _) => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn handle<R: Runtime>(stream: &TcpStream, app: &AppHandle<R>, bridge: &Bridge) -> std::io::Result<()> {
    let Some(req) = read_request(stream) else { return Ok(()) };
    if !bridge.inner.enabled.load(Ordering::SeqCst) || !is_local(&req.host, req.origin.as_deref()) {
        return respond(stream, 403, "text/plain; charset=utf-8", b"forbidden");
    }
    match (req.method.as_str(), req.path.as_str()) {
        ("GET", "/bridge/events") => {
            let since = query_param(&req.query, "since").and_then(|s| s.parse().ok()).unwrap_or(0);
            let (seq, events) = bridge.wait(since);
            json_ok(stream, &json!({ "seq": seq, "events": events }))
        }
        ("POST", path) if path.starts_with("/bridge/invoke/") => {
            let args: Value = serde_json::from_slice(&req.body).unwrap_or(Value::Null);
            match invoke(app, &path["/bridge/invoke/".len()..], &args) {
                Ok(v) => json_ok(stream, &v),
                Err(e) => respond(stream, 400, "text/plain; charset=utf-8", e.as_bytes()),
            }
        }
        ("GET", "/bridge/asset") => {
            let Some(path) = query_param(&req.query, "path") else { return respond(stream, 400, "text/plain", b"path") };
            serve_media(stream, app, Path::new(&path), req.range.as_deref())
        }
        ("GET", path) => serve_app(stream, app, path),
        _ => respond(stream, 404, "text/plain", b"not found"),
    }
}

/// Hanya perintah baca yang dibutuhkan tampilan proyektor.
fn invoke<R: Runtime>(app: &AppHandle<R>, cmd: &str, args: &Value) -> Result<Value, String> {
    let to = |v: serde_json::Result<Value>| v.map_err(|e| e.to_string());
    let err = |e: crate::error::Error| e.to_string();
    match cmd {
        "live_get" => to(serde_json::to_value(app.state::<Live>().lock().clone())),
        "settings_get" => {
            let mut all = crate::settings::all(&app.state::<Db>().lock()).map_err(err)?;
            all.remove("remote_pin");
            to(serde_json::to_value(all))
        }
        "custom_themes_list" => to(serde_json::to_value(crate::custom_theme::list(&app.state::<Db>().lock()).map_err(err)?)),
        "media_list" => {
            let dir = app.state::<MediaDir>().0.clone();
            to(serde_json::to_value(crate::media::list(&app.state::<Db>().lock(), &dir).map_err(err)?))
        }
        // Kendali slide hanya dari layar HDMI tablet; halaman OBS hanya melihat.
        "remote_key" if cfg!(mobile) || std::env::var_os("RISEN_BRIDGE").is_some() => {
            let key = args.get("key").and_then(Value::as_str).unwrap_or_default().to_string();
            app.emit_to("main", REMOTE_KEY_EVENT, key).map_err(|e| e.to_string())?;
            Ok(Value::Null)
        }
        "display_status" => Ok(json!({ "monitorCount": 2, "extended": true, "outputOpen": true, "outputFullscreen": true, "outputMonitor": "HDMI" })),
        // Tidak ada jendela yang bisa diubah di layar HDMI.
        "output_windowed" | "output_fullscreen" => Ok(Value::Null),
        _ => Err(format!("perintah {cmd} tidak tersedia di layar proyektor")),
    }
}

fn serve_app<R: Runtime>(stream: &TcpStream, app: &AppHandle<R>, path: &str) -> std::io::Result<()> {
    let path = if path == "/" { "/index.html" } else { path };
    match app.asset_resolver().get(path.to_string()) {
        Some(asset) => respond(stream, 200, &asset.mime_type, &asset.bytes),
        None => respond(stream, 404, "text/plain", b"not found"),
    }
}

fn media_kind(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).as_deref() {
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("png") => "image/png",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        Some("bmp") => "image/bmp",
        Some("mp4" | "m4v") => "video/mp4",
        Some("webm") => "video/webm",
        _ => "application/octet-stream",
    }
}

/// File di folder media saja (jalur lain ditolak), dengan dukungan Range untuk video.
fn serve_media<R: Runtime>(stream: &TcpStream, app: &AppHandle<R>, path: &Path, range: Option<&str>) -> std::io::Result<()> {
    let root: PathBuf = app.state::<MediaDir>().0.canonicalize().unwrap_or_default();
    let Ok(file_path) = path.canonicalize() else { return respond(stream, 404, "text/plain", b"not found") };
    if root.as_os_str().is_empty() || !file_path.starts_with(&root) {
        return respond(stream, 403, "text/plain", b"forbidden");
    }
    let mut file = std::fs::File::open(&file_path)?;
    let size = file.metadata()?.len();
    let kind = media_kind(&file_path);
    let (status, start, end) = match range.and_then(|r| parse_range(r, size)) {
        Some((s, e)) => (206, s, e),
        None if range.is_some() && size > 0 => {
            let mut s = stream;
            return head(&mut s, 416, "text/plain", 0, &[("Content-Range", format!("bytes */{size}"))]);
        }
        None => (200, 0, size.saturating_sub(1)),
    };
    let len = if size == 0 { 0 } else { end - start + 1 };
    let mut extra = vec![("Accept-Ranges", "bytes".to_string())];
    if status == 206 {
        extra.push(("Content-Range", format!("bytes {start}-{end}/{size}")));
    }
    let mut out = stream;
    head(&mut out, status, kind, len, &extra)?;
    file.seek(SeekFrom::Start(start))?;
    let mut left = len;
    let mut buf = vec![0u8; CHUNK.min(len.max(1)) as usize];
    while left > 0 {
        let want = buf.len().min(left as usize);
        let n = file.read(&mut buf[..want])?;
        if n == 0 {
            break;
        }
        out.write_all(&buf[..n])?;
        left -= n as u64;
    }
    out.flush()
}

/// "bytes=a-b" / "bytes=a-" / "bytes=-n" → (awal, akhir) inklusif.
fn parse_range(header: &str, size: u64) -> Option<(u64, u64)> {
    let spec = header.strip_prefix("bytes=")?.split(',').next()?.trim();
    let (a, b) = spec.split_once('-')?;
    if size == 0 {
        return None;
    }
    let (start, end) = match (a.trim(), b.trim()) {
        ("", n) => {
            let n: u64 = n.parse().ok()?;
            (size.saturating_sub(n), size - 1)
        }
        (s, "") => (s.parse().ok()?, size - 1),
        (s, e) => (s.parse().ok()?, e.parse::<u64>().ok()?.min(size - 1)),
    };
    (start <= end && start < size).then_some((start, end))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ranges() {
        assert_eq!(parse_range("bytes=0-99", 1000), Some((0, 99)));
        assert_eq!(parse_range("bytes=900-", 1000), Some((900, 999)));
        assert_eq!(parse_range("bytes=-100", 1000), Some((900, 999)));
        assert_eq!(parse_range("bytes=0-5000", 1000), Some((0, 999)));
        assert_eq!(parse_range("bytes=2000-", 1000), None);
        assert_eq!(parse_range("items=0-1", 1000), None);
    }

    #[test]
    fn only_its_own_pages() {
        assert!(is_local("127.0.0.1:47811", None));
        assert!(is_local("localhost:47811", Some("http://localhost:47811")));
        assert!(!is_local("127.0.0.1:47811", Some("https://situs-lain.example")));
        assert!(!is_local("situs-lain.example:47811", None));
        assert!(!is_local("", None));
    }

    #[test]
    fn decodes_query() {
        assert_eq!(percent_decode("%2Fdata%2Fmedia%2Fa%20b.jpg"), "/data/media/a b.jpg");
        assert_eq!(percent_decode("100%"), "100%");
        assert_eq!(query_param("since=5&x=1", "since").as_deref(), Some("5"));
    }

    #[test]
    fn events_after_since() {
        let b = Bridge::default();
        assert_eq!(b.wait(0).0, 0);
        b.push(LIVE_EVENT, json!({ "mode": "black" }));
        b.push(SETTINGS_EVENT, Value::Null);
        let (seq, list) = b.wait(1);
        assert_eq!(seq, 2);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0]["event"], SETTINGS_EVENT);
        assert!(b.output_connected());
    }
}
