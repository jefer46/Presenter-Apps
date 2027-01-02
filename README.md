# RISEN Worship Presenter

Aplikasi presenter untuk ibadah gereja: susunan ibadah, lirik lagu, ayat Alkitab, liturgi, dan media.
Ringan, **offline-first**, dan bisa dipakai relawan tanpa pelatihan. Antarmuka tersedia dalam
**Bahasa Indonesia dan English** (menu Pengaturan → Tampilan Aplikasi dan Bahasa).

Dibangun dengan **Tauri 2** (Rust), **React 19 + TypeScript** (Vite), dan **SQLite** (rusqlite, bundled).

## Fitur

**Lagu dan Alkitab**

- Pustaka lagu di SQLite: tambah, ubah, hapus, dan cari berdasarkan judul, lirik, atau buku+nomor (`KJ 25`, `kj25`)
- Format lirik dengan penanda bagian (`[V1]`, `[C]`, `[B]`) dan **urutan tampil** (`V1 C V2 C B C`), sehingga reff cukup ditulis sekali
- **Grup berwarna dan arrangement**: setiap bagian lagu punya warna (bait biru, reff merah, bridge ungu, dst.) di slide dan editor.
  Susun urutan tampil dengan menarik kotak bagian dari palet; tarik kembali ke palet untuk membuangnya.
- Slide panjang otomatis dipecah agar huruf tetap besar; judul lagu tampil di slide lirik.
  Di **Pengaturan → Ukuran huruf minimum** (Kecil, Sedang, Besar, atau Mati), slide yang akan tampil lebih kecil dari batas itu
  dipecah ke slide berikutnya dengan isi yang seimbang. Cara ini menangani baris panjang, ayat panjang, dan liturgi sekaligus.
- **Ukuran huruf seragam** (opsional, Pengaturan → Teks dan slide): semua slide isi memakai satu ukuran yang sama
  (Kecil sampai Maksimal). Teks yang tidak muat dipindah ke slide berikutnya; judul lagu dan tanda P, J, P+J tetap tampil
  di setiap slide lanjutan.
