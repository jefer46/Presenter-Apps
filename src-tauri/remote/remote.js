// RISEN Remote: kendali presentasi dari ponsel lewat Wi-Fi yang sama.
// Disajikan oleh aplikasi komputer; juga dimuat oleh aplikasi Android.
"use strict";

const TOKEN_KEY = "risen.token";
const EN = {
  pinHelp: "Enter the PIN shown in the desktop app: Tools → Settings → Phone remote.",
  Hubungkan: "Connect",
  "Ganti komputer": "Change computer",
  "Tampil sekarang": "On screen now",
  Berikutnya: "Next",
  Hitam: "Black",
  Kosongkan: "Clear",
  Logo: "Logo",
  "Susunan ibadah": "Order of service",
  noService: "No service is open on the computer.",
  Keluar: "Sign out",
  "PIN salah.": "Wrong PIN.",
  "Terputus, mencoba lagi…": "Disconnected, retrying…",
  Terhubung: "Connected",
  "LAYAR HITAM": "BLACK",
  "TEKS DISEMBUNYIKAN": "TEXT HIDDEN",
  LOGO: "LOGO",
  "HITUNG MUNDUR": "COUNTDOWN",
  Lagu: "Song",
  Liturgi: "Liturgy",
  Alkitab: "Bible",
  Sampul: "Cover",
  Penutup: "Closing",
};
// Teks Indonesia untuk kunci yang bukan kalimat.
const ID = {
  pinHelp: "Masukkan PIN yang tampil di aplikasi komputer: Alat → Pengaturan → Remote HP.",
  noService: "Belum ada ibadah dibuka di komputer.",
};
let lang = "id";
const tr = (s) => (lang === "en" ? EN[s] : ID[s]) || ID[s] || s;

const $ = (id) => document.getElementById(id);
let token = localStorage.getItem(TOKEN_KEY);
let version = null;
let state = null;
let open = new Set();
let lastLiveKey = null;
let lastLiveSpot = null;
let polling = false;

function applyLang() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = tr(el.dataset.t);
}

function show(view) {
  $("login").hidden = view !== "login";
  $("app").hidden = view !== "app";
  if (view === "login") setTimeout(() => $("pin").focus(), 50);
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, { ...options, headers });
  if (res.status === 401 && path !== "/api/login") {
    token = null;
    localStorage.removeItem(TOKEN_KEY);
    show("login");
    throw new Error("unauthorized");
  }
  return res;
}

async function login() {
  const pin = $("pin").value.trim();
  $("login-error").textContent = "";
  if (!/^\d{6}$/.test(pin)) return;
  try {
    const res = await api("/api/login", { method: "POST", body: JSON.stringify({ pin }) });
    const data = await res.json();
    if (!res.ok) {
      $("login-error").textContent = tr(data.error || "PIN salah.");
      return;
    }
    token = data.token;
    localStorage.setItem(TOKEN_KEY, token);
    $("pin").value = "";
    start();
  } catch (e) {
    $("login-error").textContent = String(e.message || e);
  }
}

function buzz() {
  if (navigator.vibrate) navigator.vibrate(12);
}

async function command(action, extra = {}) {
  buzz();
  try {
    await api("/api/command", { method: "POST", body: JSON.stringify({ action, ...extra }) });
  } catch {
    /* status koneksi diperbarui oleh polling */
  }
}
// Dipanggil aplikasi Android untuk tombol volume.
window.risenKey = (action) => command(action);

function setConn(ok) {
  const dot = $("conn");
  dot.className = `dot ${ok ? "ok" : "bad"}`;
  dot.title = tr(ok ? "Terhubung" : "Terputus, mencoba lagi…");
}

const MODE = { black: "LAYAR HITAM", clear: "TEKS DISEMBUNYIKAN", logo: "LOGO", countdown: "HITUNG MUNDUR" };
const KIND = { song: "Lagu", text: "Liturgi", bible: "Alkitab", cover: "Sampul", closing: "Penutup" };

