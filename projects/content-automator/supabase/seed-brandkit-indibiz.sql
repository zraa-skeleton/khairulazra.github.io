-- Seed Brand Kit "Indibiz Premium" untuk akun khairulazra469@gmail.com.
-- Jalankan di Supabase Dashboard > SQL Editor pada proyek yang sama dengan
-- schema.sql. Baris dibuat hanya bila email tersebut terdaftar di auth.users.
-- Ganti nomor WA pada field "kontak" sebelum menjalankan bila sudah tersedia.
--
-- Cara lain tanpa SQL: login sebagai akun itu di halaman Akun, isi halaman
-- Brand Kit (termasuk Paket Harga + Ketentuan di Studio), lalu klik
-- "Simpan Brand Kit Saat Ini ke Akun". Hasilnya tersimpan ke tabel yang sama.

insert into public.brand_kits (user_id, name, data)
select
  u.id,
  'Indibiz Premium',
  '{
    "brand": "Indibiz",
    "kota": "",
    "kategori": "Layanan Internet / Indibiz Telkom Indonesia",
    "cta": "Hubungi Kami Sekarang",
    "kontak": "",
    "warnaUtama": "#0072bc",
    "warnaAksen": "#00a98f",
    "useBrandColors": false,
    "contohGaya": "Bahasa promo yang jelas dan ringkas: sebut kecepatan, harga per bulan, biaya pasang, lalu ajakan menghubungi kami. Jangan mengarang fitur atau jaminan di luar flyer.",
    "larangan": "Jangan mengubah kecepatan atau harga paket dari preset. Jangan menambah klaim garansi, kecepatan di luar paket, atau diskon selain yang tertulis. Harga belum termasuk PPN 11%.",
    "templatePoster": "paket-harga",
    "paketHarga": [
      {"label": "Internet Only", "kecepatan": "50",  "satuan": "Mbps", "harga": "320.000", "catatan": "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu"},
      {"label": "Internet Only", "kecepatan": "75",  "satuan": "Mbps", "harga": "365.000", "catatan": "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu"},
      {"label": "Internet Only", "kecepatan": "100", "satuan": "Mbps", "harga": "440.000", "catatan": "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu"},
      {"label": "Internet Only", "kecepatan": "150", "satuan": "Mbps", "harga": "540.000", "catatan": "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu"},
      {"label": "Internet Only", "kecepatan": "200", "satuan": "Mbps", "harga": "675.000", "catatan": "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu"},
      {"label": "Internet Only", "kecepatan": "300", "satuan": "Mbps", "harga": "950.000", "catatan": "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu"}
    ],
    "ketentuan": [
      "Speed di atas 100 Mbps mendapatkan ONT Premium",
      "Bandwidth upload download 1:2",
      "Diskon Biaya Pasang 70% (dari Rp 500.000 menjadi Rp 150.000)",
      "Harga Belum Termasuk PPN 11%"
    ]
  }'::jsonb
from auth.users u
where u.email = 'khairulazra469@gmail.com';