- **Cari lirik di internet** (Berkas → Cari Lirik di Internet…, `Ctrl+Shift+F`, atau tautan di pustaka lagu): ketik judul atau sepenggal lirik, hasil
  (judul, penyanyi, cuplikan) langsung tampil. Klik **Pilih** untuk memuatnya ke slide; lagu baru otomatis disimpan ke
  pustaka, dan lagu yang sudah ada tidak digandakan. Sumber: [LRCLIB](https://lrclib.net) (basis data lirik terbuka).
- Tombol **Import** di tab Lagu: impor buku lagu dari PDF yang teksnya boleh disalin (mis. NNBT), atau lagu dari Word.
  PDF yang dikunci penerbitnya tidak dibaca. Lagu hasil impor dikelompokkan dalam tab per nama file, agar tidak tercampur.
- **Pindah dari EasyWorship atau OpenLP** (tab Lagu → Aplikasi lain): baca `Songs.db` (EasyWorship 6/7, dengan `SongWords.db` di folder
  yang sama; versi 2009 dengan `Songs.MB`), `songs.sqlite` OpenLP, atau file OpenLyrics `.xml`.
- **Pencarian lagu** tidak peduli urutan kata: `setia kasih` menemukan "Kasih Setia".
- **Alkitab**: impor file Alkitab EasyWorship (`.ewb`), lalu ketik referensi seperti `yoh 3:16-18`, `1kor 13`,
  `mat 5-7`, atau `kej 1:26-2:3`, atau cari kata (`kasih itu sabar`). Satu ayat per slide, ayat panjang dipecah
  otomatis, dan referensi tampil di bagian bawah slide.

**Susunan ibadah**

- Daftar urut liturgi, lagu, dan bacaan per ibadah. Buat baru, salin dari minggu lalu, ubah urutan.
- **Tarik dan lepas**: geser butir ibadah dengan mouse, tarik lagu dari pustaka ke susunan ibadah (tahan di atas tab
  Ibadah untuk berpindah), dan jatuhkan file Word, PowerPoint, PDF, gambar, atau video langsung ke jendela.
  Tombol panah berjalan terus melewati akhir butir ke butir berikutnya, dan panel **Berikutnya** menampilkan slide selanjutnya.
- **Beberapa lembar kerja dalam tab**: tombol `+` (atau `Ctrl+T`) langsung membuka tab ibadah baru; `▾` membuka ibadah tersimpan.
  Klik dua kali nama tab untuk mengganti nama. `Ctrl+Tab` berpindah tab, `Ctrl+W` menutup.
  Tab yang sedang tayang ditandai titik merah, dan berpindah tab tidak mengubah layar proyektor.
- Liturgi berbalas: `P: …`, `J: …`, `P+J: …` tampil dengan kotak penanda berwarna, dan bagian jemaat ditebalkan.
- **Foto/video sebagai butir ibadah**: **+ Foto/video** di tab Ibadah, atau **+ ke Ibadah** di tab Media. Video bisa bersuara dan diulang.
- **Urungkan dan ulangi** (`Ctrl+Z`, `Ctrl+Shift+Z` atau `Ctrl+Y`): perubahan susunan, butir, slide, lagu, dan ibadah yang dihapus.
- Setiap slide punya tombol **✎** (ubah teks) dan **×** (hapus) di sudut kanan atas. Halaman **sampul** dan **penutup** bisa diubah
  teks dan hurufnya lewat ✎ di barisnya.
- **Format teks tanpa simbol**: editor slide, sampul/penutup, lagu, dan teks liturgi menampilkan tebal, miring, garis bawah,
  coret, stabilo, dan warna langsung (tanpa `*`, `**`, dst.). Pilih teks lalu klik tombol format, atau Ctrl+B / Ctrl+I / Ctrl+U.
- **Pratinjau slide langsung** di editor lagu dan editor butir ibadah (panel kiri): slide ikut berubah setiap kali mengetik.
- **Tanggal sampul** bisa diubah teksnya atau disembunyikan di editor sampul.
- **Garis tepi huruf (outline)** seperti di aplikasi presenter lain: nyalakan di Pengaturan → Teks dan slide (warna dan
  tebal), atau atur per butir/sampul di kolom "Garis tepi huruf" (bawaan, pakai, atau tanpa).
- **Tampilan operator** bergaya aplikasi presenter profesional: bilah atas berupa tombol ikon dengan label, panel menempel,
  dan kartu slide dengan pita label berwarna sesuai bagian lagu (Bait, Reff, Bridge).
- **Judul lagu panjang** dibungkus ke 2–3 baris; lirik otomatis turun agar tidak tertutup.
- **Editor bebas**: klik teks slide untuk langsung mengeditnya; bilah format (huruf, ukuran, warna, garis tepi huruf, bayangan,
  perataan), menu **Bentuk** (kotak, kotak membulat, lingkaran, garis, segitiga, belah ketupat, panah, bintang), dan panel per bagian.
- **Editor slide bebas** (tombol kisi di sudut slide, atau **Editor bebas…** di editor slide, sampul, dan penutup):
  tambahkan kotak teks, gambar/GIF/video, kotak, lingkaran, dan garis, lalu seret, ubah ukuran, putar, dan atur
  huruf, warna, tepi, sudut, serta keburaman. Teks tema bisa disembunyikan atau dijadikan kotak teks yang bisa digeser.
  Ada garis bantu tengah/tepi, urungkan di dalam editor, dan pilihan terapkan ke slide ini saja atau semua slide butir itu.
- **Template slide** (di editor slide, editor bebas, sampul/penutup, dan editor butir): masing-masing 5 desain khotbah,
  puji-pujian, penutup, sampul, dan pembacaan Alkitab. Setiap warna (latar, elemen, judul, teks) bisa diganti, lalu hasilnya
  disimpan sebagai template baru di **Template saya**. Lirik, ayat, dan liturgi tampil utuh di latar polos berwarna sama.
- **Bawa template ke komputer lain**: Ekspor…/Impor… di bawah daftar template (file `.rwt`).
- **Filter dan favorit** untuk tema dan template: cari nama, saring gelap/terang dan bergerak/diam, beri bintang pada yang sering dipakai.
- **Warna P, J, P+J**: kotak, huruf tanda, dan kalimatnya, per slide, per butir, atau bawaan semua slide
  (Pengaturan → Teks dan slide).
- **Desain judul lagu**: 5 desain dengan warna yang bisa diganti dan disimpan, per slide, per lagu, atau bawaan semua lagu.
- **Huruf per butir**: di editor butir, pilih jenis huruf, ukuran, dan warna teks khusus untuk butir itu.
- Satu tombol **Import** (`Ctrl+O`) menerima Word, PowerPoint, dan file ibadah **.rwp**.
- **File ibadah .rwp** (untuk dibuka di komputer lain): tombol **Simpan File** di panel Ibadah, atau
  Berkas → *Simpan Ibadah ke File (.rwp)…* (`Ctrl+Shift+S`). File berisi seluruh susunan ibadah, gaya dan editor bebas,
  lirik lagu, teks ayat, serta foto/video unggahan yang dipakai. Buka di komputer lain lewat **Import**,
  Berkas → *Buka File Ibadah (.rwp)…*, atau seret filenya ke jendela: ibadah terbuka di tab baru, lagu masuk daftar lagu
  (tanpa duplikat), foto/video masuk tab Media, dan ayat tetap tampil walau Alkitab belum dipasang. Tema bawaan selalu
  ada; **Tema Saya** dicocokkan dari namanya, dan bila tidak ada di komputer itu, slide memakai latar **hitam polos**.
- Butir baru dari **+ Teks liturgi** dan **+ Lagu** selalu masuk tepat di bawah butir terakhir.
- **Bacaan Alkitab** dalam ibadah dimulai dengan slide judul khusus: ikon kitab, *Pembacaan Alkitab*, garis hias,
  referensi besar (mis. *Ulangan 30:11–20*), dan nama terjemahan; warnanya mengikuti tema. Lalu slide ayat, dengan
  lencana referensi ayat (mis. *Ulangan 30:13 · TB*) di bagian atas slide.
- Slide yang sedang tayang selalu terlihat: daftar slide menggulir sendiri saat maju/mundur (panah, clicker, remote).
- Panel kiri: tab Ibadah/Lagu/Alkitab/Media/Audio, pilihan ibadah, dan tombol **+ Baru · Import · Salin · Simpan File**
  (satu baris) tetap di atas saat daftar butir digulir.
- Butir **bacaan Alkitab** tanpa slide menjelaskan sebabnya: bila Alkitab belum diimpor di komputer itu, ada tombol
  **Impor Alkitab (.ewb)…** dan **Ketik ayat sendiri** (butir dijadikan teks liturgi). Editor bacaan Alkitab
  menampilkan pratinjau ayat langsung dari Alkitab yang terpasang.
- **Pustaka Tata Ibadah** (`Ctrl+L`, tombol rak buku di samping daftar ibadah, atau menu `▾` di tab): daftar tata ibadah
  hasil import lengkap dengan nama file asal, tanggal, jumlah butir, dan waktu impor. Cari, buka di tab, atau hapus satu
  per satu maupun banyak sekaligus (centang, lalu **Hapus yang dipilih**). Penghapusan bisa diurungkan.
- **Impor tata ibadah dari Word (.docx)**: judul bagian, petunjuk (`Jemaat berdiri`), liturgi P/J, lagu dengan
  buku+nomor dan baitnya (`KJ 450:1-5`, reff disisipkan otomatis), dan bacaan Alkitab (`Keluaran 20:1-17`) dikenali otomatis.
  Lagu baru dari dokumen langsung disimpan ke pustaka; lagu yang sudah ada (mis. KJ, NNBT, atau yang pernah disimpan) tidak ditambahkan lagi.
- **Impor PowerPoint (.pptx)**: setiap slide menjadi butir ibadah yang bisa
  diedit; judul, teks, catatan, dan gambar latar ikut terbawa. File aslinya tidak diubah.

**Tampilan**

- **84 tema**, masing-masing dengan tata letak **Sampul**, **Isi**, dan **Penutup**:
  11 klasik (termasuk Hitam Polos), 10 modern (bingkai emas dan judul kuas, lengkung bercahaya, kaca buram, gradien mesh, lampu panggung, dan lainnya),
  14 galeri latar (bokeh, partikel kosmik, nebula, garis gelombang, salib dan merpati, malam Natal, nada pujian, langit dan awan; digambar ulang dengan CSS/SVG), 10 pola dan grafik, 10 latar bergerak (looping), 6 Video Loop modern dan 8 Video Loop Rohani (gambar dibuat dengan Canva, digerakkan dengan CSS: zoom pelan, sinar berputar, awan/kabut berarak, partikel; berulang mulus tanpa file video), 9 Natal (3 biasa, 6 bergerak, termasuk 3 dari gambar Canva), dan 6 Tahun Baru (3 biasa, 3 bergerak).
- **Tema Saya**: buat tema sendiri dari gambar/video (mis. latar yang diunduh gereja). Tampilan → Tema → Tema Saya → *Tambah*:
  pilih latar sampul/penutup dan latar isi, gelapkan latar, letak teks (kiri/tengah/kanan, atas/tengah/bawah), warna teks/judul/aksen, huruf, dan bayangan.
  Tema tersimpan di database dan tampil sama di operator, proyektor, dan panggung; bisa diubah (✎) atau dihapus (×) dari kartunya.
- **Pengaturan transisi** (Tampilan → Transisi…): efek dan durasi untuk teks, pergantian slide, dan latar.
- **Rasio layar** 16:9, 16:10, atau 4:3, dan **jenis huruf bawaan** untuk semua slide (Pengaturan → Teks dan slide).
- Latar gambar/video sendiri, logo, layar hitam/kosong, hitung mundur, dan stage display.
- **Layar logo** (tombol Logo / `L`) punya editor sendiri (tombol ✎ di samping Logo, atau Pengaturan → Gereja dan logo):
  teks bebas, gambar logo (bisa diunggah, GIF juga), ukuran logo, huruf, dan latar tema, hitam, warna, atau foto/video, dengan pratinjau langsung.
- **Latar per slide** (tombol ✎ di slide): latar tema, warna polos, atau foto/GIF/video loop, untuk slide itu saja,
  semua slide kecuali sampul, atau semua slide termasuk sampul. Judul lagu juga bisa diganti dari sini.
- **Lapisan** di panel Live: sembunyikan teks, latar, atau pesan secara terpisah, atau **Bersihkan semua** sekaligus.
  Tambahkan **logo** (gambar sendiri, bisa diunggah) dan **jam** kecil di pojok layar; posisi, ukuran, dan format jam diatur di Pengaturan → Props di pojok layar.
- **Pesan di layar** (pengumuman, tombol `M`): ukuran, kecepatan gulir, posisi atas/bawah, 6 gaya warna, cara tampil
  (otomatis, selalu bergulir, selalu diam), dan contoh pesan siap pakai.
- **OBS / live streaming** (Pengaturan → OBS / live streaming): halaman lokal untuk *Browser Source* OBS di komputer yang sama,
  berisi teks slide Live di bagian bawah dengan latar transparan. Bentuk, warna, dan ukurannya bisa diatur.
- **Musik latar dan iringan** (tab Audio): MP3, M4A, WAV, OGG, FLAC; volume, pengulangan, dan *Pudar*.
- **Jendela proyektor** terpisah: otomatis layar penuh di monitor kedua (Extend), atau Duplicate.
- Tampilan aplikasi gelap, terang, atau mengikuti sistem.

**Remote HP (Android)**

- Kendalikan slide dari ponsel lewat Wi-Fi yang sama: berikutnya/sebelumnya (juga lewat tombol volume), Hitam,
  Kosongkan, Logo, lihat slide berikutnya, dan lompat ke butir mana pun di susunan ibadah.
- Aktifkan di **Pengaturan → Remote HP (Android)**. Komputer menampilkan PIN 6 angka dan alamatnya (mis. `http://192.168.1.10:8765`).
- Pasang **RISEN-Remote.apk** dari halaman Releases. Aplikasi mencari komputer secara otomatis; bisa juga memasukkan alamat manual.
  Tanpa APK, alamat yang sama bisa dibuka di Chrome ponsel.
- Saat pertama kali diaktifkan, Windows Firewall akan bertanya: izinkan untuk jaringan **Private**.

| Tombol | Fungsi |
|---|---|
| `→` `Spasi` `PageDown` | Slide berikutnya |
| `←` `PageUp` | Slide sebelumnya |
| `↑` `↓` | Pilih butir sebelumnya/berikutnya di susunan ibadah (Live tidak berubah) |
| `B` atau `.` | Layar hitam (tekan lagi untuk kembali) |
| `C` | Sembunyikan teks, latar tetap |
| `Ctrl+T` | Tab ibadah baru |
| `Ctrl+Tab` / `Ctrl+W` | Tab berikutnya / tutup tab |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Urungkan / ulangi |
| `Ctrl+Shift+F` | Cari lirik di internet |
| `Ctrl+O` | Import tata ibadah (Word / PowerPoint) |
| `Ctrl+L` | Pustaka tata ibadah |
| `Ctrl+S` / `Esc` | Simpan / tutup editor lagu |

## Prasyarat

- Node.js 20+ dan Rust (stable) — https://v2.tauri.app/start/prerequisites/
- **Windows**: WebView2 (sudah ada di Windows 10/11) dan Visual Studio C++ Build Tools
- **macOS**: Xcode Command Line Tools

## Instal di Windows

Aplikasi ini berjalan di **Windows 10 dan 11** (64-bit). Setiap push ke GitHub membangun installer Windows secara
otomatis lewat GitHub Actions (`.github/workflows/build.yml`):

1. Buka halaman **Releases** di repositori, lalu pilih **Build terbaru** (pre-release yang diperbarui setiap push).
   Tag `v*` (misalnya `v0.1.0`) menghasilkan rilis resmi dengan nama versinya.
2. Unduh `RISEN Worship Presenter_…_x64-setup.exe` (disarankan) atau `.msi`. Untuk ponsel, unduh `RISEN-Remote.apk`.
   Bila versi lama bernama "Presenter Gereja" masih terpasang, hapus dulu lewat Settings → Apps; datanya tetap tersimpan.
3. Jalankan installer. Karena installer belum ditandatangani (code signing), Windows SmartScreen bisa menampilkan
   peringatan "Windows protected your PC". Klik **More info → Run anyway**.

Installer bisa dipasang **tanpa internet**: ia membawa installer offline WebView2 (mesin tampilan aplikasi), sehingga
ukurannya sekitar 300 MB (versi online hanya ±3 MB). WebView2 hanya dipasang bila komputer belum memilikinya (Windows 11 dan sebagian
besar Windows 10 sudah punya). Windows 7 dan 8 tidak didukung.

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
cd src-tauri && cargo test        # database, impor, remote (Rust)
```

APK Android (butuh JDK 17+ dan Android SDK, `ANDROID_HOME`):

```bash
cd android-remote && ./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk
```

Tanpa kunci sendiri APK ditandatangani dengan kunci debug, sehingga pembaruan dari build lain bisa meminta
aplikasi lama dihapus dulu. Agar pembaruan mulus, buat keystore (`keytool -genkeypair -keystore risen.jks …`) dan
simpan di rahasia GitHub `RISEN_KEYSTORE_BASE64` (isi file dalam base64), `RISEN_KEYSTORE_PASSWORD`,
`RISEN_KEY_ALIAS`, dan `RISEN_KEY_PASSWORD`.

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
  lib/themes.ts             Katalog 66 tema (+ themes.test.ts)
  lib/i18n.ts, i18n-en.ts   Bahasa antarmuka (teks Indonesia sebagai kunci, kamus English)
  lib/lyricsOnline.ts       Pencarian lirik LRCLIB dan peringkat hasil (+ tes)
  lib/pptx.ts               Slide PowerPoint → butir ibadah (+ tes)
  components/WorkTabs.tsx   Tab lembar kerja
  themes.css                Tampilan tema: sampul, isi, penutup (CSS murni, tanpa gambar)
  fonts.css                 Huruf tema (woff2, subset latin, lisensi OFL)
  lib/api.ts                Pembungkus bertipe untuk perintah Rust
src-tauri/                  Backend Rust
  src/db.rs                 Skema, migrasi (PRAGMA user_version), CRUD lagu, pencarian
  src/ewb.rs                Pembaca file Alkitab EasyWorship (.ewb)
  src/bible.rs              Impor Alkitab ke SQLite, perikop, pencarian kata
  src/docx.rs               Pembaca paragraf Word (.docx): teks, tebal/miring, rata, penomoran
  src/pptx.rs               Pembaca PowerPoint (.pptx): teks, catatan, gambar latar
  src/remote.rs             Server remote di jaringan lokal (HTTP + PIN, penemuan UDP)
  remote/                   Halaman remote untuk ponsel (disajikan server di atas)
  src/service.rs            Susunan ibadah (services, service_items)
  src/live.rs               Status Live (satu sumber kebenaran untuk semua jendela)
  src/commands.rs           Perintah Tauri + membuka jendela proyektor
  tauri.conf.json           Konfigurasi aplikasi dan jendela
android-remote/             Aplikasi Android RISEN Remote (Java, WebView + penemuan otomatis)
app-icon.png                Sumber ikon (`npx tauri icon app-icon.png -o src-tauri/icons`)
```

### Keputusan desain

- **Status Live disimpan di Rust**, bukan di React. Jendela operator dan proyektor sama-sama mendengarkan event `live://changed`, sehingga keduanya tidak pernah berbeda isi.
- **Jendela proyektor adalah webview terpisah.** Bila antarmuka operator error, proyektor tetap menampilkan slide terakhir. Layar operator juga dibungkus `ErrorBoundary`.
- **Memilih lagu tidak mengubah proyektor.** Pratinjau dan Live terpisah; hanya klik slide (atau tombol → ← Spasi PageUp/PageDown) yang mengirim ke layar.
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
- Lirik dari pencarian internet tetap milik pemegang hak ciptanya. Menayangkan lagu dalam ibadah umumnya
  memerlukan lisensi (mis. CCLI); periksa juga ketepatan liriknya sebelum dipakai.
- File Word, PDF, dan PowerPoint milik gereja (`*.docx`, `*.pdf`, `*.pptx`) diabaikan oleh git.

## Rencana berikutnya

1. Tema berbeda per lagu
2. Daftar lagu yang ditempel dari WhatsApp
