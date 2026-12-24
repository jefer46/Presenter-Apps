//! Remote lewat jaringan lokal: ponsel Android (aplikasi RISEN Remote atau
//! peramban biasa) mengendalikan presentasi lewat Wi-Fi yang sama.
//!
//! - Server HTTP kecil tanpa dependensi tambahan, hanya aktif bila dinyalakan
//!   di Pengaturan. Setiap ponsel harus memasukkan PIN 6 angka; setelah itu
//!   ia memegang token acak yang hilang saat PIN diganti atau aplikasi ditutup.
//! - `GET /api/state` memakai long-poll: jawaban datang begitu slide berubah.
//! - Perintah ponsel diteruskan ke jendela operator sebagai tombol (sama
//!   seperti clicker), jadi perilakunya selalu sama dengan keyboard.
//! - Penemuan otomatis: aplikasi Android menyiarkan "RISEN-DISCOVER" lewat
//!   UDP dan komputer menjawab dengan nama dan port-nya.
//!
//! Permintaan berasal dari jaringan: ukuran kepala dan isi dibatasi, waktu
//! baca dibatasi, jumlah koneksi dibatasi, dan PIN dikunci sementara setelah
//! beberapa kali salah.

use std::collections::HashSet;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::error::{Error, Result};
use crate::live::{Live, LiveSlide};

pub const DEFAULT_PORT: u16 = 8765;
/// Port UDP penemuan otomatis (tetap, agar aplikasi Android tahu ke mana bertanya).
pub const DISCOVERY_PORT: u16 = 8766;
pub const REMOTE_SHOW_EVENT: &str = "remote://show";
const REMOTE_KEY_EVENT: &str = crate::commands::REMOTE_KEY_EVENT;

const MAX_HEAD: usize = 8 * 1024;
const MAX_BODY: usize = 4 * 1024;
const MAX_SNAPSHOT: usize = 2 * 1024 * 1024;
const MAX_CONNECTIONS: usize = 32;
const LONG_POLL: Duration = Duration::from_secs(20);
const MAX_FAILURES: u32 = 5;
const LOCKOUT: Duration = Duration::from_secs(60);

const PAGE: &str = include_str!("../remote/index.html");
const SCRIPT: &str = include_str!("../remote/remote.js");
const ICON: &[u8] = include_bytes!("../icons/128x128.png");
const MANIFEST: &str = r##"{"name":"RISEN Remote","short_name":"RISEN","start_url":"/","display":"standalone","background_color":"#0d1220","theme_color":"#0d1220","icons":[{"src":"/icon.png","sizes":"128x128","type":"image/png"}]}"##;

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|p| p.into_inner())
}

fn random_bytes<const N: usize>() -> [u8; N] {
    let mut buf = [0u8; N];
    if getrandom::fill(&mut buf).is_err() {
        // Cadangan yang sangat jarang terpakai: waktu + alamat tumpukan.
        let seed = Instant::now().elapsed().as_nanos() ^ (&buf as *const _ as u128);
        for (i, b) in buf.iter_mut().enumerate() {
            *b = (seed >> ((i % 16) * 8)) as u8 ^ (i as u8).wrapping_mul(151);
        }
    }
    buf
}

pub fn new_pin() -> String {
    let n = u32::from_le_bytes(random_bytes::<4>()) % 1_000_000;
    format!("{n:06}")
}

fn new_token() -> String {
    random_bytes::<16>().iter().map(|b| format!("{b:02x}")).collect()
}

/// Bagian bersama antara server, operator (snapshot), dan perubahan Live.
#[derive(Default)]
pub struct Shared {
    version: Mutex<u64>,
    changed: Condvar,
    /// Susunan ibadah yang sedang dibuka operator (dikirim dari frontend).
    snapshot: Mutex<Value>,
    pin: Mutex<String>,
    tokens: Mutex<HashSet<String>>,
    failures: Mutex<(u32, Option<Instant>)>,
    connections: AtomicUsize,
}

impl Shared {
    pub fn bump(&self) {
        *lock(&self.version) += 1;
        self.changed.notify_all();
    }

