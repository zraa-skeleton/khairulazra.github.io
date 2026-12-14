# Privasi & Keamanan Data — Content Automator (Trial Publik v2.25)

Dokumen ini menjelaskan data apa yang diproses Content Automator, di mana data
tersimpan, dan ke mana data dikirim. Ringkasan singkat juga tersedia di halaman
**Tentang & Privasi** dalam aplikasi.

## Ringkasan

- Halaman ini adalah aplikasi statis (GitHub Pages). AI Text/Image dipanggil
  lewat Edge Function Supabase `ai-proxy` milik pemilik; tidak ada server lain
  milik Content Automator.
- Kunci provider AI adalah milik pemilik sistem dan hanya disimpan sebagai
  secret Edge Function di Supabase. Kunci tidak pernah dikirim ke browser,
  disimpan di database, repository, log, atau ekspor.
- Tanpa akun, semua data hanya berada di perangkat Anda dan mode DEMO/WebLLM
  tetap berjalan. Akun Supabase menyimpan Brand Kit, jadwal, metadata proyek,
  dan daftar akses AI.

## 1. Data yang disimpan di perangkat (localStorage)

| Kunci | Isi |
|---|---|
| `ca_ai_settings_v1` | Mode aktif dan model WebLLM yang dipilih |
| `ca_ai_active_providers_v1` | Provider AI Text/Image aktif per akun yang pernah masuk di perangkat ini |
| `ca_schedule_items_v1` | Jadwal/antrean konten, caption, dan metadata sumber hasil |
| `ca_supabase_session_v1` | Access token, refresh token, `user id`, dan email akun bila Anda masuk |
| `ca_theme_v1`, `ca_sidebar_collapsed_v1`, `ca_onboarding_dismissed_v1`, `ca_recent_layouts_v1` | Preferensi tampilan |
| `ca_webllm_consent_<model>` | Persetujuan unduhan model WebLLM |

Data ini tetap ada sampai Anda menghapus data situs di browser. Data tidak
tersinkron otomatis antar perangkat kecuali Anda memakai akun.

> Catatan keamanan: token sesi Supabase berada di `localStorage`, sedangkan
> kunci provider AI tidak pernah ada di perangkat. Siapa pun yang memegang
> token sesi dapat memakai AI selama akunnya ada di allowlist; karena itu
> jangan masuk di perangkat publik dan klik Keluar bila selesai.

## 2. AI sistem dan kunci provider

- Kunci API provider (Gemini, Groq, Hugging Face, Cloudflare) adalah milik
  pemilik sistem dan hanya disimpan sebagai **secret Edge Function** di
  Supabase. Kunci tidak pernah dikirim ke browser pengguna.
- Browser hanya mengirim **access token Supabase** milik akun yang sedang
  masuk, ditambah prompt dan pilihan provider, ke Edge Function `ai-proxy`.
- Fungsi memverifikasi token, mencocokkan email akun dengan tabel `app_access`,
  lalu memanggil provider. Respons yang kembali ke browser hanya teks/gambar
  hasil, nama provider, dan nama model.
- Tidak ada kunci di `localStorage`, database tabel, repository, atau ekspor.
  Pesan error provider diredaksi sebelum ditampilkan.
- Pengguna tidak dapat melihat, mengganti, atau menghapus kunci provider.
  Akses dicabut dengan menghapus email dari tabel `app_access`.

## 3. Prompt dan foto

Saat Anda menjalankan AI, prompt dikirim dari browser ke Edge Function
`ai-proxy` milik pemilik, lalu diteruskan fungsi itu ke provider AI yang
dipilih. Prompt dapat berisi Brand Kit (nama bisnis, kategori, kota,
audiens, nada, CTA, kontak, warna, contoh gaya, larangan), brief konten (produk,
harga, periode, platform), dan teks yang harus dipertahankan. Pratinjau prompt
tersedia di halaman Mode sebelum Anda memakai AI.

Foto produk diproses di perangkat: maksimal 8 MB, diperkecil hingga sisi
terpanjang 1600 px, dan ekstraksi warna hanya memakai kanvas 72 px. Foto hanya
dikirim ke provider eksternal bila:

1. Anda memilih mode **AI Text + Image** atau **FULL AI**, dan
2. provider gambar yang dipilih adalah **Gemini** (foto dikirim sebagai
   referensi inline, diperkecil maksimal 1024 px).

Provider gambar lain (OpenAI-compatible, Cloudflare, Hugging Face, NVIDIA)
menerima prompt teks, bukan foto produk Anda. Pada mode DEMO, foto tidak pernah
diunggah.

## 4. WebLLM (AI lokal)

