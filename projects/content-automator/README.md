# Content Automator - Trial Publik v2.25

Content Automator adalah halaman ujicoba publik untuk membuat poster media
sosial, caption, design brief, dan antrean konten dari browser. Versi ini
mencakup **Fase A–D dari roadmap v3.0** di [`V3.md`](V3.md):

- **Fase A:** permukaan publik dibersihkan dari fitur setengah jadi.
- **Fase B (AI sistem):** AI Text dan AI Image memakai kunci milik pemilik di
  server (Supabase Edge Function `ai-proxy`); caption, design brief, dan latar
  visual opsional tetap dengan teks poster yang akurat.
- **Fase D:** menu **Mode** satu dropdown (DEMO, WebLLM, AI Text Generate,
  AI Text + Image Generate, FULL AI), WebLLM bawaan sebagai caption +
  direktur desain, rasio Feed 4:5 dan Story/Reels 9:16, ekstraksi warna
  otomatis dengan validasi kontras, pemilihan layout otomatis, perlakuan
  foto, dan ekspor paket (PNG + caption + metadata JSON).

Tanpa akun, sistem memakai engine lokal atau WebLLM. AI Text/Image hanya untuk
akun yang sudah masuk **dan** terdaftar di allowlist (`app_access`); provider
dipilih dengan tombol **Gunakan**. Kunci provider hanya tersimpan sebagai
secret Edge Function di server dan tidak pernah dikirim ke browser.

## Status fitur

| Fitur | Status |
|---|---|
| Navigasi sidebar multi-halaman (Studio, Brand Kit, Mode, Jadwal, Akun, Tentang & Privasi) | Aktif |
| Dropdown Mode: DEMO / WebLLM / AI Text / AI Text + Image / FULL AI | Aktif, langsung berlaku |
| Katalog provider AI sistem (Text & Image) dengan tombol Gunakan | Aktif; butuh `managed-ai.sql` + Edge Function |
| Tes provider teks dan periksa kesiapan provider gambar lewat server | Aktif setelah fungsi `ai-proxy` dideploy |
| Poster template lokal dan live preview | Aktif |
| 6 varian poster dengan pemilihan layout otomatis + rotasi anti-berulang | Aktif |
| Template khusus **Paket Harga Indibiz** (grid multi-paket, logo + visual 5G 3D, ketentuan & kotak Hubungi Kami; preset 50–300 Mbps bisa diedit) | Aktif bila dipilih di Studio |
| Rasio Feed 4:5 (1080×1350) dan Story/Reels 9:16 (1080×1920) | Aktif |
| Foto produk lokal opsional dengan crop pintar, duotone, dan kartu Polaroid | Aktif |
| Brand Kit lanjutan untuk prompt dan demo | Aktif |
| Ekstraksi warna logo/foto + validasi kontras palet brand | Aktif |
| Caption template lokal | Aktif |
| WebLLM bawaan: caption + direktur desain (model 1,5B/3B, lazy-load) | Aktif bila WebGPU didukung; tanpa itu fallback lokal |
| Caption + design brief AI sistem | Aktif bila login, akun di allowlist, dan provider teks dipilih |
| AI Visual + Teks Akurat | Aktif bila provider gambar dipilih dan izin gambar aktif |
| AI Penuh eksperimental | Opsional eksplisit; teks gambar wajib diperiksa |
| Kalender dan antrean lokal di browser | Aktif |
| Unduh PNG, paket ZIP (PNG + caption + metadata), dan ekspor jadwal JSON | Aktif |
| Akun database Supabase (Fase C) | Terhubung ke proyek Peta Riau (`vwuofdphlgyjbscrwtrl`) — jalankan `supabase/schema.sql` dan `supabase/managed-ai.sql` |
| Riwayat proyek akun, ekspor data, hapus data/akun | Kode aktif; butuh skema terbaru + uji browser |
| Auto-posting ke media sosial | Belum tersedia |

Ketersediaan provider eksternal bergantung pada model, kuota, syarat layanan,
dan dukungan CORS dari penyedia yang dipilih pengguna. Sistem tidak menjamin
semua provider dapat dipanggil dari browser.

## Cara mencoba

Antarmuka adalah aplikasi satu halaman dengan **sidebar** sebagai navigasi
utama: **Studio** (brief, poster, caption — satu layar), **Brand Kit**,
**Mode**, **Jadwal**, **Akun**, dan **Tentang &amp; Privasi** adalah halaman
terpisah yang dihubungkan dengan hash routing (`#studio`, `#brand`, `#ai`,
`#jadwal`, `#akun`, `#tentang`). Di layar kecil, sidebar menjadi menu geser dari
tombol ☰ di header. Di desktop, tombol &ldquo;Ciutkan menu&rdquo; di bawah logo
sidebar menciutkan
sidebar menjadi rel ikon saja (logo ⚡ dan ikon menu); pilihan itu tersimpan
di perangkat dan diterapkan lagi saat halaman dibuka. Isi halaman tidak
dipaksa selebar layar: lebar konten dibatasi sesuai kebutuhan (konten umum
maksimum 1220px, halaman AI Provider 860px, Brand Kit 1040px, Jadwal dan
Tentang 1120px). Brand Kit dan pengaturan AI tidak lagi berada di kolom
form kampanye; keduanya dikelola dari halaman masing-masing.

1. Buka `index.html` atau salinan halamannya di GitHub Pages.
2. Ubah **Nama Produk**, **Harga**, **Brand**, **Kota**, dan audiens. Poster
   berubah melalui live preview.
3. Lengkapi Brand Kit lanjutan bila ada: kategori bisnis/instansi, CTA default,
   handle/kontak, warna brand khusus, contoh gaya bahasa, dan larangan klaim.