    fn wait_newer(&self, since: u64, stop: &AtomicBool) -> u64 {
        let deadline = Instant::now() + LONG_POLL;
        let mut version = lock(&self.version);
        while *version <= since && !stop.load(Ordering::Relaxed) {
            let left = deadline.saturating_duration_since(Instant::now());
            if left.is_zero() {
                break;
            }
            version = self
                .changed
                .wait_timeout(version, left.min(Duration::from_millis(500)))
                .unwrap_or_else(|p| p.into_inner())
                .0;
        }
        *version
    }

    fn authorized(&self, token: Option<&str>) -> bool {
        token.is_some_and(|t| lock(&self.tokens).contains(t))
    }

    fn login(&self, pin: &str) -> std::result::Result<String, (u16, String)> {
        let mut failures = lock(&self.failures);
        if let Some(until) = failures.1 {
            if Instant::now() < until {
                let secs = until.saturating_duration_since(Instant::now()).as_secs() + 1;
                return Err((429, format!("Terlalu banyak PIN salah. Coba lagi dalam {secs} detik.")));
            }
            *failures = (0, None);
        }
        let expected = lock(&self.pin).clone();
        if expected.len() == 6 && pin.trim() == expected {
            *failures = (0, None);
            let token = new_token();
            let mut tokens = lock(&self.tokens);
            if tokens.len() > 64 {
                tokens.clear();
            }
            tokens.insert(token.clone());
            Ok(token)
        } else {
            failures.0 += 1;
            if failures.0 >= MAX_FAILURES {
                failures.1 = Some(Instant::now() + LOCKOUT);
            }
            Err((401, "PIN salah.".into()))
        }
    }
}

struct Running {
    port: u16,
    stop: Arc<AtomicBool>,
}

/// Status yang ditampilkan di Pengaturan.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteStatus {
    pub running: bool,
    pub port: u16,
    pub pin: String,
    /// Alamat untuk diketik di ponsel, mis. "192.168.1.5:8765".
    pub addresses: Vec<String>,
    pub error: Option<String>,
}

#[derive(Default)]
pub struct Remote {
    pub shared: Arc<Shared>,
    running: Mutex<Option<Running>>,
    error: Mutex<Option<String>>,
}

/// Alamat IP komputer di jaringan lokal (antarmuka yang dipakai ke luar).
fn lan_addresses() -> Vec<String> {
    let mut out = Vec::new();
    for probe in ["192.168.255.255:9", "10.255.255.255:9", "8.8.8.8:80"] {
        if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
            if sock.connect(probe).is_ok() {
                if let Ok(SocketAddr::V4(addr)) = sock.local_addr() {
                    let ip = addr.ip();
                    if !ip.is_loopback() && !ip.is_unspecified() && !out.contains(&ip.to_string()) {
                        out.push(ip.to_string());
                    }
                }
            }
        }
    }
    out
}

fn computer_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| "RISEN".into())
        .chars()
        .take(40)
        .collect()
}

impl Remote {
    pub fn set_pin(&self, pin: &str) {
        *lock(&self.shared.pin) = pin.to_string();
        lock(&self.shared.tokens).clear();
    }

    pub fn publish(&self, snapshot: Value) {
        *lock(&self.shared.snapshot) = snapshot;
        self.shared.bump();
    }

    pub fn status(&self) -> RemoteStatus {
        let running = lock(&self.running);
        let port = running.as_ref().map_or(0, |r| r.port);
        RemoteStatus {
            running: running.is_some(),
            port,
            pin: lock(&self.shared.pin).clone(),
            addresses: if running.is_some() {
                lan_addresses().into_iter().map(|ip| format!("{ip}:{port}")).collect()
            } else {
                Vec::new()
            },
            error: lock(&self.error).clone(),
        }
    }

    pub fn stop(&self) {
        if let Some(r) = lock(&self.running).take() {
            r.stop.store(true, Ordering::Relaxed);
            self.shared.changed.notify_all();
        }
        lock(&self.shared.tokens).clear();
    }

    pub fn start<R: Runtime>(&self, app: &AppHandle<R>, port: u16) {
        self.stop();
        *lock(&self.error) = None;
        let listener = match TcpListener::bind(("0.0.0.0", port)) {
            Ok(l) => l,
            Err(e) => {
                *lock(&self.error) = Some(format!("Port {port} tidak bisa dipakai: {e}"));
                return;
            }
        };
        let _ = listener.set_nonblocking(true);
        let stop = Arc::new(AtomicBool::new(false));
        *lock(&self.running) = Some(Running { port, stop: stop.clone() });

        let shared = self.shared.clone();
        let app_http = app.clone();
        let stop_http = stop.clone();
        std::thread::spawn(move || accept_loop(listener, shared, app_http, stop_http));
        std::thread::spawn(move || discovery_loop(port, stop));
    }
}

