# README Pemantau Pengembangan — Content Automator / Paket Harga

> File ini adalah **satu-satunya penanda kemajuan pengembangan Paket Harga**.
> Aturan pakainya sederhana: **setiap item yang selesai dieksekusi langsung
> dicoret** (`~~item~~`) dan diberi tanda `- [x]`. Item yang belum dikerjakan
> tetap `- [ ]` tanpa coretan. Jangan menghapus item yang dicoret — coretan
> adalah catatan sejarahnya.

Terakhir diperbarui: 14 Desember 2026
Branch kerja: `main` (push ke GitHub dilakukan setelah uji lulus)
Link lokal: http://127.0.0.1:8765/index.html

---

## Status lingkungan

- [x] ~~Checkpoint lokal Fase 0 di branch `fitur/paket-harga-universal` (commit `a8d6277`, tanpa push)~~
- [ ] Rekonsiliasi branch ini dengan repo lokal utama `khairulazra.github.io` (HEAD-nya `da0b1d2`, berisi folder Content Automator versi lama) **sebelum push/publikasi apa pun**
- [ ] Commit + push ke GitHub dan verifikasi di GitHub Pages (menunggu perintah eksplisit pemilik)
- [x] ~~Jalankan `supabase/seed-brandkit-indibiz.sql` di SQL Editor Supabase (dieksekusi agen via Management API 13 Des 2026; baris “Indibiz Premium” untuk akun pemilik terverifikasi ada 1)~~
- [ ] Isi nomor WA/kontak sales pada field `kontak` seed/Brand Kit (saat ini kosong; kotak Hubungi Kami sengaja tanpa nomor palsu)

---

## Fase A — Template Paket Harga (fondasi)

- [x] ~~Layout `paket-harga` dengan grid kartu paket, Ketentuan, dan kotak Hubungi Kami~~
- [x] ~~Preset Indibiz 6 paket (50–300 Mbps) sebagai data, bukan bawaan engine~~
- [x] ~~Aset logo Danantara/Indibiz/Telkom (crop transparan) dan visual 5G 3D di `assets/img/`~~
- [x] ~~Kotak Hubungi Kami dari kontak Brand Kit~~

## Fase B — Universal untuk semua bisnis (lepas dari Telkom)

- [x] ~~Tema Indibiz (`data.paketTema`) hanya aktif lewat tombol preset; engine selebihnya generik~~
- [x] ~~Header generik: monogram + nama brand pengguna (tanpa logo Telkom)~~
- [x] ~~Visual generik: foto pengguna bila diunggah, selain itu monogram abstrak~~
- [x] ~~Nilai utama teks bebas (angka atau nama), satuan bebas~~
- [x] ~~Periode harga per paket (`/bulan`, `/pcs`, `/sesi`, atau kosong) — tidak lagi hardcode `/bulan`~~
- [x] ~~Mata uang per paket (bawaan Rp, bisa diubah)~~
- [x] ~~Parser satuan umum di app.js dan poster-engine.js (bukan hanya Mbps/Gbps)~~
- [x] ~~Label default paket digenerikkan (“Paket”)~~

## Fase C — UI khusus Paket Harga

- [x] ~~Panel baris per paket (label, nilai, satuan, mata uang, harga, periode, 2 catatan) menggantikan textarea sebagai jalur utama~~
- [x] ~~Tambah/hapus baris paket dan poin Ketentuan dengan penomoran otomatis~~
- [x] ~~Validasi inline per baris + ringkasan “n paket · Mulai …”~~
- [x] ~~Mode Teks (Lanjutan) tersinkron dua arah dengan baris panel~~
- [x] ~~Format Mode Teks v2 `Label | Nilai Satuan | Harga Periode | Catatan` (format lama 3 segmen tetap diterima)~~
- [x] ~~Segmented control Mode Harga (Harga Tunggal / Multi-Paket) di puncak form, panel tepat di bawahnya~~
- [x] ~~Adaptasi form kondisional: label Headline/Subheadline, harga otomatis, palet/foto terkunci hanya di tema Indibiz~~
- [x] ~~Galeri varian hanya menampilkan Paket Harga di mode Multi-Paket~~
- [x] ~~Chip tema Indibiz aktif + tombol Lepas Tema~~