4. Tambahkan foto produk bila diperlukan. Pada mode demo foto hanya diproses
   di perangkat. Pada mode AI bergambar Gemini, foto dapat dikirim sebagai
   referensi langsung ke provider bila pengguna menjalankan generate gambar.
5. Pilih satu dari enam varian desain yang ditampilkan.
6. Pilih platform, nada bahasa, dan palet warna awal.
7. **Pilih Mode** di halaman Mode: **DEMO** (tanpa konfigurasi), **WebLLM**
   (AI lokal bawaan; pilih model 1,5B/3B lalu Muat Model sekali), **AI Text
   Generate**, **AI Text + Image Generate**, atau **FULL AI**. Untuk AI
   sistem, masuk dulu ke akun yang diizinkan, lalu klik **Gunakan** pada kartu
   provider AI Text dan/atau AI Image. Tidak ada API key yang diisi pengguna.
8. **AI Gambar dalam mode Text + Image / FULL AI:** pilih provider gambar
   (Gemini Image, Hugging Face FLUX, atau Cloudflare Workers AI) dengan tombol
   **Gunakan**. Poster dibuat langsung saat Generate/Visual Baru diklik dan
   sistem hanya membuat **1 gambar per klik**.

Pratinjau prompt yang akan dikirim tersedia di bagian bawah halaman Mode.
9. Atur **Tanggal Publikasi** dan PIC, lalu klik **Generate Poster, Caption &
   Jadwalkan**.
10. Unduh poster sebagai PNG atau salin caption yang dipilih. Caption dapat
    dibuat ulang terpisah dengan **Caption Baru**; visual dapat dibuat ulang
    terpisah dengan **Visual Baru**.
11. Tandai konten *Sudah Tayang* setelah benar-benar diposting manual. Jadwal
    juga dapat diekspor sebagai JSON, dihapus per item, atau disinkronkan ke
    akun (lihat halaman Akun).

Tombol tema di header mengganti tema terang/gelap halaman. Pilihan tema
tersimpan di browser; pengunjung baru mengikuti setelan sistem. Tema halaman
tidak mengubah warna poster.

## Mode AI sistem

Pengaturan AI berada pada halaman **Mode**. Satu dropdown memilih mode (DEMO,
WebLLM, AI Text Generate, AI Text + Image Generate, FULL AI). AI Text/Image
memakai kunci milik pemilik di server, jadi pengguna tidak pernah mengisi API
key atau nama model secara manual.

- **Wajib masuk dan terdaftar.** Hanya akun Supabase yang emailnya ada di
  tabel `app_access` yang boleh memakai AI. Pendaftaran akun baru tetap
  dinonaktifkan; pemilik membuat akun lewat Supabase Auth.
- **Pilih provider dengan tombol Gunakan.** Kartu AI Text dan AI Image berasal
  dari tabel `ai_providers` (metadata saja, tanpa kunci). Mengganti provider
  cukup satu klik; pilihan tersimpan per akun di perangkat.
