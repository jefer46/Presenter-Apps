# Presenter Gereja

Aplikasi presenter untuk ibadah gereja: lirik lagu, (nanti) ayat Alkitab, dan media.
Ringan, **offline-first**, dan bisa dipakai relawan tanpa pelatihan.

Dibangun dengan **Tauri 2** (Rust), **React 19 + TypeScript** (Vite), dan **SQLite** (rusqlite, bundled).

## Yang sudah ada (kerangka)

- Pustaka lagu di SQLite: tambah, ubah, hapus, dan cari berdasarkan judul, lirik, atau buku+nomor (`KJ 25`, `kj25`)
- Format lirik dengan penanda bagian (`[V1]`, `[C]`, `[B]`) dan **urutan tampil** (`V1 C V2 C B C`), sehingga reff cukup ditulis sekali
- Slide panjang otomatis dipecah (maksimal 4 baris) agar huruf tetap besar
- **Jendela proyektor** terpisah: otomatis layar penuh di monitor kedua, atau jendela biasa bila hanya ada satu monitor
- Panel **Live** dan **Berikutnya** di layar operator
- Tombol **Hitam** dan **Kosongkan** yang selalu terlihat
- Pintasan keyboard yang juga kompatibel dengan clicker presentasi

| Tombol | Fungsi |
|---|---|
| `→` `↓` `Spasi` `PageDown` | Slide berikutnya |
| `←` `↑` `PageUp` | Slide sebelumnya |
| `B` atau `.` | Layar hitam (tekan lagi untuk kembali) |
| `C` | Sembunyikan teks, latar tetap |
| `Ctrl+S` / `Esc` | Simpan / tutup editor lagu |

## Prasyarat

- Node.js 20+ dan Rust (stable) — https://v2.tauri.app/start/prerequisites/
- **Windows**: WebView2 (sudah ada di Windows 10/11) dan Visual Studio C++ Build Tools
- **Linux**: `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev`
- **macOS**: Xcode Command Line Tools

## Menjalankan

```bash
npm install
npm run tauri dev       # mode pengembangan (hot reload)
npm run tauri build     # installer untuk OS saat ini
```

Pengujian:

```bash
npm test                          # parser lirik (Vitest)
npm run typecheck
cd src-tauri && cargo test        # database dan status Live (Rust)
```

Database disimpan di folder data aplikasi (`app.presenter.gereja/presenter.db`):
`%APPDATA%` di Windows, `~/Library/Application Support` di macOS, `~/.local/share` di Linux.

## Struktur

```
src/                        Frontend React
  main.tsx                  Memilih tampilan berdasarkan label jendela (main / output)
  windows/OperatorApp.tsx   Layar operator: pustaka, slide, Live, pintasan
  windows/OutputApp.tsx     Layar proyektor: hanya menampilkan status Live
  components/SlideRenderer  Satu komponen render slide untuk semua tampilan
  lib/lyrics.ts             Parser lirik → slide (+ lyrics.test.ts)
  lib/api.ts                Pembungkus bertipe untuk perintah Rust
src-tauri/                  Backend Rust
  src/db.rs                 Skema, migrasi (PRAGMA user_version), CRUD lagu, pencarian
  src/live.rs               Status Live (satu sumber kebenaran untuk semua jendela)
  src/commands.rs           Perintah Tauri + membuka jendela proyektor
  tauri.conf.json           Konfigurasi aplikasi dan jendela
app-icon.svg                Sumber ikon (`npx tauri icon app-icon.svg -o src-tauri/icons`)
```

### Keputusan desain

- **Status Live disimpan di Rust**, bukan di React. Jendela operator dan proyektor sama-sama mendengarkan event `live://changed`, sehingga keduanya tidak pernah berbeda isi.
- **Jendela proyektor adalah webview terpisah.** Bila antarmuka operator error, proyektor tetap menampilkan slide terakhir. Layar operator juga dibungkus `ErrorBoundary`.
- **Memilih lagu tidak mengubah proyektor.** Pratinjau dan Live terpisah; hanya klik slide (atau tombol panah) yang mengirim ke layar.
- **Ukuran huruf slide memakai satuan container (`cqh`)**, sehingga thumbnail, pratinjau, dan proyektor memiliki tata letak yang identik.
- **SQLite memakai WAL** agar data aman bila listrik padam atau aplikasi ditutup paksa.
- **Migrasi skema bersifat tambah-saja**: tambahkan SQL baru di akhir `MIGRATIONS` di `db.rs`, dan jangan mengubah entri lama.

## Catatan hak cipta

Aplikasi ini **tidak menyertakan lirik lagu atau teks Alkitab berhak cipta**.
Lagu contoh adalah teks buatan sendiri untuk menunjukkan format lirik.

- Teks Alkitab Terjemahan Baru (TB) memiliki hak cipta LAI. Mintalah izin sebelum menyertakannya di aplikasi.
- Lirik dari buku nyanyian (KJ, PKJ, NKB, dll.) dan lagu kontemporer juga berhak cipta. Biarkan tiap gereja mengisi pustakanya sendiri sesuai lisensi yang mereka miliki.

## Rencana berikutnya

1. **Susunan ibadah**: daftar urut lagu, ayat, dan media per ibadah (tabel `services` dan `service_items`)
2. **Alkitab**: pencarian cepat (`yoh 3:16-18`) dan pemecahan ayat ke slide
3. **Tema**: latar gambar/video, font, dan warna per lagu atau per ibadah
4. **Server lokal (HTTP + WebSocket)**: remote lewat HP (kode QR), stage display untuk pemusik, dan output transparan untuk OBS
5. **Impor**: tempel daftar lagu dari WhatsApp, impor dari OpenLP/EasyWorship, dan PDF/PPT khotbah
