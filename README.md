# Presenter Gereja

Aplikasi presenter untuk ibadah gereja: susunan ibadah, lirik lagu, ayat Alkitab, dan (nanti) media.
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
- **Alkitab**: impor file Alkitab EasyWorship (`.ewb`), lalu ketik referensi seperti `yoh 3:16-18`, `1kor 13`,
  `mat 5-7`, atau `kej 1:26-2:3`, atau cari kata (`kasih itu sabar`). Satu ayat per slide, ayat panjang dipecah
  otomatis, dan referensi tampil di bagian bawah slide.
- Liturgi berbalas: baris `P: …`, `J: …`, `P+J: …` ditampilkan dengan penanda, dan bagian jemaat ditebalkan
- **Susunan ibadah**: daftar urut liturgi, lagu, dan bacaan per ibadah. Buat baru, salin dari minggu lalu, ubah urutan.
  Tombol panah berjalan terus melewati akhir butir ke butir berikutnya, dan panel **Berikutnya** menampilkan slide butir selanjutnya.
- **Impor tata ibadah dari Word (.docx)**: judul bagian, petunjuk (`Jemaat berdiri`), liturgi P/J, lagu dengan
  buku+nomor dan baitnya (`KJ 450:1-5`, reff disisipkan otomatis), dan bacaan Alkitab (`Keluaran 20:1-17`) dikenali otomatis.
  Pratinjau ditampilkan dulu sebelum disimpan; lagu yang sudah ada di pustaka dicocokkan berdasarkan buku dan nomor.
- **10 tema modern**, masing-masing dengan tiga tata letak seperti template desain: **Sampul**, **Isi**, dan **Penutup**.
  Setiap ibadah otomatis diawali slide sampul (judul dan tanggal) dan diakhiri slide penutup; teks keduanya bisa diubah.
  Tema dipilih per ibadah lewat galeri pratinjau, dan bisa dijadikan bawaan untuk lagu/Alkitab di luar ibadah.

| Tema | Cocok untuk |
|---|---|
| Samudra | Ibadah apa pun (bawaan) |
| Fajar | Ibadah pagi, syukur |
| Terang | Ruangan terang/siang hari (latar terang) |
| Kosmos | Ibadah malam, pemuda |
| Zaitun | Masa Biasa (liturgi hijau) |
| Mahkota | Natal, Paskah, Perjamuan Kudus |
| Adven | Adven, Prapaskah (liturgi ungu) |
| Pentakosta | Pentakosta, KKR |
| Aurora | Ibadah pemuda |
| Geometri | Sekolah Minggu, acara keluarga (latar terang) |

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

## Instal di Windows

Aplikasi ini berjalan di **Windows 10 dan 11** (64-bit). Setiap push ke GitHub membangun installer Windows secara
otomatis lewat GitHub Actions (`.github/workflows/build.yml`):

1. Buka halaman **Releases** di repositori, lalu pilih **Build terbaru** (pre-release yang diperbarui setiap push).
   Tag `v*` (misalnya `v0.1.0`) menghasilkan rilis resmi dengan nama versinya.
2. Unduh `Presenter Gereja_…_x64-setup.exe` (disarankan) atau `.msi`.
3. Jalankan installer. Karena installer belum ditandatangani (code signing), Windows SmartScreen bisa menampilkan
   peringatan "Windows protected your PC". Klik **More info → Run anyway**.

WebView2 sudah terpasang di Windows 11 dan sebagian besar Windows 10. Bila belum ada, installer akan mengunduhnya,
jadi instalasi pertama di komputer seperti itu butuh internet. Windows 7 dan 8 tidak didukung.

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
  lib/reference.ts          Parser referensi Alkitab "yoh 3:16-18" (+ tes)
  lib/bibleBooks.ts         Nama dan singkatan 66 kitab (Indonesia + Inggris)
  lib/deck.ts               Lagu / perikop → deck slide
  lib/liturgy.ts            Paragraf Word → susunan ibadah (+ liturgy.test.ts)
  lib/service.ts            Butir ibadah → deck slide (+ sampul dan penutup)
  lib/themes.ts             Katalog 10 tema (+ themes.test.ts)
  themes.css                Tampilan tema: sampul, isi, penutup (CSS murni, tanpa gambar)
  fonts.css                 Huruf tema (woff2, subset latin, lisensi OFL)
  lib/api.ts                Pembungkus bertipe untuk perintah Rust
