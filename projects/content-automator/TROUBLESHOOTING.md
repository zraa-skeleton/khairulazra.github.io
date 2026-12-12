# Troubleshooting — Content Automator (Trial Publik v2.23)

Pesan error aplikasi sengaja dibedakan menurut penyebabnya. AI Text/Image kini
memakai Edge Function `ai-proxy` di Supabase, jadi error bisa berasal dari
akun, allowlist, secret server, katalog model, atau provider itu sendiri.

> Jangan pernah menempelkan API key atau token ke laporan masalah, tangkapan
> layar publik, atau percakapan dengan pihak lain.

## AI teks (AI sistem)

| Gejala / pesan | Penyebab umum | Solusi |
|---|---|---|
| “Masuk ke akun dulu untuk memakai AI sistem” | Belum login | Masuk dari halaman **Akun**. Mode DEMO dan WebLLM tetap bisa tanpa login |
| “Pilih provider AI Text dulu…” | Belum ada provider aktif | Buka **Mode**, klik **Gunakan** pada provider teks |
| “Akun ini belum diizinkan memakai AI” | Email tidak ada di tabel `app_access` | Pemilik menambahkan email ke `app_access` (lihat `supabase/managed-ai.sql`) |
| “Kunci server … belum dipasang” | Secret Edge Function kosong | Pemilik mengisi secret di Dashboard Supabase → Edge Functions → Secrets |
| “Gemini gagal (HTTP 404)…” | Nama model di `ai_providers` salah | Perbarui kolom `model` baris provider di SQL Editor |
| “Provider gagal (HTTP 401/403)” | Kunci server salah/kedaluwarsa | Pemilik mengganti secret provider |
| “Kuota atau rate limit” (429) | Limit provider tercapai | Tunggu, ganti provider di halaman Mode, atau pakai DEMO/WebLLM |
| “Respons AI tidak dapat dibaca sebagai JSON” | Model tidak mengikuti format JSON | Ulangi atau ganti model; sistem otomatis jatuh ke caption lokal |
| “Caption AI belum lengkap (harus 3 variasi)” | Model mengembalikan kurang dari 3 caption | Ulangi atau ganti model; caption lokal tetap dipakai |
| “Design brief AI tidak memiliki visual prompt” | Respons brief tidak lengkap | Ulangi; poster lokal tetap dipakai |

**Tips:** tombol **Tes Provider Teks** memanggil provider aktif lewat server
dengan prompt kecil dan melaporkan hasil nyata.

## AI gambar

| Gejala / pesan | Penyebab umum | Solusi |
|---|---|---|
| “Izin generate gambar AI belum aktif” | Checkbox izin belum dicentang | Centang **Izinkan generate gambar AI** di halaman Mode |
| “Pilih provider AI Image dulu…” | Belum ada provider gambar aktif | Klik **Gunakan** pada kartu provider gambar |
| “Poster Lokal” / gambar tidak dipanggil | Mode teks-only | Pilih mode **AI Text + Image Generate** atau **FULL AI** |
| “Provider tidak mengembalikan gambar…” | Model tidak menghasilkan gambar | Klik **Periksa Provider Gambar**, lalu ganti model/provider |
| “Model … tidak ada dalam daftar model” | Nama model salah atau tidak tersedia untuk kunci server | Perbarui baris `ai_providers` sesuai model yang benar-benar tersedia |
| Hasil gambar selalu gagal di Hugging Face | Token/akses model bermasalah | Lihat bagian Hugging Face |
| Unduh PNG/ZIP gagal | Canvas tercemar | Pilih varian poster lokal atau ulangi generate |

Satu klik generate selalu membuat **satu gambar** untuk menghemat kuota.

## Mode Paket Harga (Multi-Paket)

| Gejala / pesan | Penyebab umum | Solusi |
|---|---|---|
| “Visual AI dilewati” / poster tetap template lokal | Memang disengaja di mode Multi-Paket agar semua paket akurat | Pakai mode Harga Tunggal bila ingin visual AI; caption AI tetap bisa dipakai di mode paket |
| Harga di kartu tertulis `/bulan` padahal bukan langganan | Field Periode paket itu berisi `/bulan`, atau satuan Mbps/Gbps pada data lama disimpulkan `/bulan` | Kosongkan/ganti field Periode pada baris paketnya |
| Harga termurah di caption tidak mengikuti kartu | Caption memakai paket dengan angka harga terkecil | Periksa angka Harga tiap baris (format ribuan tidak berpengaruh) |
| “Baris belum lengkap — isi Harga…” | Ada baris tanpa Harga | Isi Harga atau hapus barisnya; Nilai boleh kosong |
| Mode Teks tidak menghasilkan baris yang diharapkan | Format baris menyimpang | Format v2: `Label \| Nilai Satuan \| Harga Periode \| Catatan`; format lama `Nilai Satuan \| Harga \| Catatan` tetap diterima |
| Logo Telkom/5G muncul padahal bisnis bukan Telkom | Tema Indibiz sedang aktif dari Preset/Brand Kit lama | Klik **Lepas Tema** pada chip tema di panel paket |
| Kotak Hubungi Kami kosong | Kontak Brand Kit belum diisi | Isi Handle/Kontak di halaman Brand Kit, lalu muat ulang/simpan |

## Hugging Face