function render() {
  if (!state) return;
  const svc = state.service || null;
  if (svc && svc.lang && svc.lang !== lang) {
    lang = svc.lang;
    applyLang();
  }
  const live = state.live || {};
  $("service-title").textContent = svc?.title || "—";
  const slide = live.slide;
  $("live-text").textContent = slide ? slide.text.replace(/^# /gm, "") || "·" : "—";
  $("live-label").textContent = slide ? [slide.title, slide.label].filter(Boolean).join(" — ") : "";
  $("next-text").textContent = live.next ? live.next.text.replace(/^# /gm, "") || "·" : "—";
  const badge = $("mode-badge");
  badge.hidden = !MODE[live.mode];
  badge.textContent = tr(MODE[live.mode] || "");
  for (const m of ["black", "clear", "logo"]) $(m).classList.toggle("on", live.mode === m);

  // Butir yang sedang tampil otomatis terbuka saat berganti.
  if (svc && svc.liveKey && svc.liveKey !== lastLiveKey) {
    lastLiveKey = svc.liveKey;
    open.add(svc.liveKey);
  }
  const items = $("items");
  if (!svc || !Array.isArray(svc.items) || svc.items.length === 0) {
    items.innerHTML = "";
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = tr("noService");
    items.append(p);
    return;
  }
  items.innerHTML = "";
  for (const item of svc.items) {
    const wrap = document.createElement("div");
    const isLive = item.key === svc.liveKey;
    wrap.className = `item${isLive ? " has-live" : ""}`;
    const head = document.createElement("button");
    head.type = "button";
    const kind = document.createElement("span");
    kind.className = "kind";
    kind.textContent = tr(KIND[item.kind] || item.kind || "");
    const t = document.createElement("span");
    t.className = "t";
    t.textContent = item.title || "—";
    if (item.subtitle) {
      const small = document.createElement("small");
      small.textContent = item.subtitle;
      t.append(small);
    }
    head.append(kind, t);
    head.addEventListener("click", () => {
      if (open.has(item.key)) open.delete(item.key);
      else open.add(item.key);
      render();
    });
    wrap.append(head);
    if (open.has(item.key)) {
      const list = document.createElement("div");
      list.className = "slides";
      item.slides.forEach((s, i) => {
        const b = document.createElement("button");
        b.type = "button";
        if (isLive && svc.liveIndex === i) b.className = "is-live";
        const label = document.createElement("b");
        label.textContent = s.label || `${i + 1}`;
        b.append(label, document.createTextNode(s.text.replace(/^# /gm, "") || "·"));
        b.addEventListener("click", () => command("show", { key: item.key, index: i }));
        list.append(b);
      });
      wrap.append(list);
    }
    items.append(wrap);
  }
  // Slide yang sedang tampil digulir ke tampilan bila berganti (penting di daftar panjang tablet).
  const liveSpot = `${svc.liveKey}#${svc.liveIndex}`;
  if (liveSpot !== lastLiveSpot) {
    lastLiveSpot = liveSpot;
    // Hanya di tata letak tablet (daftar bergulir sendiri); di HP halaman tidak boleh melompat.
    if (window.matchMedia("(min-width: 760px)").matches) items.querySelector(".slides button.is-live")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

async function poll() {
  if (polling) return;
  polling = true;
  while (token) {
    try {
      const q = version === null ? "" : `?since=${version}`;
      const res = await api(`/api/state${q}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state = await res.json();
      version = state.version;
      setConn(true);
      render();
    } catch (e) {
      if (!token) break;
      setConn(false);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  polling = false;
}

function start() {
  show("app");
  version = null;
  void poll();
}

// Geser kartu "Tampil sekarang": kiri = berikutnya, kanan = sebelumnya.
let touchX = null;
$("live-card").addEventListener("touchstart", (e) => (touchX = e.touches[0].clientX), { passive: true });
$("live-card").addEventListener("touchend", (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (Math.abs(dx) > 60) void command(dx < 0 ? "next" : "prev");
});

$("prev").addEventListener("click", () => command("prev"));
$("next").addEventListener("click", () => command("next"));
for (const m of ["black", "clear", "logo"]) $(m).addEventListener("click", () => command(m));
$("login-btn").addEventListener("click", login);
$("login-form").addEventListener("submit", (e) => {
  e.preventDefault();
  void login();
});
$("pin").addEventListener("input", () => {
  if (/^\d{6}$/.test($("pin").value)) void login();
});
$("logout").addEventListener("click", () => {
  token = null;
  localStorage.removeItem(TOKEN_KEY);
  show("login");
});
if (window.RisenApp) {
  for (const id of ["forget-1", "forget-2"]) {
    $(id).hidden = false;
    $(id).addEventListener("click", () => window.RisenApp.forget());
  }
}

applyLang();
if (token) start();
else show("login");