fn accept_loop<R: Runtime>(listener: TcpListener, shared: Arc<Shared>, app: AppHandle<R>, stop: Arc<AtomicBool>) {
    while !stop.load(Ordering::Relaxed) {
        match listener.accept() {
            Ok((stream, _)) => {
                if shared.connections.load(Ordering::Relaxed) >= MAX_CONNECTIONS {
                    let _ = respond(&stream, 503, "text/plain", b"busy", &[]);
                    continue;
                }
                shared.connections.fetch_add(1, Ordering::Relaxed);
                let (shared, app, stop) = (shared.clone(), app.clone(), stop.clone());
                std::thread::spawn(move || {
                    let _ = stream.set_nonblocking(false);
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
                    let _ = stream.set_write_timeout(Some(Duration::from_secs(10)));
                    let _ = handle(&stream, &shared, &app, &stop);
                    shared.connections.fetch_sub(1, Ordering::Relaxed);
                });
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(60)),
            Err(_) => std::thread::sleep(Duration::from_millis(200)),
        }
    }
}

fn discovery_loop(port: u16, stop: Arc<AtomicBool>) {
    let Ok(sock) = UdpSocket::bind(("0.0.0.0", DISCOVERY_PORT)) else { return };
    let _ = sock.set_read_timeout(Some(Duration::from_millis(500)));
    let mut buf = [0u8; 64];
    while !stop.load(Ordering::Relaxed) {
        if let Ok((n, from)) = sock.recv_from(&mut buf) {
            if &buf[..n] == b"RISEN-DISCOVER" {
                let reply = json!({ "app": "risen", "name": computer_name(), "port": port }).to_string();
                let _ = sock.send_to(reply.as_bytes(), from);
            }
        }
    }
}

struct Request {
    method: String,
    path: String,
    query: String,
    token: Option<String>,
    body: Vec<u8>,
}

fn read_request(stream: &TcpStream) -> Option<Request> {
    let mut reader = BufReader::new(stream.take((MAX_HEAD + MAX_BODY) as u64));
    let mut head = 0usize;
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    head += line.len();
    let mut parts = line.split_whitespace();
    let method = parts.next()?.to_string();
    let target = parts.next()?.to_string();
    let (path, query) = target.split_once('?').map_or((target.clone(), String::new()), |(p, q)| (p.into(), q.into()));
    let mut length = 0usize;
    let mut token = None;
    loop {
        line.clear();
        if reader.read_line(&mut line).ok()? == 0 {
            return None;
        }
        head += line.len();
        if head > MAX_HEAD {
            return None;
        }
        let l = line.trim_end();
        if l.is_empty() {
            break;
        }
        if let Some((name, value)) = l.split_once(':') {
            let value = value.trim();
            match name.trim().to_ascii_lowercase().as_str() {
                "content-length" => length = value.parse().ok()?,
                "authorization" => token = value.strip_prefix("Bearer ").map(|t| t.trim().to_string()),
                _ => {}
            }
        }
    }
    if length > MAX_BODY {
        return None;
    }
    let mut body = vec![0; length];
    reader.read_exact(&mut body).ok()?;
    Some(Request { method, path, query, token, body })
}

fn respond(mut stream: &TcpStream, status: u16, kind: &str, body: &[u8], extra: &[(&str, &str)]) -> std::io::Result<()> {
    let reason = match status {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        401 => "Unauthorized",
        404 => "Not Found",
        405 => "Method Not Allowed",
        429 => "Too Many Requests",
        _ => "Service Unavailable",
    };
    let mut head = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n",
        body.len()
    );
    for (k, v) in extra {
        head.push_str(&format!("{k}: {v}\r\n"));
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes())?;
    stream.write_all(body)?;
    stream.flush()
}

fn json_response(stream: &TcpStream, status: u16, value: &Value) -> std::io::Result<()> {
    respond(stream, status, "application/json; charset=utf-8", value.to_string().as_bytes(), &[])
}

