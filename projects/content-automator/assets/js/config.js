(function () {
  // Tanggal lokal (bukan UTC) agar "hari ini" sesuai dengan kalender pengguna.
  function formatTanggalLokal(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function tanggalRelatif(offsetHari) {
    const date = new Date();
    date.setDate(date.getDate() + (offsetHari || 0));
    return formatTanggalLokal(date);
  }

  window.ContentAutomatorConfig = {
    STORAGE_SCHEDULE_KEY: "ca_schedule_items_v1",
    STORAGE_ONBOARDING_KEY: "ca_onboarding_dismissed_v1",
    STORAGE_THEME_KEY: "ca_theme_v1",
    STORAGE_SIDEBAR_KEY: "ca_sidebar_collapsed_v1",
    STORAGE_RECENT_LAYOUTS_KEY: "ca_recent_layouts_v1",
    STORAGE_AI_SETTINGS_KEY: "ca_ai_settings_v1",
    STORAGE_AI_ACTIVE_PROVIDERS_KEY: "ca_ai_active_providers_v1",
    STORAGE_SUPABASE_SESSION_KEY: "ca_supabase_session_v1",
    // Fase C — akun database Supabase. Proyek yang dipakai adalah proyek
    // Peta Riau (berbagi user pool auth dengan aplikasi peta tersebut).
    // URL/anon key di bawah adalah kunci publik frontend; keamanannya
    // dijaga Row Level Security. Tabel brand_kits/projects/schedules dibuat
    // dengan menjalankan supabase/schema.sql di SQL Editor proyek itu.
    //
    // AI sistem (managed AI): kunci provider TIDAK ada di file ini. Kunci
    // disimpan sebagai secret Edge Function Supabase dan hanya dikirim ke
    // browser sebagai hasil generate. Jalankan supabase/managed-ai.sql dan
    // deploy fungsi ai-proxy (lihat README).
    SUPABASE_URL: "https://vwuofdphlgyjbscrwtrl.supabase.co",
    SUPABASE_ANON_KEY: "sb_publishable_mB-V8Hd4ko8hU4F0KB9aIw_aGujlK8A",
    AI_PROXY_FUNCTION: "ai-proxy",
    APP_VERSION: "Trial Publik v2.23",
    // Tautan masukan penguji. Ganti baris ini dengan URL Google Form Anda
    // bila sudah dibuat; untuk sekarang mengarah ke email pemilik.
    FEEDBACK_URL:
      "mailto:khairulazra469@gmail.com?subject=Masukan%20Content%20Automator%20v2.23&body=Halo%2C%20saya%20sudah%20mencoba%20Content%20Automator.%20Masukan%20saya%3A%0A%0A",

    POSTER_THEMES: {
      "telkom-red": {
        name: "Telkom Digital Crimson",
        bgTop: "#7f1d1d",
        bgBottom: "#0f172a",
        accent: "#f87171",
        badgeBg: "#ef4444",
        badgeText: "#ffffff",
        cardBg: "rgba(15, 23, 42, 0.78)",
        tagLabel: "PROMO SPESIAL TELKOM"
      },
      "cyber-blue": {
        name: "Modern Tech Slate-Blue",
        bgTop: "#0c4a6e",
        bgBottom: "#0f172a",
        accent: "#38bdf8",
        badgeBg: "#0284c7",
        badgeText: "#ffffff",
        cardBg: "rgba(15, 23, 42, 0.8)",
        tagLabel: "LAYANAN DIGITAL & FIBER"
      },
      "emerald-clean": {
        name: "Clean Corporate Emerald",
        bgTop: "#064e3b",
        bgBottom: "#0f172a",
        accent: "#34d399",
        badgeBg: "#10b981",
        badgeText: "#052e16",
        cardBg: "rgba(15, 23, 42, 0.8)",
        tagLabel: "INFORMASI & PENGUMUMAN"
      }
    },

    // Jadwal contoh dibuat relatif terhadap hari ini, supaya demo selalu
    // terlihat segar kapan pun dibuka (tidak lagi terpaku ke Desember 2026).
    DEFAULT_SCHEDULES: [
      {
        id: "SCH-101",
        tanggal: tanggalRelatif(0),
        platform: "Instagram",
        produk: "IndiHome Paket 50 Mbps",
        harga: "Rp299.000/bln",
        pic: "Khairul Azra",
        caption: "Wifi ngebut tanpa buffering untuk kerja & streaming seisi rumah! Mulai Rp299.000/bln. Daftar sekarang sebelum kuota promo habis! #IndiHome #TelkomIndonesia #InternetCepat",
        status: "scheduled"
      },
      {
        id: "SCH-102",
        tanggal: tanggalRelatif(3),
        platform: "Facebook",
        produk: "Paket Bundling UMKM Digital",
        harga: "Diskon 20%",
        pic: "Tim Konten OJT",
        caption: "Tingkatkan produktivitas bisnis UMKM Anda dengan koneksi stabil dan layanan cloud terintegrasi dari Telkom. Hubungi kami untuk konsultasi gratis! #UMKMDigital #TelkomPekanbaru",
        status: "scheduled"
      },
      {
        id: "SCH-103",
        tanggal: tanggalRelatif(-2),
        platform: "Instagram",
        produk: "Promo Upgrade Speed",
        harga: "Rp199.000/bln",
        pic: "Tim Konten OJT",
        caption: "Baru tayang: upgrade kecepatan tanpa ganti paket. Cek area Anda sekarang! #IndiHome #InternetCepat",
        status: "published"
      }
    ]
  };

  // Diekspos kecil-kecilan agar modul lain memakai format tanggal yang sama.
  window.ContentAutomatorDates = {
    formatTanggalLokal,
    tanggalRelatif,
    today: () => formatTanggalLokal(new Date())
  };
})();