## Fase D — Integrasi AI & caption (Fase 1)

- [x] ~~Visual AI dilewati di mode Paket Harga (toast/status jelas, tanpa panggilan gambar)~~
- [x] ~~Metadata jadwal tidak lagi mengklaim provider gambar saat AI visual dilewati~~
- [x] ~~Caption lokal memuat daftar paket apa adanya di mode Multi-Paket~~
- [x] ~~Prompt AI/WebLLM menerima `daftarPaket` sebagai teks pasti + instruksi tidak mengubahnya~~
- [x] ~~Terakhir commit lokal Fase 1 (`ded6d21`)~~

## Fase E — Komposisi poster (Fase 2)

- [x] ~~Headline 2 baris terpusat seperti flyer acuan, subheadline terpusat~~
- [x] ~~Visual diperbesar di kiri-bawah (mengisi ruang yang sebelumnya kosong)~~
- [x] ~~Wordmark Telkom digambar ulang sebagai vektor teks+flame yang tajam~~
- [x] ~~Nilai poster di-fit ke lebar kartu; nilai kosong dilewati dengan rapi~~
- [x] ~~Terakhir commit lokal Fase 2 (`98b7251`)~~

## Fase F — Tes & dokumentasi (Fase 3)

- [x] ~~`tests/paket.test.js`: 16 uji Node (parser v2/legacy, periode, mata uang, normalisasi, hargaMulai)~~
- [x] ~~README v2.23 + bagian Uji lokal~~
- [x] ~~TROUBLESHOOTING bagian Mode Paket Harga~~
- [x] ~~ROADMAP-PENGEMBANGAN.md ini dibuat~~
- [x] ~~Terakhir commit lokal Fase 3 (`328f76e`)~~

---

## Fase G — Kenyamanan pengguna (temuan analisis UX, belum dikerjakan)

### G1 — Cepat dan berdampak langsung