- **Kunci di server.** Kunci provider disimpan sebagai secret Edge Function
  (`GEMINI_API_KEY`, `GROQ_API_KEY`, `HF_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
  `CLOUDFLARE_AI_TOKEN`). Browser hanya mengirim access token akun + prompt ke
  fungsi `ai-proxy`, yang memverifikasi akun lalu memanggil provider.
- **AI Image** memakai adapter server terpisah untuk Gemini Image, Hugging Face
  FLUX, dan Cloudflare Workers AI. Semua provider gambar dipanggil dari server,
  sehingga pemblokiran CORS browser tidak lagi berlaku.
- **Model** diatur di tabel `ai_providers`, bukan di kode. Bila provider
  mengganti nama model, cukup perbarui baris di SQL Editor.
- **Mode DEMO dan WebLLM** tetap berjalan tanpa login. WebLLM membuat caption
  dan direktur desain lokal setelah model diunduh; poster tetap digambar engine
  lokal.
- Bila provider teks belum siap tetapi mode bergambar dipilih, brief dibuat
  lokal secara deterministik lalu dikirim ke provider gambar.
- Bila AI gagal (kunci server salah, kuota habis, model tidak ada, respons
  tidak valid), sistem jatuh ke caption/poster lokal dengan pesan yang jujur.

Pratinjau prompt tetap tersedia di halaman Mode.

## Privasi dan penyimpanan data

- Login bersifat opsional untuk data lokal dan wajib untuk AI Text/Image
  sistem. Hanya akun yang diizinkan yang dapat memakai AI.
- Jadwal, tema, riwayat layout, dan pilihan mode/model WebLLM disimpan di
  `localStorage` browser perangkat pengguna. Kalender mulai kosong; tidak ada
  lagi jadwal contoh yang dibuat otomatis.
- Setelah masuk, jadwal, riwayat proyek, dan Brand Kit disinkronkan otomatis.
  Jadwal digabung per ID berdasarkan waktu perubahan terbaru; tidak ada jadwal
  yang dihapus otomatis dari akun (penghapusan hanya diteruskan bila pengguna
  sendiri menghapus jadwal), dan konflik dipertahankan di perangkat lalu
  dilaporkan. Brand Kit yang berbeda tidak ditimpa diam-diam: pengguna memilih
  versi akun atau versi lokal.
- Aplikasi dapat dipasang di layar utama (PWA). Service worker hanya
  menyimpan berkas aplikasi di browser agar bisa dibuka offline; ia tidak
  mengunggah data pengguna ke mana pun.
- Kunci provider AI tidak pernah berada di perangkat pengguna. Kunci hanya
  tersimpan sebagai secret Edge Function di Supabase; tidak masuk database,
  repository, atau ekspor.
- Prompt dikirim dari browser ke Edge Function `ai-proxy`, lalu diteruskan ke
  provider AI yang dipilih. Prompt dapat memuat Brand Kit dan brief konten.
- Pada mode demo, foto produk tidak diunggah. Bila generate gambar AI Gemini
  memakai referensi foto, foto diperkecil dan dikirim lewat fungsi ke provider.
- Tidak ada auto-posting. Pengguna mengunduh hasil lalu mempostingnya manual.

## Struktur file

| File | Fungsi |
|---|---|
| `index.html` | App shell bersidebar: halaman Studio (form kampanye, galeri varian poster, caption), Brand Kit, Mode (dropdown mode + kartu provider AI + kartu WebLLM), Jadwal, Akun, dan Tentang & Privasi |
| `assets/js/config.js` | Versi aplikasi, palet bawaan, kunci `localStorage`, dan tautan masukan |
| `assets/js/color-utils.js` | Ekstraksi warna dominan dari logo/foto dan validasi/perbaikan kontras palet |
| `assets/js/layout-director.js` | Pemilihan layout otomatis berbasis isi brief + anti-berulang |
| `assets/js/poster-engine.js` | Engine poster lokal: 14 layout template (termasuk Paket Harga generik; tema Indibiz dengan logo/5G statis hanya lewat preset `paketTema`), rasio Feed/Story, palet brand kustom terkontras, layout AI Visual/AI Penuh, varian otomatis, dan dukungan foto |
| `tests/paket.test.js` | Uji otomatis Node untuk parser/normalisasi Paket Harga (v2, legacy, periode, mata uang); lihat bagian Uji lokal |
| `tests/sync.test.js` | Uji otomatis Node untuk aturan sinkronisasi: gabung jadwal per ID, konflik, deteksi salinan demo lama, dan perbandingan Brand Kit |
| `assets/js/caption-engine.js` | Caption dan hashtag template lokal per platform, nada, brand, kota, CTA, dan kontak |
| `assets/js/ai-provider.js` | Mode global, katalog provider AI sistem, pilihan provider aktif per akun, prompt builder Brand Kit, panggilan teks/gambar lewat Edge Function, validasi JSON, dan keamanan pesan error |
| `assets/js/webllm-engine.js` | WebLLM bawaan: deteksi WebGPU, lazy-load model, caption + direktur desain tervalidasi |
| `assets/js/scheduler.js` | Kalender lokal, antrean konten, filter tanggal, status tayang, dan metadata sumber hasil |
| `assets/js/sync-merge.js` | Aturan sinkronisasi murni: gabung jadwal per ID dengan `updatedAt`, deteksi salinan demo lama, dan perbandingan/ringkasan Brand Kit |
| `assets/js/supabase-client.js` | Fase C + AI sistem: sesi akun Supabase (Auth REST), sinkronisasi otomatis Brand Kit/jadwal/proyek ke PostgREST dengan RLS, katalog provider, cek allowlist, dan pemanggilan Edge Function `ai-proxy` |
| `supabase/schema.sql` | Skema database Fase C untuk dijalankan pemilik di SQL Editor Supabase (tabel, RLS, trigger, bucket privat) |
| `supabase/managed-ai.sql` | Tabel katalog `ai_providers` + allowlist `app_access` untuk AI sistem (tanpa kunci) |
| `supabase/functions/ai-proxy/index.ts` | Edge Function: verifikasi akun + allowlist, lalu panggil Gemini/Groq/Hugging Face/Cloudflare dengan secret server |
| `assets/js/app.js` | Orkestrasi live preview, routing halaman sidebar, Brand Kit, pengaturan AI, fallback berlapis, regenerate terpisah, galeri, unduhan, ekspor JSON, dan tema |
| `assets/css/style.css` | Tema halaman dark/light dan seluruh gaya antarmuka |
| `manifest.webmanifest` + `assets/icons/` | Manifest PWA dan ikon 192/512 untuk dipasang di layar utama Android |
| `sw.js` | Service worker network-first: konten selalu segar saat online, tetap terbuka saat offline |
| `backend/apps-script.js` | Arsip eksperimen backend pemilik; tidak terhubung ke UI publik v2.17 dan bukan fitur produksi |
| `backend/n8n-workflow.json` | Arsip kerangka workflow eksperimen; tidak dipakai oleh UI publik v2.17 |
| `PRIVACY.md` | Rincian data yang diproses lokal, dikirim ke Edge Function/provider, atau disimpan ke akun Supabase |
| `TROUBLESHOOTING.md` | Penanganan masalah akun/allowlist, provider AI, WebGPU/WebLLM, login, dan unduhan |
| `AUDIT-FASE-E.md` | Audit Fase E: hasil pemeriksaan, temuan, dan checklist QA rilis v3.0 |

## Uji lokal

Dari folder `projects/content-automator/`:

```powershell
node --check assets/js/app.js
node --check assets/js/poster-engine.js
node tests/paket.test.js
node tests/sync.test.js
```

Uji visual poster (render kanvas) tidak terikat pada skrip Node; periksa
manual lewat halaman Studio dan bandingkan rendering preset Indibiz dengan
flyer acuan, serta satu skenario generik non-internet.

## Pasang di Android (PWA)

Buka halaman di Chrome Android, ketuk menu &#8942;, lalu pilih
**Tambahkan ke layar utama**. Setelah dipasang, aplikasi terbuka tanpa address
bar dan tetap bisa dibuka saat offline (kunjungan pertama tetap butuh internet
agar service worker menyimpan cache).

## Backend eksperimen (arsip)

Folder `backend/` masih dipertahankan sebagai arsip pengembangan pemilik,
tetapi file-file tersebut **tidak dihubungkan ke halaman publik saat ini** dan
tidak boleh dianggap sebagai fitur trial yang siap pakai. Integrasi publik
v2.22 memakai Edge Function Supabase `ai-proxy` (di `supabase/functions/`) atau
model lokal WebLLM; tidak ada endpoint webhook pemilik yang terekspos.

## Batasan Trial Publik v2.25

- Poster tersedia dalam rasio Feed 4:5 (1080×1350) dan Story/Reels 9:16
  (1080×1920). Rasio 9:16 menyusun desain 4:5 di atas latar blur yang sama
  dengan safe-area vertikal.
- WebLLM membutuhkan browser dengan WebGPU dan unduhan model pertama
  (±1–2 GB, sekali per perangkat setelah disetujui). Tanpa WebGPU, mode
  WebLLM jatuh ke engine lokal.
- AI Text/Image membutuhkan akun yang masuk dan terdaftar di `app_access`,
  serta provider yang dipilih di halaman Mode.
- Ketersediaan provider/model dan kuotanya ditentukan oleh kunci server milik
  pemilik; bila kuota habis, sistem jatuh ke mode lokal.
- Provider teks-only menghasilkan caption/brief AI, tetapi poster tetap lokal.
- Mode AI Penuh dapat menghasilkan teks gambar yang salah; mode default yang
  aman adalah AI Visual + Teks Akurat.
- Jadwal tersimpan per browser dan perangkat; sinkronisasi ke akun Supabase
  bersifat manual setelah masuk.
- Sinkronisasi akun terbatas pada Brand Kit, jadwal, dan metadata proyek
  (setelah skema Supabase dijalankan); belum ada unggahan poster/aset ke
  cloud, riwayat proyek di UI, atau auto-posting.
- Pengguna harus memeriksa kembali nama produk, harga, periode, CTA, kontak,
  dan — khusus AI Penuh — seluruh teks pada gambar sebelum mempublikasikan
  konten.

## Fase C — Akun database Supabase (setup pemilik)

Kode Fase C sudah terpasang di UI (halaman **Akun**) dan `config.js` sudah
diisi dengan URL + anon/public key proyek **Peta Riau**
(`vwuofdphlgyjbscrwtrl`) — proyek yang sama dengan aplikasi peta riwayat,
termasuk berbagi user pool auth-nya. Anon key aman berada di frontend karena
RLS yang melindunginya — jangan pernah memakai `service_role` key di browser.

Langkah setup di sisi pemilik:

1. Jalankan seluruh isi [`supabase/schema.sql`](supabase/schema.sql) di
   **SQL Editor** proyek Peta Riau. Skema itu membuat tabel `profiles`,
   `brand_kits`, `projects`, dan `schedules`, mengaktifkan Row Level Security
   dengan kebijakan &ldquo;hanya pemilik&rdquo;, trigger profil otomatis,
   bucket privat `posters`, serta fungsi `delete_own_account()` untuk hapus
   akun. File ini idempoten (`if not exists` / drop policy seperlunya)
   sehingga tabel aplikasi peta yang sudah ada tidak tersentuh. Jalankan
   ulang file ini setelah pembaruan agar fungsi hapus akun tersedia.
2. Di **Authentication** proyek yang sama, pastikan provider Email aktif,
   buat akun yang diizinkan melalui **Users &gt; Add user**, dan matikan
   **Allow new users to sign up** agar tidak ada pendaftaran liar lewat API.
3. Jalankan [`supabase/managed-ai.sql`](supabase/managed-ai.sql), lalu
   daftarkan email yang boleh memakai AI:
   ```sql
   insert into public.app_access (email, note)
   values ('email-anda@contoh.com', 'pemilik')
   on conflict (email) do nothing;
   ```
4. Deploy Edge Function dan pasang kunci provider sebagai secret (bukan di
   repository):
   ```bash
   supabase functions deploy ai-proxy --no-verify-jwt
   supabase secrets set GEMINI_API_KEY=... GROQ_API_KEY=... HF_TOKEN=... \
     CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_AI_TOKEN=...
   ```
   `--no-verify-jwt` hanya memindahkan verifikasi token ke dalam fungsi (fungsi
   tetap menolak request tanpa akun valid). Model provider diatur di tabel
   `ai_providers`, bukan di kode.

Setelah aktif, pengguna yang akunya sudah dibuat pemilik dapat masuk dari
halaman Akun (atau tautan
&ldquo;Kelola akun&rdquo; di kaki sidebar), lalu:

- menyimpan dan memuat kembali Brand Kit dari halaman Akun;
- menyinkronkan jadwal lokal ke database, atau memuat jadwal akun
  (meminta konfirmasi karena daftar lokal akan diganti);
- setiap generate yang berhasil saat masuk juga menyimpan satu baris proyek
  (produk, harga, caption pilihan, thumbnail kecil, dan metadata varian);
- membuka **riwayat proyek**, memuatnya kembali ke Studio, atau menghapusnya;
- mengunduh seluruh data akun sebagai JSON (Brand Kit, proyek, jadwal);
- menghapus semua data cloud (akun tetap) atau menghapus akun permanen
  melalui konfirmasi ganda dan RPC `delete_own_account`.

Batas yang disengaja: kunci API provider **tidak** disimpan di tabel database
maupun di perangkat pengguna — ia hanya ada sebagai secret Edge Function.
Berkas foto/poster juga belum diunggah ke bucket `posters`; skema dan
kebijakannya sudah disiapkan untuk tahap aset berikutnya.

## Roadmap

Rencana lengkap v3.0 tersedia di [`V3.md`](V3.md), mencakup:

1. Fase A — Kredibilitas dan pembersihan permukaan publik.
2. Fase B — AI caption dan poster (kini AI sistem lewat Edge Function).
3. Fase C — Akun database Supabase.
4. Fase D — Otomatisasi poster dan WebLLM.
5. Fase E — QA, keamanan, dokumentasi, dan rilis v3.0.

Dokumen pendukung: [`PRIVACY.md`](PRIVACY.md),
[`TROUBLESHOOTING.md`](TROUBLESHOOTING.md), dan
[`AUDIT-FASE-E.md`](AUDIT-FASE-E.md) (hasil audit serta checklist QA Fase E).

## Riwayat versi

- **Sinkronisasi riwayat proyek (belum dirilis):** satu jadwal hanya punya
  satu baris proyek cloud — `projects.schedule_id` dengan index unik
  `(user_id, schedule_id)` dan `saveProject` sebagai upsert, sehingga
  Generate ulang tidak menggandakan riwayat. Perubahan pasca-Generate
  (regenerate caption/visual, ganti varian, ganti caption terpilih) kini
  menyinkronkan baris proyek yang sama lewat `updateProject` (caption,
  varian, dan thumbnail terbaru), kegagalan simpan/sinkron dilaporkan dengan
  toast beraksi alih-alih senyap, dan riwayat proyek termuat otomatis saat
  halaman Akun dibuka / setelah login. Penyebaran membutuhkan blok migrasi
  `schedule_id` di `supabase/schema.sql` dijalankan sekali di SQL Editor.
- **Sidebar: Akun di atas, Ciutkan di bawah (belum dirilis):** item Akun
  dipindah ke puncak navigasi sebagai kelompok terpisah di atas label
  “Menu aplikasi”, dengan status login (email/belum masuk) tampil sebagai
  sublabelnya; blok Akun duplikat di footer dihapus. Tombol Ciutkan Menu
  dipindah ke kaki sidebar tepat di atas Beri Masukan, diganti namanya
  menjadi pasangan profesional *Ciutkan navigasi* / *Luaskan navigasi*, dan
  tinggi semua kontrol sidebar (Portofolio, Ciutkan, Beri Masukan, item
  nav) dikunci 44px agar tidak berubah ukuran saat sidebar diciutkan.
- **Poles visual (belum dirilis):** label form, kicker halaman, label
  sidebar, dan catatan bantuan dinaikkan ukurannya (dari ±11px kapital
  monospace menjadi ±13px sentence-case dengan kontras teks utama untuk
  label), judul panel dan subjudul diperbesar, dan emoji dekoratif pada
  judul panel, onboarding, serta tombol Generate dihapus agar hierarki
  terasa lebih tenang dan profesional. Glif fungsional (panah unduh/ulang,
  ikon SVG navigasi, logo ⚡) dipertahankan.
- **Error yang bisa ditindaklanjuti (belum dirilis):** kegagalan AI saat
  Generate kini diterjemahkan menjadi kalimat pengguna yang singkat oleh
  pemeta error di aplikasi (`tampilkanErrorAI`) — model dipensiunkan (410),
  akses/izin ditolak, kuota habis, format gambar tidak cocok, layanan tidak
  terjangkau, timeout, WebGPU tidak didukung — dan disertai satu tombol aksi
  langsung ke halaman yang relevan (*Pilih provider lain* / *Buka Mode* ke
  halaman Mode, *Ke halaman Akun* untuk masalah sesi/izin). Teks teknis asli
  tetap dicatat ke console browser untuk diagnosis.
- **Kejelasan Mode (belum dirilis):** status mode kini bersumber dari satu
  tempat — banner Studio (blok mode di kaki sidebar dan baris pill status
  dihapus). Tepat di bawah dropdown Mode ada baris konsekuensi yang langsung
  menyatakan apakah mode terpilih butuh login, belum diizinkan, atau siap
  dipakai, lengkap dengan tautan Masuk bila perlu. Kartu provider aktif
  mendapat lencana “AKTIF” yang tegas di samping gaya border aktifnya.
- **Bahasa pengguna & konsistensi nama (belum dirilis):** satu nama “Mode”
  dipakai di semua tempat (judul halaman, sidebar, panel). Label fase,
  tautan roadmap, dan pill versi Trial Publik dibersihkan dari permukaan
  utama; versi kini hanya tampil di halaman Tentang. Istilah internal
  (nama tabel database, Edge Function, konfigurasi teknis) diganti bahasa
  pengguna pada teks antarmuka dan pesan error, dengan detail teknis tetap
  dicatat ke console untuk diagnosis pemilik.
- **Hugging Face FLUX dinonaktifkan (belum dirilis):** Hugging Face
  mempensiunkan `black-forest-labs/FLUX.1-schnell` dari provider
  `hf-inference` (HTTP 410 “deprecated”), sehingga baris katalog `hf-flux`
  kini `enabled=false` bawaan. Pesan error HTTP 410 dari provider gambar
  diterjemahkan menjadi penjelasan dalam Bahasa Indonesia, dan probe
  Hugging Face kini membuktikan endpoint dengan satu inference mini —
  bukan hanya keberadaan repo — agar provider yang dipensiunkan tidak lagi
  dilaporkan “valid”. Migrasi ke Inference Providers dapat dipertimbangkan
  terpisah bila kredit/biaya Inference Providers diterima.
- **Perbaikan gambar Cloudflare (belum dirilis):** request gambar Cloudflare
  Workers AI tidak lagi selalu mengirim `width`/`height`. Model seperti
  FLUX menolak properti itu (HTTP 400 “Additional or unevaluated properties
  '/width','/height' not allowed”), jadi `ai-proxy` kini mengulang percobaan
  hanya dengan `prompt` bila schema menolak ukuran; ukuran keluaran mengikuti
  default model dan tetap di-crop-cover engine poster lokal.
- **Perbaikan pesan error ai-proxy (belum dirilis):** kegagalan menghubungi
  Edge Function `ai-proxy` tidak lagi dilaporkan sebagai masalah internet
  pengguna. Pesan baru menjelaskan penyebab umum yang sebenarnya (fungsi
  belum di-deploy, `verify_jwt` aktif sehingga preflight CORS ditolak, atau
  origin belum diizinkan), mencatat detail teknis ke console, membedakan
  timeout, dan memberi pesan khusus untuk HTTP 404/401/403. Fungsi `ai-proxy`
  kini sudah ter-deploy ke proyek ini (probe tanpa token valid membalas 401
  dari handler dan preflight CORS 204).
- **AI sistem (belum dirilis):** AI Text/Image kini dilayani Edge Function
  `ai-proxy` dengan kunci provider pemilik di server. User wajib masuk dan
  berada di allowlist `app_access`; provider dipilih dengan tombol **Gunakan**
  dari katalog `ai_providers`. Form API key/BYOK dihapus. Provider gambar
  (Gemini Image, Hugging Face FLUX, Cloudflare Workers AI) dipanggil dari
  server sehingga tidak lagi terhambat CORS browser. DEMO dan WebLLM tetap
  tanpa login.
- **Fase E (belum dirilis) — pengelolaan data akun (F-05):** halaman Akun kini
  punya riwayat proyek dengan thumbnail, tombol **Muat ke Studio** dan hapus per
  proyek, ekspor seluruh data akun sebagai JSON, hapus semua data cloud, serta
  hapus akun permanen (konfirmasi ganda, RPC `delete_own_account`). Proyek baru
  menyimpan Brand Kit, rasio, CTA/kontak, ID jadwal, dan thumbnail kecil.
  Perbaikan Fase E lain: label aksesibilitas canvas/pratinjau prompt, klaim akun
  cloud yang jujur, dan penanganan gagal ekspor canvas. Perbaikan provider
  gambar: respons `artifacts[].base64` (NVIDIA NIM) kini dikenali, Imagen
  memakai rasio 3:4/9:16 (bukan 4:5 yang tidak didukung), dan daftar model
  Gemini pada pemeriksaan kesiapan memakai `pageSize=1000`. Kunci/token juga
  dibersihkan dari awalan `Bearer `, tanda kutip, spasi, dan karakter
  zero-width sebelum dipakai, dengan petunjuk tambahan pada field Hugging Face.
  Pesan model gated kini menyertakan tautan model dan status auto/manual.
  Probe Hugging Face tidak lagi menolak akun yang sudah disetujui lisensi model
  gated; inference mini menjadi bukti aksesnya.
- **v2.25 - Navigasi baru (Nav P0–P2):** IA dipisah menjadi **Buat · Proyek ·
  Jadwal · Lainnya** di HP; Riwayat Proyek keluar dari halaman Akun menjadi
  halaman sendiri; drawer hamburger diganti halaman “Lainnya” (tema, bantuan,
  akun, tenaga AI, tentang). Sidebar desktop dikelompokkan (Konten/Atur/
  Bantuan) dengan kartu akun di kaki. Tombol Kembali dan `pushState` memberi
  riwayat navigasi; aksi per halaman muncul di topbar; chip status
  sinkron/offline, dialog Bantuan, command palette `Ctrl/Cmd+K`, sheet Tenaga
  AI cepat, pencarian di Proyek dan Jadwal, serta titik penanda Identitas
  Usaha yang belum disimpan ke akun. Perbaikan lanjutan: latar visual AI
  langsung tampil setelah generate, Brand Kit tersimpan bisa dilihat, dimuat,
  dan dihapus per item (simpan memperbarui yang terbaru alih-alih menambah
  baris), dan jadwal tersinkron otomatis setelah perubahan, saat tab kembali
  aktif, atau saat koneksi pulih.
- **v2.24 - UX mobile-first, Sync v1 &amp; PWA:** Studio di HP dipecah menjadi
  tiga langkah (Info, Gaya, Hasil) dengan pratinjau poster lengket, bilah
  navigasi bawah, dan tombol Generate yang dipisah dari opsi “Simpan ke
  kalender”. Seluruh isian Studio/Identitas Usaha kini tersimpan otomatis dan
  dipulihkan setelah refresh. Bahasa antarmuka disederhanakan (Identitas
  Usaha, Tenaga AI, Gaya Bahasa, Ukuran Poster), halaman Akun dan Identitas
  Usaha dirapikan dengan opsi teknis terlipat, contoh usaha cepat ditambahkan,
  dan kalender kosong memberi ajakan membuat konten. Sinkronisasi akun
  berjalan otomatis saat login: jadwal digabung per ID dengan `updatedAt`,
  Brand Kit tidak ditimpa diam-diam, dan riwayat proyek langsung dimuat.
  Aplikasi kini punya manifest + service worker sehingga bisa dipasang di
  layar utama Android dan tetap terbuka saat offline. Jadwal demo bawaan
  dihapus; salinan demo lama dibersihkan sekali di perangkat.
- **v2.23 - Template Paket Harga universal + tema Indibiz:** layout baru
  `paket-harga` yang generik untuk semua bisnis (grid kartu paket, blok
  Ketentuan, dan kotak Hubungi Kami dari kontak Brand Kit; palet terang
  mengikuti palet/Brand Kit pengguna dan visual memakai foto pengguna atau
  monogram brand). Perlakuan khusus Telkom — header logo
  Danantara/Indibiz/Telkom (crop transparan di `assets/img/`), visual statis
  5G 3D, dan preset flyer 50–300 Mbps — hanya aktif lewat tombol “Muat
  Preset Indibiz (Telkom)” (`data.paketTema`) dan bisa dilepas kapan saja
  dari chip tema di panel. Bila template ini dipilih, field Harga tunggal
  boleh kosong dan caption memakai harga termurah. Pengeditan paket
  dilakukan lewat panel baris khusus (segmented control Mode Harga:
  Harga Tunggal/Multi-Paket di puncak form dengan panel paket tepat di
  bawahnya, satu baris per paket dengan tambah/hapus dan validasi inline;
  nilai utama teks bebas (angka atau nama), satuan dan periode harga per
  paket (`/bulan`, `/pcs`, `/sesi`, atau kosong) dapat diatur per paket
  untuk semua jenis usaha, dengan mata uang bawaan Rp yang juga bisa
  diubah; textarea tetap tersedia sebagai Mode Teks (Lanjutan) format
  `Label | Nilai Satuan | Harga Periode | Catatan` yang tersinkron dua
  arah (format lama 3 segmen tetap diterima), dan galeri di mode ini
  hanya menampilkan varian Paket Harga. Di mode ini visual AI dilewati
  dengan pesan jelas (template lokal menjaga semua paket akurat), dan
  caption lokal maupun prompt AI menerima daftar paket apa adanya.
  Paket/ketentuan ikut tersimpan di Brand Kit akun (`brand_kits.data`);
  seed siap jalan ada di `supabase/seed-brandkit-indibiz.sql`.
- **v2.22 - Hugging Face: error dibedakan + probe berizin + saran fallback:**
  pesan error Hugging Face kini membedakan token tidak valid/kedaluwarsa,
  model gated, dan token tanpa izin inference. Periksa Kesiapan Image untuk
  HF memvalidasi token (`whoami-v2`), memeriksa status gated repo, lalu
  melakukan satu inference mini 256px sebagai bukti izin — kata
  “terverifikasi” hanya muncul bila ketiganya lulus. Saat generate gambar
  gagal, toast menyarankan provider gambar lain yang konfigurasinya siap.
- **v2.21 — Tanpa dialog konfirmasi gambar; status image terverifikasi:**
  dialog konfirmasi sebelum generate gambar dihapus (gambar dibuat langsung
  saat diklik, tetap 1 gambar per klik). **Periksa Kesiapan Image** kini
  memverifikasi nyata ke provider (kunci diterima dan model terdaftar dalam
  daftar model provider) tanpa memanggil generate; kata “terverifikasi”
  hanya muncul bila pemeriksaan itu berhasil, kegagalan dilaporkan apa
  adanya (kredensial ditolak, model tidak ditemukan, atau tidak terjangkau).
- **v2.20 — Panel Mode dirapikan per domain:** konfigurasi kini tersusun
  sebagai dua bagian utuh — **AI Text** dan **AI Image** — masing-masing
  berisi field, tombol simpan/tes/hapus, dan statusnya sendiri yang hanya
  muncul saat ada perubahan belum disimpan. Ringkasan panel menampilkan
  teks dan gambar sekaligus, dan tombol gambar dipertegas sebagai
  **Periksa Kesiapan Image** (tanpa memakai kuota).
- **v2.19 — Tombol AI dipisah per domain:** grup tombol Simpan/Tes/Hapus
  menjadi dua — **AI Text** (Simpan AI Text, Tes Koneksi Text, Hapus Kunci
  Text) dan **AI Image** (Simpan AI Image, Tes Kesiapan Image tanpa kuota,
  Hapus Kunci Image) — masing-masing dengan penanda perubahan belum
  tersimpan sendiri. Dropdown “Sumber Gambar Poster” dihapus karena
  pilihan poster lokal/visual/penuh sudah ditentukan dropdown Mode.
- **v2.18 — Fase D: menu Mode + WebLLM + otomatisasi poster:** halaman
  AI Provider menjadi **Mode** dengan satu dropdown (DEMO, WebLLM,
  AI Text Generate, AI Text + Image Generate, FULL AI) yang langsung
  berlaku; form konfigurasi hanya tampil pada mode yang membutuhkannya dan
  kredensial disimpan lewat **Simpan AI Provider**. WebLLM tertanam sebagai
  mode bawaan (pilih model 1,5B/3B, lazy-load setelah persetujuan unduhan)
  untuk caption dan direktur desain tervalidasi, dengan fallback DEMO.
  Poster kini mendukung rasio Feed 4:5 dan Story/Reels 9:16, ekstraksi
  warna otomatis dari logo/foto dengan validasi kontras, pemilihan layout
  otomatis anti-berulang, kartu foto Polaroid dengan crop fokus, dan
  ekspor paket ZIP (PNG + caption + metadata).
- **v2.17 — Pendaftaran akun ditutup:** tombol Daftar Akun Baru beserta
  jalur signup di modul akun dihapus. Halaman Akun kini hanya menyediakan
  Masuk/Keluar; akun hanya dapat dibuat pemilik melalui Supabase Auth
  (Authentication &gt; Users &gt; Add user).
- **v2.16 — Fase C terhubung ke proyek Peta Riau:** `SUPABASE_URL` dan anon
  key proyek `vwuofdphlgyjbscrwtrl` diisi pada `config.js` sehingga halaman
  Akun aktif sebagai formulir masuk/daftar nyata. Tabel Fase C dibuat
  pemilik dengan menjalankan `supabase/schema.sql` di SQL Editor proyek
  tersebut.
- **v2.15 — Fase C akun Supabase:** halaman Akun baru dengan masuk/daftar
  email opsional, status akun di kaki sidebar, serta sinkronisasi Brand Kit
  dan jadwal ke database, ditambah penyimpanan otomatis proyek hasil
  generate saat pengguna masuk. Modul berbicara langsung ke Supabase Auth
  dan PostgREST dari browser; `supabase/schema.sql` menyiapkan tabel, Row
  Level Security pemilik, dan bucket aset privat. Akun cloud hanya aktif
  setelah pemilik mengisi URL/anon key pada `config.js` — kunci BYOK tetap
  tidak pernah masuk database.
- **v2.14 — Tombol Portofolio & Ciutkan ditukar, rel seragam:** tombol
  Portofolio kini berada di atas tombol Ciutkan menu. Pada sidebar terciut,
  tombol Portofolio (dan tombol ciut) berbentuk kotak 1:1 berukuran 44px,
  seragam dengan logo dan ikon navigasi lain.
- **v2.13 — Konten terpusat & mode sidebar diperjelas:** panel tiap halaman
  kini di tengah area konten (judul halaman sejajar lebar panelnya), tombol
  ciut sidebar selalu berada di bawah logo sistem — baik saat sidebar
  terbuka maupun terciut — dengan label &ldquo;Ciutkan menu&rdquo; /
  &ldquo;Tampilkan label&rdquo;, dan bagian mode di kaki sidebar dinyatakan
  sebagai status saja dengan tombol &ldquo;Atur Mode AI&rdquo; menuju sakelar
  sesungguhnya di halaman AI Provider.
- **v2.12 — Sidebar ciut & lebar konten seperlunya:** tombol ‹/› pada header
  sidebar menciutkan navigasi menjadi ikon saja di desktop (tersimpan lokal,
  tooltip + label aksesibel tetap ada), dan lebar isi halaman dibatasi per
  kebutuhan halaman agar panel tidak melebar memenuhi layar besar.
- **v2.11 — Rombak total UI bersidebar:** satu halaman panjang dipecah menjadi
  aplikasi dengan sidebar dan lima halaman terpisah — Studio satu layar
  (brief kiri, stage poster/caption kanan, varian sebagai filmstrip),
  Brand Kit dengan pratinjau identitas, AI Provider, Jadwal, serta Tentang
  &amp; Privasi yang benar-benar terpisah. Navigasi memakai hash routing
  (`#studio`, `#brand`, `#ai`, `#jadwal`, `#tentang`) agar tetap kompatibel
  dengan GitHub Pages; sidebar menjadi menu geser di layar kecil. Semua ID,
  fungsi BYOK, poster, caption, foto, dan jadwal lama dipertahankan.
- **v2.10 — Pengelompokan AI Gambar:** Sumber Gambar, Provider Gambar, dan
  Model Gambar (termasuk mode ikuti provider teks) kini berada bersama dalam
  subbagian AI Gambar Poster, bukan terpisah di atas dan di blok teks.
- **v2.9 — Panel AI disederhanakan:** pengguna cukup menyalakan sakelar
  AI Caption & Brief dan/atau AI Gambar Poster. Field provider yang tidak
  relevan disembunyikan secara progresif; pengguna tidak perlu mengisi
  semua konfigurasi BYOK.
- **v2.8 — AI teks dan AI gambar terpisah:** caption/brief dan poster image
  kini memakai registri provider BYOK masing-masing. Gambar dapat mengikuti
  provider teks atau memakai Gemini/OpenAI-compatible khusus, Cloudflare
  Workers AI, Hugging Face Inference, atau NVIDIA NIM secara terpisah.
- **v2.7 — Panel terpisah yang lebih ramah pengguna:** Brand Kit dan AI
  Provider (BYOK) dipindahkan keluar dari form kampanye menjadi panel
  mandiri di kolom kiri, sehingga alur brief, identitas brand, dan kunci AI
  lebih jelas dipahami.
- **v2.6 — Perbaikan tombol foto & model Gemini:** pemilih foto dibuat
  terlihat sebagai tombol penuh dengan ikon kamera SVG; katalog Gemini
  menempatkan `gemini-3.5-flash-lite` sebagai default/pilihan pertama.
- **v2.5 — Penyempurnaan BYOK:** model teks/gambar menjadi dropdown sesuai
  provider/preset dengan opsi custom manual, dan nilai bawaan form kampanye
  dihapus sehingga hanya placeholder redup yang tersisa.
- **v2.4 — Fase B AI BYOK:** registri provider lokal multi-provider dengan
  satu aktif, Gemini dan OpenAI-compatible, API key hanya di perangkat,
  Brand Kit lanjutan, prompt builder + pratinjau prompt, caption dan design
  brief AI, AI Visual + Teks Akurat satu gambar per generate, AI Penuh
  eksplisit, regenerate caption/visual terpisah, dan fallback lokal berlapis.
- **v2.3 — Fondasi v3.0 Fase A:** UI Mode Live/Webhook dan modal endpoint
  dihapus dari permukaan publik, klaim Drive/Slides/Sheets yang tidak aktif
  dibersihkan, status Demo Lokal dan roadmap ditampilkan jujur, lalu bagian
  Tentang/Privasi ditambahkan.
- **v2.2 — Poles Profesional:** metadata jadwal dihapus dari artwork poster,
  CTA memakai panah →, pemilih foto custom, label form gaya editorial, dan
  teks permukaan yang lebih jujur.
- **v2.1 — Template Modern:** palet bergradasi tiga warna, efek glow/grain,
  kartu kaca ber-shadow, stiker starburst, layout Duotone & Neo-Brutalism.
- **v2.0 — Trial Publik:** tema portofolio dark/light, enam varian poster
  multi-layout dengan rotasi, foto produk lokal, caption generik per
  brand/kota, ekspor JSON, dan tombol masukan.
- **v1.1 — Beta Demo:** live preview, tanggal dinamis, kalender bernavigasi,
  onboarding, reset demo, dan perbaikan URL backend eksperimen.