/// Teks slide tanpa penanda format (`**tebal**`, `*miring*`, `{#rrggbb|warna}`, …;
/// lihat src/lib/richText.ts): remote hanya menampilkan teks polos.
fn strip_inline(text: &str) -> String {
    text.split('\n').map(strip_line).collect::<Vec<_>>().join("\n")
}

fn strip_line(line: &str) -> String {
    const TOGGLES: [&str; 5] = ["**", "__", "~~", "==", "*"];
    let mut out = String::new();
    let mut active = [false; 5];
    let mut colors = 0usize;
    let mut i = 0;
    'outer: while i < line.len() {
        let rest = &line[i..];
        let ch = rest.chars().next().unwrap_or(' ');
        if ch == '\\' {
            if let Some(next) = rest[1..].chars().next() {
                if "*_~={}|\\".contains(next) {
                    out.push(next);
                    i += 1 + next.len_utf8();
                    continue;
                }
            }
        }
        for (k, marker) in TOGGLES.iter().enumerate() {
            if !rest.starts_with(marker) {
                continue;
            }
            let after = &rest[marker.len()..];
            let mut tail = after.chars();
            let opens = tail.next().is_some_and(|c| !c.is_whitespace()) && tail.as_str().contains(marker);
            if active[k] || opens {
                active[k] = !active[k];
            } else {
                out.push_str(marker);
            }
            i += marker.len();
            continue 'outer;
        }
        let bytes = rest.as_bytes();
        if ch == '{' && bytes.len() >= 9 && bytes[1] == b'#' && bytes[8] == b'|' && bytes[2..8].iter().all(u8::is_ascii_hexdigit) && rest[9..].contains('}') {
            colors += 1;
            i += 9;
            continue;
        }
        if ch == '}' && colors > 0 {
            colors -= 1;
            i += 1;
            continue;
        }
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn slide_json(slide: &Option<LiveSlide>) -> Value {
    match slide {
        // Halaman Warta Jemaat berisi JSON tampilan; remote cukup menampilkan namanya.
        Some(s) if s.layout.as_deref() == Some("warta") => json!({ "title": s.title, "label": s.label, "text": s.label }),
        Some(s) => json!({ "title": s.title, "label": s.label, "text": strip_inline(&s.text) }),
        None => Value::Null,
    }
}

fn state_json<R: Runtime>(app: &AppHandle<R>, shared: &Shared, version: u64) -> Value {
    let live = app.state::<Live>();
    let live = live.lock();
    json!({
        "version": version,
        "live": {
            "mode": live.mode,
            "slide": slide_json(&live.slide),
            "next": slide_json(&live.next),
            "message": live.message,
        },
        "service": *lock(&shared.snapshot),
    })
}

#[derive(Deserialize)]
struct Login {
    pin: String,
}

#[derive(Deserialize)]
struct Command {
    action: String,
    key: Option<String>,
    index: Option<u32>,
}

fn handle<R: Runtime>(stream: &TcpStream, shared: &Shared, app: &AppHandle<R>, stop: &AtomicBool) -> std::io::Result<()> {
    let Some(req) = read_request(stream) else {
        return respond(stream, 400, "text/plain", b"bad request", &[]);
    };
    match (req.method.as_str(), req.path.as_str()) {
        ("GET", "/" | "/index.html") => respond(
            stream,
            200,
            "text/html; charset=utf-8",
            PAGE.as_bytes(),
            &[("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:")],
        ),
        ("GET", "/remote.js") => respond(stream, 200, "text/javascript; charset=utf-8", SCRIPT.as_bytes(), &[]),
        ("GET", "/icon.png") => respond(stream, 200, "image/png", ICON, &[]),
        ("GET", "/manifest.webmanifest") => respond(stream, 200, "application/manifest+json", MANIFEST.as_bytes(), &[]),
        ("POST", "/api/login") => match serde_json::from_slice::<Login>(&req.body) {
            Ok(login) => match shared.login(&login.pin) {
                Ok(token) => json_response(stream, 200, &json!({ "token": token, "name": computer_name() })),
                Err((status, message)) => json_response(stream, status, &json!({ "error": message })),
            },
            Err(_) => json_response(stream, 400, &json!({ "error": "Permintaan tidak sah." })),
        },
        (_, path) if path.starts_with("/api/") && !shared.authorized(req.token.as_deref()) => {
            json_response(stream, 401, &json!({ "error": "Masukkan PIN." }))
        }
        ("GET", "/api/state") => {
            let since = req
                .query
                .split('&')
                .find_map(|kv| kv.strip_prefix("since="))
                .and_then(|v| v.parse::<u64>().ok());
            let version = match since {
                Some(since) => shared.wait_newer(since, stop),
                None => *lock(&shared.version),
            };
            json_response(stream, 200, &state_json(app, shared, version))
        }
        ("POST", "/api/command") => {
            let Ok(cmd) = serde_json::from_slice::<Command>(&req.body) else {
                return json_response(stream, 400, &json!({ "error": "Perintah tidak sah." }));
            };
            let key = match cmd.action.as_str() {
                "next" => Some("ArrowRight"),
                "prev" => Some("ArrowLeft"),
                "black" => Some("b"),
                "clear" => Some("c"),
                "logo" => Some("l"),
                _ => None,
            };
            let sent = match (key, cmd.action.as_str()) {
                (Some(key), _) => app.emit_to("main", REMOTE_KEY_EVENT, key).is_ok(),
                (None, "show") => match (cmd.key.filter(|k| k.len() <= 64), cmd.index.filter(|i| *i < 10_000)) {
                    (Some(key), Some(index)) => app.emit_to("main", REMOTE_SHOW_EVENT, json!({ "key": key, "index": index })).is_ok(),
                    _ => false,
                },
                _ => false,
            };
            if sent {
                respond(stream, 204, "text/plain", b"", &[])
            } else {
                json_response(stream, 400, &json!({ "error": "Perintah tidak dikenal." }))
            }
        }
        ("GET" | "POST", _) => respond(stream, 404, "text/plain", b"not found", &[]),
        _ => respond(stream, 405, "text/plain", b"method not allowed", &[]),
    }
}

/// Snapshot dari operator: dibatasi ukurannya sebelum disimpan.
pub fn parse_snapshot(json: &str) -> Result<Value> {
    if json.len() > MAX_SNAPSHOT {
        return Err(Error::Invalid("Data ibadah terlalu besar untuk remote".into()));
    }
    serde_json::from_str(json).map_err(|e| Error::Invalid(format!("Data remote tidak sah: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remote_text_has_no_format_markers() {
        assert_eq!(strip_inline("P: **Tuhan** *baik*\n{#e11d48|kasih} ==Nya== ~~x~~ __y__"), "P: Tuhan baik\nkasih Nya x y");
        assert_eq!(strip_inline("5 * 3 = 15 \\* ok {kurung}"), "5 * 3 = 15 * ok {kurung}");
        assert_eq!(strip_inline("Yesus ❤ **kasih** ü"), "Yesus ❤ kasih ü");
    }

    #[test]
    fn pins_have_six_digits() {
        for _ in 0..50 {
            let pin = new_pin();
            assert_eq!(pin.len(), 6);
            assert!(pin.chars().all(|c| c.is_ascii_digit()));
        }
        assert_eq!(new_token().len(), 32);
    }

    #[test]
    fn login_checks_pin_and_locks_after_failures() {
        let shared = Shared::default();
        *lock(&shared.pin) = "123456".into();
        let token = shared.login("123456").unwrap();
        assert!(shared.authorized(Some(&token)));
        assert!(!shared.authorized(Some("nope")));
        assert!(!shared.authorized(None));
        for _ in 0..MAX_FAILURES {
            assert_eq!(shared.login("000000").unwrap_err().0, 401);
        }
        // Terkunci: PIN benar pun ditolak sementara.
        assert_eq!(shared.login("123456").unwrap_err().0, 429);
    }

    #[test]
    fn empty_pin_never_logs_in() {
        let shared = Shared::default();
        assert!(shared.login("").is_err());
    }

    #[test]
    fn long_poll_returns_when_version_changes() {
        let shared = Arc::new(Shared::default());
        let stop = AtomicBool::new(false);
        let s = shared.clone();
        let t = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(50));
            s.bump();
        });
        let start = Instant::now();
        assert_eq!(shared.wait_newer(0, &stop), 1);
        assert!(start.elapsed() < Duration::from_secs(5));
        t.join().unwrap();
    }
}