- [x] ~~Validasi pristine: baris baru tidak langsung merah; error muncul setelah field disentuh/ditinggalkan atau saat tombol ditekan (rujukan: Baymard, *avoid premature validation*)~~
- [x] ~~Header kolom terlihat pada panel paket (Nilai · Satuan / Nama paket / Harga · Periode) — recognition, bukan recall (NN/g #6)~~
- [x] ~~Pesan error spesifik per baris (mis. “Baris 3: Harga kosong”), bukan hitungan generik (Baymard, *adaptive error messages*)~~
- [x] ~~Peringatan Rasio Story saat mode Multi-Paket (“paling baik di Feed 4:5”) agar hasil tidak dibungkus blur tak terbaca~~
- [x] ~~Placeholder digenerikkan di mode generik (placeholder “Contoh: Indibiz Paket 1 Gbps” diganti contoh netral saat bukan tema Indibiz)~~

### G2 — Pengendalian dan ketahanan

- [x] ~~Urungkan (undo) untuk hapus baris dan muat preset — toast dengan tombol Urungkan ±10 detik (NN/g #3)~~
- [x] ~~Draf form tersimpan otomatis di `localStorage` (debounced) + banner pemulihan setelah refresh~~
- [x] ~~Target sentuh tombol baris/panel membesar ke ±40–44px di layar sentuh (WCAG 2.2 target size)~~
- [x] ~~Panel terlipat menjadi ringkasan setelah terisi valid (mengurangi scroll di HP)~~

### G3 — Aksesibilitas & fokus

- [x] ~~Segmented Mode Harga mengikuti pola radiogroup penuh: satu tab stop + navigasi panah kiri/kanan (WAI-ARIA APG / Material)~~
- [x] ~~Fokus dipindahkan secara sadar setelah “Pakai Template Ini” (ke status poster), tidak tertinggal di luar layar~~
- [x] ~~Audit kontras teks kecil poster pada ukuran tampil feed (catatan 16px / ketentuan 19px pada kanvas 1080px)~~

### G4 — Validasi dengan pengguna nyata

- [x] ~~Verifikasi teknis 5 akun sintetis via akses admin (buat user `uitest-` → login → simpan/muat Brand Kit → simpan proyek upsert anti-duplikat → isolasi RLS antar-user → hapus user & verifikasi cascade bersih; 13 Des 2026, semua lulus)~~
- [ ] Uji tugas 5 pengguna **manusia asli**: UMKM membuat 3 paket menu dari nol; staf memuat preset Indibiz; pengguna menemukan cara mengisi kontak; pengguna menghapus baris lalu memulihkannya (butuh 5 orang nyata + formulir umpan balik; akun sintetis di atas bukan pengganti)

---

## Fase H — Pertumbuhan (opsional, belum diputuskan)

### Sync v1 — Sinkronisasi akun otomatis (diputuskan & dikerjakan 13 Des 2026)

- [x] ~~Auto-sync saat login/sesi dipulihkan: tarik jadwal akun, gabung per ID dengan `updatedAt`, lalu dorong hasil gabungan tanpa menghapus apa pun dari akun~~
- [x] ~~Status sinkronisasi akun di panel Akun (jumlah jadwal/proyek/Brand Kit + jam terakhir sinkron)~~
- [x] ~~Riwayat proyek dimuat otomatis setelah masuk~~
- [x] ~~Brand Kit: muat otomatis bila formulir kosong; bila berbeda, tampilkan pilihan “Pakai Brand Kit dari Akun” / “Pertahankan Formulir Ini” (tidak menimpa diam-diam)~~
- [x] ~~Hapus jadwal demo bawaan dan bersihkan salinan demo lama di perangkat; salinan demo di akun diabaikan saat sinkron~~
- [x] ~~Uji otomatis `tests/sync.test.js` untuk aturan gabung, konflik, deteksi demo, dan Brand Kit~~
- [x] ~~Auto-push jadwal ter-debounce setelah perubahan lokal~~
- [x] ~~Tombstone penghapusan: jadwal yang dihapus tidak muncul lagi dan baris akunnya ikut dihapus saat sync berhasil~~
- [ ] Sync v2 penuh: antrean offline umum dan indikator konflik dua arah

### Fitur pertumbuhan lain

- [ ] Pustaka preset lain selain Indibiz (starter UMKM/kuliner/kursus)
- [ ] Unggah logo brand asli untuk header generik (bukan monogram teks)
- [ ] Urutkan baris paket dengan drag (plus alternatif non-drag)
- [ ] Duplikat baris paket
- [ ] Latar AI di belakang layout paket (mode “AI Visual” khusus paket)

---

## Fase I — UX mobile-first & PWA (dieksekusi 13 Des 2026)

- [x] ~~Studio di HP dipecah 3 langkah (Info, Gaya, Hasil) dengan stepper dan validasi yang melompat ke langkah berisi field tidak valid~~
- [x] ~~Pratinjau poster mini lengket di atas form HP; tombol “Lihat hasil” menuju output~~
- [x] ~~Autosave seluruh isian Studio + Identitas Usaha dan pemulihan setelah refresh (dengan tombol Buang Draf)~~
- [x] ~~Bilah navigasi bawah di HP: Buat, Jadwal, Akun, Menu~~
- [x] ~~Tipografi mobile dinaikkan (input 16px, catatan ≥13px), target sentuh ≥44px, `100dvh` + safe-area~~
- [x] ~~Generate dipisah dari jadwal: checkbox “Simpan juga ke kalender” dan pesan hasil yang mengikuti pilihan~~
- [x] ~~Bahasa disederhanakan: Identitas Usaha, Tenaga AI, Gaya Bahasa, Ukuran Poster, Kontak Publik, dll.~~
- [x] ~~Halaman Akun & Identitas Usaha dirapikan: opsi manual dan zona berbahaya terlipat~~
- [x] ~~Contoh usaha cepat (“Coba contoh”) dan empty state kalender dengan ajakan membuat konten~~
- [x] ~~PWA: manifest, ikon 192/512, service worker network-first, dan pendaftaran otomatis~~
- [x] ~~Uji otomatis Sync + Paket tetap lulus; smoke test Chrome headless untuk HP/desktop, draf, stepper, tab bar, PWA, dan pemisahan jadwal~~
- [ ] Uji ulang langsung di HP Android pengguna setelah perubahan ini (belum dilakukan)

---

## Fase J — Navigasi baru (Nav P0–P2, dieksekusi 13 Des 2026)

- [x] ~~Back stack: `pushState` untuk navigasi programatik, tombol Kembali, hash routing tetap mendukung gestur Back Android~~
- [x] ~~Tab bar HP: Buat · Proyek · Jadwal · Lainnya; hamburger/drawer tidak lagi dipakai di HP~~
- [x] ~~Halaman Proyek dipisah dari Akun (riwayat, muat ke Studio, hapus, cari)~~
- [x] ~~Halaman Lainnya: Identitas Usaha, Tenaga AI, Akun, Tema, Bantuan, Tentang, Masukan, Keluar~~
- [x] ~~Sidebar desktop dikelompokkan Konten/Atur/Bantuan + CTA Buat Konten + kartu akun di kaki~~
- [x] ~~Aksi per halaman di topbar (Buat, Simpan Identitas, Keluar)~~
- [x] ~~Chip status sinkron/offline dan status akun di topbar~~
- [x] ~~Dialog Bantuan + tur singkat, command palette `Ctrl/Cmd+K`, sheet Tenaga AI cepat~~
- [x] ~~Pencarian di Proyek dan Jadwal; penanda perubahan Identitas Usaha yang belum disimpan~~
- [x] ~~Smoke test Chrome headless HP/desktop: navigasi, dialog, palette, pencarian, dirty dot, tanpa error console~~
- [ ] Uji ulang di HP Android pengguna setelah perubahan navigasi

---

## Fase K — Perbaikan pasca-uji pengguna (13 Des 2026)

- [x] ~~Latar AI langsung tampil setelah generate (data render memakai `aiBackgroundSource` terbaru) + uji unit `gabungDataLatar`~~
- [x] ~~Halaman Identitas Usaha menampilkan daftar Brand Kit tersimpan: muat dan hapus per item~~
- [x] ~~Simpan Brand Kit memperbarui baris terbaru, tidak lagi menambah baris baru~~
- [x] ~~Auto-sync jadwal: perubahan lokal, tab kembali aktif, dan koneksi online memicu sinkronisasi dua arah ter-debounce~~
- [x] ~~Sinkronisasi tidak lagi melompatkan kalender ke bulan ini~~
- [x] ~~Regresi: 13 uji sync + 16 uji paket, smoke UI, dan E2E akun sementara (login, daftar Brand Kit, proyek, konflik) lulus; akun uji dihapus total~~
- [ ] Uji ulang di HP Android pengguna

---

## Fase L — Redesain halaman Lainnya & header (13 Des 2026)

- [x] ~~Halaman Lainnya: kartu akun di atas, grup Pengaturan/Tampilan/Akun/Bantuan, ikon, chevron, aksi destruktif merah~~
- [x] ~~Tema tiga arah (Terang/Gelap/Ikuti HP); tombol cepat tetap di header~~
- [x] ~~Status sinkron dipindah dari header ke kartu akun/Akun; footer duplikat disembunyikan di HP~~
- [x] ~~Tab bar: indikator aktif berupa pill ikon (pola Material 3)~~
- [x] ~~Tombol “Pasang aplikasi” (PWA) muncul saat browser menawarkan pemasangan~~
- [x] ~~Smoke test Chrome headless lulus tanpa error console~~
- [ ] Uji ulang di HP Android pengguna

---

## Fase M — Komposisi 9:16 native + varian Story AI (13 Des 2026)

- [x] ~~Pemisahan kanvas layout dan output: `renderStory()` menggambar langsung di 1080×1920; helper ukuran dinamis tanpa mengubah Feed~~
- [x] ~~Paket Harga Story: kartu bertumpuk vertikal (maks. 3–4), harga dominan, CTA + kontak di atas safe area UI Reels/TikTok~~
- [x] ~~Ketentuan hanya digambar bila ada isi; paket/kontak kosong disembunyikan; tidak ada instruksi formulir di poster~~
- [x] ~~AI Visual Story native (bawah/atas/kiri): latar AI full-bleed 9:16 + teks kanvas akurat; AI Penuh ikut full-bleed~~
- [x] ~~Fallback layout lain tetap memakai jalur lama; hasil Feed 4:5 identik piksel-per-piksel dengan engine sebelumnya~~
- [x] ~~Uji `node tests/paket.test.js` (20 uji) dan `node tests/sync.test.js` (15 uji)~~
- [x] ~~Verifikasi Chrome headless: regresi 6 layout Feed = 0 beda piksel; Story 1080×1920 tanpa konten di bawah y=1500~~
- [x] ~~Perapian kartu harga Story: mata uang kecil, angka dominan, periode tidak menabrak harga, footer brand ganda dihapus~~
- [x] ~~Perapian kartu harga Feed: baseline harga adaptif terhadap tinggi kartu; periode tidak lagi menimpa harga (AI Visual 4:5)~~
- [x] ~~Nama Brand & Kota dipindah ke Identitas Usaha (ID `inpBrand`/`inpKota` tetap); Studio hanya menampilkan ringkasan + tautan; Brand Kit tetap menyimpan keduanya~~
- [ ] Uji ulang di HP Android pengguna

---

## Fase N — Realtime ringan, undo hapus, AI latar Paket (14 Des 2026)

- [x] ~~Hapus jadwal memakai konfirmasi (produk, platform, tanggal) + toast Urungkan; tombstone dibatalkan saat undo agar jadwal kembali ke akun~~
- [x] ~~Auto-sync jadwal dipercepat (debounce 600ms) dengan indikator Menyimpan/Tersimpan/Offline di halaman Jadwal~~
- [x] ~~Polling akun tiap 12 detik saat tab terlihat (near-realtime antar-perangkat, tanpa dependency baru) + filter tanggal tidak direset saat sync~~
- [x] ~~Mode Paket Harga memakai latar AI pada mode teks + gambar; kartu, harga, dan angka tetap digambar kanvas; AI Penuh tetap dilewati~~
- [x] ~~Prompt gambar mode latar dipertegas: tanpa huruf/angka/logo/watermark; brand hanya konteks; tanpa kartu/angka untuk Paket Harga; rasio 9:16 untuk Story~~
- [x] ~~Uji `node tests/paket.test.js` (20) dan `node tests/sync.test.js` (15); regresi Feed Paket 0 beda piksel; smoke Chrome hapus/undo dan ringkasan brand~~
- [ ] Realtime murni Supabase (langganan channel) — belum dipilih; saat ini A+B (debounce + polling)
- [ ] Uji ulang di HP Android pengguna

---

## Log commit lokal (branch `fitur/paket-harga-universal`, belum di-push)

| Commit | Isi | Tanggal |
|---|---|---|
| `a8d6277` | Template Paket Harga universal + tema Indibiz, panel baris, segmented, seed SQL | 11 Des 2026 |
| `ded6d21` | Fase 1: AI visual dilewati di mode paket; caption & prompt sadar daftar paket | 12 Des 2026 |
| `98b7251` | Fase 2: komposisi poster (headline tengah 2 baris, visual kiri-bawah, wordmark Telkom vektor) | 13 Des 2026 |
| `328f76e` | Fase 3: 16 uji otomatis + dokumentasi troubleshooting | 13 Des 2026 |
| `27ba1a8` | Fase G: kenyamanan pengguna (validasi pristine, undo, draf, keyboard segmented, Story warning) + ketahanan simpan akun (retry refresh sesi, fallback skema live, pesan error asli) | 13 Des 2026 |
| _(operasional DB, tanpa commit)_ | Audit skema live membuktikan penyebab “Gagal menyimpan proyek”: kolom `schedule_id` + index unik belum ada di DB live. Migrasi aditif diterapkan (kolom, backfill, index unik, trigger profil + backfill profil), seed Indibiz dijalankan untuk akun pemilik, lalu uji teknis 5 akun sintetis lolos semua dan dibersihkan total | 13 Des 2026 |
| `349da32` | Sync v1: auto-sync akun saat login/sesi pulih, gabung jadwal per ID dengan `updatedAt`, Brand Kit tanpa timpa paksa, riwayat proyek otomatis, status sinkron; hapus jadwal demo + 11 uji `sync.test.js`; verifikasi E2E Chrome headless dengan akun Supabase sementara yang dibersihkan total | 13 Des 2026 |
| `0dc0323` | UX mobile-first P0–P2: Studio 3 langkah + pratinjau lengket, autosave seluruh draf, tab bar HP, tipografi/touch, Generate dipisah dari jadwal, bahasa disederhanakan, Akun/Identitas Usaha dirapikan, contoh usaha & empty state, PWA (manifest + service worker) | 13 Des 2026 |
| `c2411be` | Navigasi baru Nav P0–P2: tab bar Buat/Proyek/Jadwal/Lainnya, halaman Lainnya & Proyek, sidebar berkelompok + kartu akun, back stack + aksi halaman, chip sinkron/offline, Bantuan, command palette, sheet AI, pencarian, dirty dot | 13 Des 2026 |
| `b2c8920` | Perbaikan pasca-uji: latar AI langsung tampil, daftar/muat/hapus Brand Kit tersimpan (simpan memperbarui yang terbaru), auto-sync jadwal saat berubah/tab aktif/online | 13 Des 2026 |
| `9d46ae1` | Redesain halaman Lainnya (kartu akun, grup menu berikon, aksi destruktif), tema tiga arah, status sinkron pindah ke akun, tab bar pill, tombol pasang PWA | 13 Des 2026 |
| `6c7a212` | Pindahkan tombol Beri Masukan ke bawah Tentang & Privasi | 13 Des 2026 |
| `065c8d2` | Tombstone sinkron: jadwal yang dihapus tidak muncul lagi; baris akunnya ikut dihapus saat sync berhasil (tetap tersimpan bila offline) | 13 Des 2026 |
| `9cd23ac` | Rapikan Studio (hasil hanya di langkah 3, hapus penomoran ganda), pemilih logo & placeholder netral, hapus Kembali duplikat, pisah halaman Akun/Sinkronisasi, 3 komposisi AI Visual, hapus layout Stiker Promo | 13 Des 2026 |
| `f4ee690` | Komposisi 9:16 native: pemisahan kanvas layout/output, Paket Harga Story (kartu bertumpuk, safe area UI), AI Visual Story (bawah/atas/kiri), AI Penuh full-bleed, 4 uji Story baru; Feed 4:5 terverifikasi 0 beda piksel | 13 Des 2026 |

## Catatan keputusan penting

- Satu engine/layout generik **“Paket Harga”**; perlakuan khusus Telkom hanya lewat **preset/tema Indibiz** yang bisa dipasang-dilepas.
- Nilai internal mode tidak berubah (`""` = Harga Tunggal, `"paket-harga"` = Multi-Paket) demi kompatibilitas data lama.
- Format data tersimpan `paketHarga`/`ketentuan`/`paketTema` tidak memerlukan migrasi skema (kolom JSONB `brand_kits.data`).
- Komposisi Story 9:16 native saat ini tersedia untuk **Paket Harga**, **AI Visual (bawah/atas/kiri)**, dan **AI Penuh**; layout lain tetap memakai fallback 4:5 + latar blur sampai punya komposisi vertikalnya sendiri.
- Safe area Story 9:16: konten kritis berada di y 150–1500 dari kanvas 1920 (atas 150, bawah 420 untuk UI Reels/TikTok).
- Pemilik sudah memerintahkan push ke `main` (13 Des 2026) setelah uji lulus; deploy GitHub Pages diverifikasi di https://zraa-skeleton.github.io/khairulazra.github.io/projects/content-automator/index.html