WebLLM berjalan di browser Anda. Pustaka WebLLM dimuat dari jsDelivr
(`@mlc-ai/web-llm@0.2.78`, versi dipin) dan bobot model diunduh dari server model
WebLLM hanya setelah Anda menyetujui unduhan. Model disimpan di cache browser;
tombol **Hapus Cache Model** menghapus cache dan persetujuannya. Prompt dan hasil
WebLLM tidak dikirim ke server mana pun oleh Content Automator.

## 5. Akun database (Supabase, opsional)

Bila Anda masuk, aplikasi berbicara langsung ke proyek Supabase yang
dikonfigurasi di `assets/js/config.js`:

- **Auth:** email + kata sandi dikirim ke Supabase Auth untuk memperoleh token.
  Kata sandi tidak disimpan aplikasi.
- **Database:** tabel `brand_kits`, `projects`, dan `schedules` menyimpan data
  milik Anda. Setiap baris terikat `user_id` dan dilindungi Row Level Security
  (hanya pemilik dapat membaca/menulis/menghapus). Tabel `app_access` menyimpan
  daftar email yang boleh memakai AI, dan `ai_providers` menyimpan katalog
  provider/model (metadata, tanpa kunci).
- **AI:** Edge Function `ai-proxy` memverifikasi token akun, membaca allowlist,
  lalu memanggil provider memakai secret yang hanya tersedia di server.
- **Tidak disimpan ke tabel Supabase:** API key provider, prompt mentah, foto
  produk, dan poster ukuran penuh. Satu **thumbnail poster kecil** (JPEG, lebar
  ±240 px) dapat ikut tersimpan di metadata proyek agar riwayat akun berguna;
  bila pembuatannya gagal, proyek tetap tersimpan tanpa thumbnail. Bucket
  `posters` disiapkan untuk tahap aset berikutnya tetapi belum dipakai UI.
- **Riwayat & pengelolaan:** halaman Akun dapat memuat riwayat proyek, membuka
  kembali proyek ke Studio, menghapus proyek, mengunduh seluruh data akun
  sebagai JSON, menghapus semua data cloud, dan menghapus akun permanen.
- Token sesi disimpan di `localStorage` perangkat ini dan dipakai hingga Anda
  keluar (**Keluar** menghapus sesi lokal).

Akun dibuat hanya oleh pemilik sistem melalui Supabase Auth; pendaftaran dari
halaman publik sengaja dinonaktifkan. Penghapusan akun permanen tersedia di
halaman Akun setelah fungsi `delete_own_account()` dari `supabase/schema.sql`
dijalankan; fungsi itu hanya dapat menghapus akun pemanggil sendiri.

## 6. Layanan pihak ketiga

| Layanan | Kapan dipakai | Data yang terlibat |
|---|---|---|
| GitHub Pages | Selalu (hosting statis) | Permintaan HTTP biasa untuk membuka halaman |
| Google Fonts | Selalu | Alamat IP dan permintaan font dari browser |
| jsDelivr | Hanya saat model WebLLM dimuat | Permintaan pustaka WebLLM |
| Server model WebLLM (MLC/Hugging Face) | Hanya saat unduhan model WebLLM disetujui | Unduhan bobot model |
| Provider AI sistem (Gemini/Groq/Hugging Face/Cloudflare) | Saat Anda memakai AI Text/Image setelah login dan diizinkan | Prompt dan (khusus Gemini bergambar) foto referensi; kunci tetap di server |
| Supabase (Auth, database, Edge Function `ai-proxy`) | Saat Anda masuk atau memakai AI/akun | Email, token sesi, allowlist, katalog provider, Brand Kit, jadwal, metadata proyek, prompt yang diteruskan |

Kebijakan privasi masing-masing pihak ketiga berlaku untuk layanan yang mereka
sediakan.

## 7. Ekspor dan penghapusan

- **Ekspor:** unduh PNG poster, paket konten (PNG + caption + metadata JSON),
  jadwal sebagai JSON dari halaman Jadwal, atau seluruh data akun (Brand Kit,
  proyek, jadwal) sebagai JSON dari halaman Akun. Metadata ekspor tidak memuat
  API key, prompt mentah, token sesi, atau kata sandi.
- **Penghapusan lokal:** hapus data situs di browser, atau gunakan tombol
  **Hapus Cache Model** untuk cache WebLLM di halaman Mode.
- **Penghapusan data cloud:** hapus per proyek, hapus semua data cloud (akun
  tetap), atau hapus akun permanen dari halaman Akun. Penghapusan akun
  memerlukan konfirmasi ganda dan fungsi `delete_own_account()` di database.

## 8. Kontak

Masukan atau pertanyaan privasi: **khairulazra469@gmail.com**.