src-tauri/                  Backend Rust
  src/db.rs                 Skema, migrasi (PRAGMA user_version), CRUD lagu, pencarian
  src/ewb.rs                Pembaca file Alkitab EasyWorship (.ewb)
  src/bible.rs              Impor Alkitab ke SQLite, perikop, pencarian kata
  src/docx.rs               Pembaca paragraf Word (.docx): teks, tebal/miring, rata, penomoran
  src/service.rs            Susunan ibadah (services, service_items)
  src/live.rs               Status Live (satu sumber kebenaran untuk semua jendela)
  src/commands.rs           Perintah Tauri + membuka jendela proyektor
  tauri.conf.json           Konfigurasi aplikasi dan jendela
app-icon.svg                Sumber ikon (`npx tauri icon app-icon.svg -o src-tauri/icons`)
```

### Keputusan desain

- **Status Live disimpan di Rust**, bukan di React. Jendela operator dan proyektor sama-sama mendengarkan event `live://changed`, sehingga keduanya tidak pernah berbeda isi.
- **Jendela proyektor adalah webview terpisah.** Bila antarmuka operator error, proyektor tetap menampilkan slide terakhir. Layar operator juga dibungkus `ErrorBoundary`.
- **Memilih lagu tidak mengubah proyektor.** Pratinjau dan Live terpisah; hanya klik slide (atau tombol panah) yang mengirim ke layar.
- **Tema murni CSS** (gradien dan bentuk), tanpa gambar: ringan, tajam di resolusi apa pun, dan tanpa urusan lisensi gambar. Huruf dibundel agar tampilan sama di setiap komputer tanpa internet.
- **Ukuran huruf slide memakai satuan container (`cqh`)**, sehingga thumbnail, pratinjau, dan proyektor memiliki tata letak yang identik.
- **SQLite memakai WAL** agar data aman bila listrik padam atau aplikasi ditutup paksa.
- **Migrasi skema bersifat tambah-saja**: tambahkan SQL baru di akhir `MIGRATIONS` di `db.rs`, dan jangan mengubah entri lama.

## Catatan hak cipta

Aplikasi ini **tidak menyertakan lirik lagu atau teks Alkitab berhak cipta**.
Lagu contoh adalah teks buatan sendiri untuk menunjukkan format lirik.

- Teks Alkitab Terjemahan Baru (TB) memiliki hak cipta LAI. Aplikasi hanya menyediakan **pengimpor**: gereja
  mengimpor file `.ewb` miliknya sendiri, dan teksnya hanya tersimpan di database lokal komputer itu.
  File `*.ewb` diabaikan oleh git agar tidak pernah ter-commit.
- Huruf tema (Montserrat, Poppins, Inter, Space Grotesk, DM Serif Display, Playfair Display, Lora, Bebas Neue,
  Outfit) berlisensi SIL Open Font License 1.1 dan boleh dibundel.
- Lirik dari buku nyanyian (KJ, PKJ, NKB, dll.) dan lagu kontemporer juga berhak cipta. Biarkan tiap gereja mengisi pustakanya sendiri sesuai lisensi yang mereka miliki.

## Rencana berikutnya

1. **Tema lanjutan**: latar gambar/video sendiri, dan tema berbeda per lagu
2. **Server lokal (HTTP + WebSocket)**: remote lewat HP (kode QR), stage display untuk pemusik, dan output transparan untuk OBS
3. **Impor**: tempel daftar lagu dari WhatsApp, impor dari OpenLP/EasyWorship, dan PDF/PPT khotbah