| Pesan | Arti | Tindakan |
|---|---|---|
| “Hugging Face gagal (HTTP 401)” | `HF_TOKEN` salah/kedaluwarsa | Buat token baru (Fine-grained, izin Inference Providers) lalu ganti secret |
| “Model … gated/terbatas” | Lisensi model belum disetujui | Buka halaman model, setujui syarat dengan akun pemilik token |
| “403 / ditolak untuk inference” | Token tanpa izin Inference/akses model | Aktifkan izin Inference atau pilih model lain |
| “503 / sedang dimuat” | Model cold start | Tunggu lalu coba lagi |

## Cloudflare Workers AI

Butuh dua secret: `CLOUDFLARE_ACCOUNT_ID` dan `CLOUDFLARE_AI_TOKEN`. Token harus
punya izin Workers AI. Bila model tidak ditemukan, periksa nama model persis
(contoh: `@cf/black-forest-labs/flux-1-schnell`).

## Gemini Image

- Pastikan model yang dipilih memang model **image-capable** (contoh keluarga
  `gemini-*-image`), bukan model teks biasa.
- Model `imagen-*` memakai endpoint `:predict` dan rasio 3:4 / 9:16, bukan 4:5.
- Foto produk hanya dikirim sebagai referensi pada adapter Gemini.

## CORS dan browser

Browser tidak lagi memanggil provider AI secara langsung: semua lewat Edge
Function, sehingga CORS provider tidak lagi menjadi masalah. Bila muncul error
jaringan:

1. Pastikan fungsi `ai-proxy` sudah dideploy ke proyek Supabase yang benar.
2. Pastikan `SUPABASE_URL` dan anon key di `assets/js/config.js` sesuai proyek.
3. Bila dipanggil dari domain lain, tambahkan origin itu ke secret
   `ALLOWED_ORIGINS` (dipisah koma).
4. Cek **DevTools → Network**: respons fungsi berisi pesan JSON yang jelas.

## Deploy Edge Function dan SQL

```bash
# Dari folder projects/content-automator
supabase login
supabase link --project-ref <ref-proyek>
supabase functions deploy ai-proxy --no-verify-jwt
supabase secrets set GEMINI_API_KEY=... GROQ_API_KEY=... HF_TOKEN=... \
  CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_AI_TOKEN=...
```

Lalu jalankan `supabase/schema.sql` dan `supabase/managed-ai.sql` di SQL Editor.

| Gejala | Solusi |
|---|---|
| “Tabel app_access belum siap” | Jalankan `supabase/managed-ai.sql` |
| “Tabel ai_providers belum siap” | Jalankan `supabase/managed-ai.sql` |
| “Adapter untuk provider … belum tersedia” | Provider id belum didaftarkan di `ADAPTERS` pada Edge Function |
| 401 saat memanggil fungsi | Sesi kedaluwarsa; masuk ulang |
| 403 dari fungsi | Email akun belum ada di `app_access` |

## WebLLM / WebGPU

| Gejala | Solusi |
|---|---|
| “WebLLM tidak didukung … WebGPU tidak tersedia” | Pakai Chrome/Edge terbaru di perangkat yang mendukung WebGPU; mode DEMO tetap berfungsi |
| Model gagal dimuat | Periksa ruang disk/RAM dan koneksi; unduhan pertama ±1–2 GB; coba model 1,5B |
| Unduhan tidak dimulai | Model harus disetujui: klik **Muat Model** (persetujuan disimpan per perangkat) |
| Ingin menghemat ruang | Klik **Hapus Cache Model** di halaman Mode |
| Hasil caption aneh | Model kecil terbatas; caption lokal tetap tersedia sebagai cadangan |

WebLLM dan DEMO tidak memerlukan login.

## Login dan akun (Supabase)

| Gejala | Solusi |
|---|---|
| “Email atau kata sandi salah” | Hanya akun yang sudah dibuat pemilik yang dapat masuk; periksa email/kata sandi |
| “Tabel database … belum dibuat” | Pemilik harus menjalankan `supabase/schema.sql` di SQL Editor |
| “Sesi akun kedaluwarsa” | Masuk ulang dari halaman Akun |
| “Akun cloud belum dikonfigurasi” | `SUPABASE_URL`/anon key kosong di `assets/js/config.js` |
| Login berhasil tetapi AI ditolak | Tambahkan email ke `app_access` |

Pendaftaran akun baru sengaja dinonaktifkan. Jangan pernah memakai
`service_role` key di frontend; kunci itu hanya boleh ada di server/Edge
Function.

## Data hilang atau tidak tersimpan

- Data trial tersimpan **per browser dan per perangkat** di `localStorage`.
  Mode incognito, pembersihan data situs, atau pembaruan privasi browser dapat
  menghapusnya.
- Tidak ada kunci provider di perangkat; jangan mencari API key di localStorage.
- Jadwal dari akun mengganti jadwal lokal setelah konfirmasi; ekspor JSON dulu
  bila ingin menyimpan salinan.

## Unduhan

- **PNG:** pastikan poster sedang tampil di kanvas utama dan bukan varian AI
  yang gambarnya memblokir canvas.
- **Paket ZIP:** berisi PNG, caption terpilih, dan metadata JSON.
- **Ekspor JSON jadwal:** tersedia di halaman Jadwal.

## Masih bermasalah?

Sertakan informasi berikut saat melapor (tanpa API key):

- Mode yang aktif (DEMO/WebLLM/AI Text/AI Text + Image/FULL AI).
- Provider dan nama model (bukan kunci).
- Pesan error persis yang tampil.
- Browser dan versi.

Kontak: **khairulazra469@gmail.com**.
