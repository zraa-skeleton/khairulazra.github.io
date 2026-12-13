(function () {
  const cfg = window.ContentAutomatorConfig || {};
  const dates = window.ContentAutomatorDates || {};

  function todayStr() {
    if (dates.today) return dates.today();
    const now = new Date();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${m}-${d}`;
  }

  function buatIdBaru() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return "SCH-" + window.crypto.randomUUID().slice(0, 8).toUpperCase();
    }
    return "SCH-" + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1000);
  }

  let currentCaptions = [];
  let selectedCaptionIndex = 0;
  let activeScheduleId = null;
  let currentVariants = [];
  let selectedVariantId = null;
  let posterPhotoSource = null;
  let posterPhotoObjectUrl = "";
  let aiSettings = window.ContentAIProvider ? window.ContentAIProvider.loadSettings() : null;
  let aiBackgroundSource = null;
  let aiBrief = null;
  let aiCaptionMeta = { label: "Engine lokal", providerLabel: "", textModel: "" };
  let aiPosterMeta = null;
  let aiBusy = false;
  // Identitas baris proyek cloud terakhir yang tersimpan/dimuat, agar
  // perubahan setelah Generate (regenerate, ganti varian/caption) ikut
  // menyinkronkan baris yang sama, bukan membuat salinan baru.
  let cloudProjectId = null;
  let cloudProjectData = null;
  let cloudSavePromise = null;

  function showToast(msg) {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }
  window.showAppToast = showToast;
  window.showToastUrungkan = showToastUrungkan;

  // Toast dengan aksi pulihkan (undo) untuk penghapusan baris, muat preset,
  // dan pembuangan draf: pengguna selalu punya jalan kembali ±9 detik.
  function showToastUrungkan(pesan, labelAksi, pulihkan) {
    const container = document.getElementById("toastContainer");
    if (!container) {
      if (pulihkan) pulihkan();
      return;
    }
    const el = document.createElement("div");
    el.className = "toast";
    const teks = document.createElement("span");
    teks.textContent = pesan;
    el.appendChild(teks);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-mini btn-accent toast-action";
    btn.textContent = labelAksi;
    let selesai = false;
    const tutup = () => {
      if (selesai) return;
      selesai = true;
      el.remove();
    };
    btn.addEventListener("click", () => {
      tutup();
      if (pulihkan) pulihkan();
    });
    el.appendChild(btn);
    container.appendChild(el);
    setTimeout(tutup, 9000);
  }

  // Toast dengan satu tombol aksi (mis. "Pilih provider lain" ke halaman Mode)
  // supaya pengguna tidak perlu menebak harus ke mana setelah error.
  function showToastDenganAksi(pesan, labelAksi, halamanTujuan) {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast";
    const teks = document.createElement("span");
    teks.className = "toast-message";
    teks.textContent = pesan;
    el.appendChild(teks);
    const onSamePage = halamanTujuan && window.location && window.location.hash === "#" + halamanTujuan;
    if (labelAksi && !onSamePage) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-mini btn-accent toast-action";
      btn.textContent = labelAksi;
      btn.onclick = () => {
        el.remove();
        if (halamanTujuan === "akun" || halamanTujuan === "ai") {
          if (window.tampilkanHalamanAplikasi) window.tampilkanHalamanAplikasi(halamanTujuan, true, true);
          else window.location.hash = halamanTujuan;
        }
      };
      el.appendChild(btn);
    }
    container.appendChild(el);
    setTimeout(() => el.remove(), 8000);
  }

  // Petakan error teknis provider menjadi kalimat pengguna yang singkat plus
  // satu tindakan yang jelas. Teks teknis asli tetap masuk console.
  function tampilkanErrorAI(err, konteks, awalan) {
    const raw = String((err && (err.userMessage || err.message)) || "").trim();
    if (typeof console !== "undefined" && console.error) {
      console.error("[ContentAutomator] " + konteks + ":", raw || err);
    }
    const hay = raw.toLowerCase();
    const fallback =
      konteks === "tes-teks" || konteks === "tes-gambar" || konteks === "webllm-muat"
        ? ""
        : konteks === "gambar"
        ? "Poster lokal tetap dibuat."
        : konteks === "brief"
          ? "Brief lokal tetap dipakai."
          : konteks === "webllm"
            ? "Caption lokal tetap dibuat."
            : "Caption lokal tetap dibuat.";
    let hasil = null;
    if (/410|deprecated|dipensiunkan|tidak lagi didukung|no longer supported/.test(hay)) {
      hasil = {
        pesan: `${awalan} Model AI itu sudah tidak dipakai lagi oleh providernya. Pilih provider lain di halaman Mode. ${fallback}`,
        aksi: konteks === "gambar" ? "Pilih provider lain" : "Buka Mode",
        halaman: "ai"
      };
    } else if (/401|403|kunci ditolak|tidak valid|kedaluwarsa|belum diizinkan|belum termasuk daftar|sesi akun/.test(hay)) {
      hasil = {
        pesan: `${awalan} Akses AI untuk akun ini ditolak. Masuk ulang di halaman Akun atau pastikan akun Anda diizinkan memakai AI sistem. ${fallback}`,
        aksi: "Ke halaman Akun",
        halaman: "akun"
      };
    } else if (/404|belum ditemukan di server|not_found/.test(hay)) {
      hasil = {
        pesan: `${awalan} Layanan AI belum aktif di server situs. ${fallback}`,
        aksi: "Buka Mode",
        halaman: "ai"
      };
    } else if (/tidak terjangkau|failed to fetch|cors|preflight/.test(hay)) {
      hasil = {
        pesan: `${awalan} Layanan AI tidak terjangkau dari browser. ${fallback}`,
        aksi: "Buka Mode",
        halaman: "ai"
      };
    } else if (/429|kuota|rate limit/.test(hay)) {
      hasil = {
        pesan: `${awalan} Kuota layanan AI sedang habis. Coba lagi nanti atau pilih provider lain. ${fallback}`,
        aksi: "Buka Mode",
        halaman: "ai"
      };
    } else if (/width|height/.test(hay) && /additional|unevaluated|not allowed|invalid|tidak diizinkan/.test(hay)) {
      hasil = {
        pesan: `${awalan} Format permintaan gambar tidak cocok dengan provider itu. Pilih provider gambar lain di halaman Mode. ${fallback}`,
        aksi: "Pilih provider lain",
        halaman: "ai"
      };
    } else if (/belum dipasang|belum dikonfigurasi di server|kunci server/.test(hay)) {
      hasil = {
        pesan: `${awalan} Kunci provider belum dikonfigurasi pemilik di server. ${fallback}`
      };
    } else if (/timeout|terlalu lama/.test(hay)) {
      hasil = {
        pesan: `${awalan} Layanan AI terlalu lama merespons. Coba lagi sebentar lagi. ${fallback}`
      };
    } else if (/webgpu|webllm tidak didukung/.test(hay)) {
      hasil = {
        pesan: `${awalan} WebLLM tidak didukung browser ini. ${fallback}`
      };
    }
    if (!hasil) {
      const bersih = raw.replace(/^[^:]{0,60}gagal \(HTTP \d+\):\s*/i, "").slice(0, 160);
      hasil = { pesan: `${awalan} ${bersih ? bersih + " " : ""}${fallback}`.trim() };
    }
    if (hasil.aksi) showToastDenganAksi(hasil.pesan, hasil.aksi, hasil.halaman);
    else showToast(hasil.pesan);
    return hasil;
  }

  function nilaiInput(id) {
    const el = document.getElementById(id);
    return el ? String(el.value || "").trim() : "";
  }

  // --- Preset Paket Harga Indibiz (template khusus multi-paket) ----------
  // Teks preset sama dengan isi awal textarea di index.html; di sini menjadi
  // sumber untuk tombol "isi preset" dan pemuat Brand Kit/proyek lama.
  const PRESET_PAKET_INDIBIZ = [
    { label: "Internet Only", nilai: "50", satuan: "Mbps", harga: "320.000", mataUang: "Rp", periode: "/bulan", catatan: "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu" },
    { label: "Internet Only", nilai: "75", satuan: "Mbps", harga: "365.000", mataUang: "Rp", periode: "/bulan", catatan: "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu" },
    { label: "Internet Only", nilai: "100", satuan: "Mbps", harga: "440.000", mataUang: "Rp", periode: "/bulan", catatan: "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu" },
    { label: "Internet Only", nilai: "150", satuan: "Mbps", harga: "540.000", mataUang: "Rp", periode: "/bulan", catatan: "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu" },
    { label: "Internet Only", nilai: "200", satuan: "Mbps", harga: "675.000", mataUang: "Rp", periode: "/bulan", catatan: "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu" },
    { label: "Internet Only", nilai: "300", satuan: "Mbps", harga: "950.000", mataUang: "Rp", periode: "/bulan", catatan: "Upload: Download (1:2)\nBiaya Pasang Rp150 Ribu" }
  ];
  const PRESET_KETENTUAN_INDIBIZ = [
    "Speed di atas 100 Mbps mendapatkan ONT Premium",
    "Bandwidth upload download 1:2",
    "Diskon Biaya Pasang 70% (dari Rp 500.000 menjadi Rp 150.000)",
    "Harga Belum Termasuk PPN 11%"
  ];

  // Pisahkan teks harga menjadi mata uang, angka, dan periode:
  // "Rp45.000/pcs" -> { mataUang:"Rp", harga:"45.000", periode:"/pcs" },
  // "45.000 per sesi" -> periode "/sesi". Tanpa sufiks, periode kosong.
  function parseHargaPaket(raw) {
    let teks = String(raw || "").trim();
    let periode = "";
    const perSufiks = teks.match(/\s*(?:\/|per\s+)([A-Za-z][A-Za-z0-9_-]*)\s*$/i);
    if (perSufiks && /\d/.test(teks)) {
      periode = "/" + perSufiks[1];
      teks = teks.slice(0, perSufiks.index).trim();
    }
    let mataUang = "Rp";
    const prefix = teks.match(/^([A-Za-z$]{1,3})\s*(?=\d)/);
    if (prefix) {
      mataUang = prefix[1];
      teks = teks.slice(prefix[0].length).trim();
    }
    return { mataUang, harga: teks.replace(/\s+/g, " "), periode };
  }

  // Normalisasi periode yang diketik pengguna: "bulan" -> "/bulan", kosong tetap kosong.
  function normalisasiPeriode(raw) {
    const teks = String(raw || "").trim();
    if (!teks) return "";
    return teks.startsWith("/") ? teks : "/" + teks.replace(/^\//, "");
  }

  // Pisahkan teks nilai menjadi label bawaan (khusus jalur legacy), nilai
  // utama, dan satuan bebas apa pun (Mbps, pcs, ml, … — bukan khusus internet).
  function pisahNilaiPaket(teksNilai, labelBawa) {
    const mentah = String(teksNilai || "").trim();
    const m = mentah.match(/^(.*?)\s*(\d+(?:[.,]\d+)?)\s*([A-Za-z][A-Za-z0-9 /-]*)?$/i);
    if (m && m[2]) {
      return {
        label: labelBawa || m[1].trim() || "Paket",
        nilai: m[2],
        satuan: (m[3] || "").trim()
      };
    }
    return { label: labelBawa || "Paket", nilai: mentah, satuan: "" };
  }

  // Format Mode Teks v2 (4 segmen): "Label | Nilai Satuan | Harga Periode | Catatan".
  // Format lama 3 segmen ("Nilai Satuan | Harga | Catatan") tetap diterima.
  function parsePaketDariTeks(raw) {
    return String(raw || "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split("|").map((s) => s.trim());
        let label = "Paket";
        let nilaiMentah = "";
        let hargaMentah = "";
        let catatan = "";
        if (parts.length >= 4) {
          label = parts[0] || "Paket";
          nilaiMentah = parts[1] || "";
          hargaMentah = parts[2] || "";
          catatan = parts.slice(3).join(" | ");
        } else if (parts.length === 3) {
          nilaiMentah = parts[0] || "";
          hargaMentah = parts[1] || "";
          catatan = parts[2] || "";
        } else if (parts.length === 2) {
          nilaiMentah = parts[0] || "";
          hargaMentah = parts[1] || "";
        } else {
          nilaiMentah = parts[0] || "";
        }
        const nilaiSatuan = pisahNilaiPaket(nilaiMentah, parts.length >= 4 ? label : "");
        if (parts.length >= 4) nilaiSatuan.label = label;
        const hargaParsed = parseHargaPaket(hargaMentah);
        const catatanLines = catatan.split(/•|\n/).map((s) => s.trim()).filter(Boolean);
        return {
          label: nilaiSatuan.label,
          nilai: nilaiSatuan.nilai,
          kecepatan: nilaiSatuan.nilai,
          satuan: nilaiSatuan.satuan,
          harga: hargaParsed.harga,
          mataUang: hargaParsed.mataUang,
          periode: hargaParsed.periode,
          catatan: catatanLines.join("\n")
        };
      })
      .filter((p) => p.nilai || p.harga);
  }

  function teksDariPaket(list) {
    if (!Array.isArray(list)) return "";
    return list
      .map((p) => {
        if (!p || typeof p !== "object") return String(p || "");
        const catatanLines = Array.isArray(p.catatan)
          ? p.catatan
          : String(p.catatan || "").split(/\n|•/).map((s) => s.trim()).filter(Boolean);
        const nilai = String(p.nilai || p.kecepatan || "").trim();
        const nilaiSatuan = [nilai, String(p.satuan || "").trim()].filter(Boolean).join(" ");
        const hargaStr = (String(p.mataUang || "Rp").trim() + String(p.harga || "").trim() + normalisasiPeriode(p.periode)).trim();
        // Selalu 4 segmen agar parser v2 tidak tertukar dengan format lama 3 segmen.
        return [String(p.label || "Paket").trim(), nilaiSatuan, hargaStr, catatanLines.join(" • ")].join(" | ");
      })
      .filter(Boolean)
      .join("\n");
  }

  function parseKetentuanDariTeks(raw) {
    if (Array.isArray(raw)) return raw.map((s) => String(s || "").trim()).filter(Boolean);
    return String(raw || "")
      .split("\n")
      .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
      .filter(Boolean);
  }

  function teksDariKetentuan(list) {
    if (Array.isArray(list)) return list.join("\n");
    return parseKetentuanDariTeks(list).join("\n");
  }

  function hargaMulaiDariPaket(paket) {
    let best = null;
    (paket || []).forEach((p) => {
      const parsed = parseHargaPaket((p && p.harga) || "");
      const hargaBersih = p && p.harga ? parsed.harga : "";
      const angka = parseInt(hargaBersih.replace(/[^\d]/g, ""), 10);
      if (!isNaN(angka) && (best === null || angka < best.angka)) {
        best = {
          angka,
          teks: hargaBersih,
          mataUang: String((p && p.mataUang) || parsed.mataUang || "Rp").trim(),
          periode: normalisasiPeriode((p && p.periode) || parsed.periode)
        };
      }
    });
    return best ? "Mulai " + best.mataUang + best.teks + best.periode : "";
  }

  window.ContentPaketPreset = {
    PRESET_PAKET_INDIBIZ,
    PRESET_KETENTUAN_INDIBIZ,
    parsePaketDariTeks,
    teksDariPaket,
    parseHargaPaket,
    normalisasiPeriode,
    parseKetentuanDariTeks,
    teksDariKetentuan,
    hargaMulaiDariPaket,
    bacaBarisPaket,
    bacaBarisKetentuan
  };

  // --- Panel baris Paket Harga (UI khusus template paket) ----------------
  // Sumber data utama adalah baris-baris input di panel; textarea Mode Teks
  // dipertahankan sebagai jalur lanjutan dan tersinkron dua arah.
  function buatTombolHapusPaket(label) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-mini paket-hapus";
    btn.setAttribute("aria-label", label);
    btn.title = label;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML =
      '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>';
    btn.appendChild(svg);
    return btn;
  }

  function buatInputPaket(kelas, placeholder, nilai, ariaLabel) {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "paket-input " + kelas;
    input.placeholder = placeholder || "";
    input.value = nilai == null ? "" : String(nilai);
    input.setAttribute("aria-label", ariaLabel);
    return input;
  }

  function catatanKeDua(paket) {
    if (!paket) return ["", ""];
    const lines = Array.isArray(paket.catatan)
      ? paket.catatan.map((s) => String(s || "").trim()).filter(Boolean)
      : String(paket.catatan || "").split(/\n|•/).map((s) => s.trim()).filter(Boolean);
    return [lines[0] || "", lines.slice(1).join(" • ")];
  }

  function buatBarisPaket(paket) {
    const p = paket && typeof paket === "object" ? paket : {};
    const catatan = catatanKeDua(p);
    const row = document.createElement("div");
    row.className = "paket-row";

    const main = document.createElement("div");
    main.className = "paket-row-main";
    const num = document.createElement("span");
    num.className = "paket-row-num";
    num.textContent = "–";
    main.appendChild(num);
    main.appendChild(buatInputPaket("paket-label", "Nama paket (cth: Paket Hemat)", p.label || "", "Nama paket"));
    const nilaiUtama = buatInputPaket(
      "paket-nilai",
      "50 / Reguler",
      p.nilai || p.kecepatan || "",
      "Nilai utama paket (bebas: angka, nama, atau ukuran)"
    );
    main.appendChild(nilaiUtama);

    // Satuan teks bebas dengan saran datalist (Mbps, pcs, porsi, …) agar
    // template ini bisa dipakai bisnis apa pun, bukan hanya layanan internet.
    const satuan = buatInputPaket("paket-satuan", "Mbps", p.satuan || "", "Satuan nilai paket");
    satuan.setAttribute("list", "saranSatuanPaket");
    main.appendChild(satuan);

    const hargaWrap = document.createElement("div");
    hargaWrap.className = "paket-harga-wrap";
    const mataUang = buatInputPaket("paket-matauang", "Rp", p.mataUang || "Rp", "Mata uang harga");
    mataUang.setAttribute("list", "saranMataUangPaket");
    hargaWrap.appendChild(mataUang);
    const harga = buatInputPaket("paket-harga", "320.000", p.harga || "", "Harga paket");
    harga.inputMode = "decimal";
    hargaWrap.appendChild(harga);
    const periode = buatInputPaket("paket-periode", "/bulan", p.periode || "", "Periode harga (contoh: /bulan, /pcs, /sesi)");
    periode.setAttribute("list", "saranPeriodePaket");
    hargaWrap.appendChild(periode);
    main.appendChild(hargaWrap);

    const hapus = buatTombolHapusPaket("Hapus paket ini");
    hapus.addEventListener("click", () => {
      const snapPaket = bacaBarisPaket();
      const snapKetentuan = bacaBarisKetentuan();
      row.remove();
      window.sinkronBarisKeTeks();
      perbaruiNomorBaris();
      perbaruiRingkasanPaket();
      jadwalkanPratinjauPaket();
      showToastUrungkan("Paket dihapus.", "Urungkan", () => {
        renderBarisPaket(snapPaket, snapKetentuan);
        window.sinkronBarisKeTeks();
        perbaruiRingkasanPaket();
        jadwalkanPratinjauPaket();
      });
    });
    main.appendChild(hapus);
    row.appendChild(main);

    const noteRow = document.createElement("div");
    noteRow.className = "paket-row-note";
    noteRow.appendChild(buatInputPaket("paket-catatan1", "Catatan 1 — cth: Upload: Download (1:2)", catatan[0], "Catatan pertama paket"));
    noteRow.appendChild(buatInputPaket("paket-catatan2", "Catatan 2 — cth: Biaya Pasang Rp150 Ribu", catatan[1], "Catatan kedua paket"));
    row.appendChild(noteRow);
    return row;
  }

  function buatBarisKetentuan(teks) {
    const row = document.createElement("div");
    row.className = "ketentuan-row";
    const num = document.createElement("span");
    num.className = "ketentuan-num";
    num.textContent = "–";
    row.appendChild(num);
    row.appendChild(buatInputPaket("ketentuan-input", "Poin ketentuan…", teks || "", "Poin ketentuan"));
    const hapus = buatTombolHapusPaket("Hapus poin ketentuan ini");
    hapus.addEventListener("click", () => {
      const snapPaket = bacaBarisPaket();
      const snapKetentuan = bacaBarisKetentuan();
      row.remove();
      window.sinkronBarisKeTeks();
      perbaruiNomorBaris();
      jadwalkanPratinjauPaket();
      showToastUrungkan("Poin ketentuan dihapus.", "Urungkan", () => {
        renderBarisPaket(snapPaket, snapKetentuan);
        window.sinkronBarisKeTeks();
        perbaruiRingkasanPaket();
        jadwalkanPratinjauPaket();
      });
    });
    row.appendChild(hapus);
    return row;
  }

  function perbaruiNomorBaris() {
    const daftar = document.getElementById("daftarPaket");
    if (daftar) {
      Array.from(daftar.querySelectorAll(".paket-row")).forEach((row, i) => {
        const num = row.querySelector(".paket-row-num");
        if (num) num.textContent = String(i + 1);
      });
    }
    const daftarKet = document.getElementById("daftarKetentuan");
    if (daftarKet) {
      Array.from(daftarKet.querySelectorAll(".ketentuan-row")).forEach((row, i) => {
        const num = row.querySelector(".ketentuan-num");
        if (num) num.textContent = String(i + 1) + ".";
      });
    }
  }

  function nilaiBaris(row, kelas) {
    const node = row ? row.querySelector("." + kelas) : null;
    return node ? String(node.value || "").trim() : "";
  }

  function stripPrefixMataUang(teks, mataUang) {
    const bersih = String(teks || "").trim();
    const mu = String(mataUang || "").trim();
    if (mu && bersih.toLowerCase().startsWith(mu.toLowerCase())) return bersih.slice(mu.length).trim();
    return bersih.replace(/^rp\s*/i, "");
  }

  function bacaBarisPaket() {
    const daftar = document.getElementById("daftarPaket");
    if (!daftar) return [];
    return Array.from(daftar.querySelectorAll(".paket-row"))
      .map((row) => ({
        label: nilaiBaris(row, "paket-label"),
        nilai: nilaiBaris(row, "paket-nilai"),
        kecepatan: nilaiBaris(row, "paket-nilai"),
        satuan: nilaiBaris(row, "paket-satuan"),
        harga: stripPrefixMataUang(nilaiBaris(row, "paket-harga"), nilaiBaris(row, "paket-matauang")),
        mataUang: nilaiBaris(row, "paket-matauang") || "Rp",
        periode: normalisasiPeriode(nilaiBaris(row, "paket-periode")),
        catatan: [nilaiBaris(row, "paket-catatan1"), nilaiBaris(row, "paket-catatan2")].filter(Boolean).join("\n")
      }))
      .filter((p) => p.nilai || p.harga || p.catatan || p.label);
  }

  function bacaBarisKetentuan() {
    const daftar = document.getElementById("daftarKetentuan");
    if (!daftar) return [];
    return Array.from(daftar.querySelectorAll(".ketentuan-input"))
      .map((node) => String(node.value || "").trim())
      .filter(Boolean);
  }

  // Validasi bersifat pristine-aware (riset Baymard: hindari validasi dini):
  // baris baru/kosong belum ditandai merah sampai Harga-nya disentuh pengguna
  // atau tombol Pakai ditekan. Nilai utama opsional; wajib hanya Harga.
  function daftarBarisInvalid() {
    const daftar = document.getElementById("daftarPaket");
    if (!daftar) return [];
    return Array.from(daftar.querySelectorAll(".paket-row"))
      .map((row, i) => ({ row, index: i }))
      .filter(({ row }) => row.dataset.sentuhHarga === "1" && !nilaiBaris(row, "paket-harga"));
  }

  function barisPaketInvalid() {
    return daftarBarisInvalid().length;
  }

  function perbaruiRingkasanPaket() {
    const daftar = document.getElementById("daftarPaket");
    if (!daftar) return;
    const valid = bacaBarisPaket();
    const mulai = hargaMulaiDariPaket(valid);
    const ringkasan = document.getElementById("paketRingkasan");
    const invalid = barisPaketInvalid();
    if (ringkasan) {
      ringkasan.textContent = valid.length
        ? valid.length + " paket · " + mulai
        : "Belum ada paket yang lengkap";
    }
    Array.from(daftar.querySelectorAll(".paket-row")).forEach((row) => {
      const hargaKosong = !nilaiBaris(row, "paket-harga");
      const tampilInvalid = row.dataset.sentuhHarga === "1" && hargaKosong;
      row.classList.toggle("paket-row-invalid", tampilInvalid);
      const hEl = row.querySelector(".paket-harga");
      if (hEl) hEl.setAttribute("aria-invalid", tampilInvalid ? "true" : "false");
    });
    const validasi = document.getElementById("paketValidasi");
    if (validasi) {
      validasi.hidden = invalid === 0;
      if (invalid > 0) {
        const nomor = daftarBarisInvalid().map((e) => e.index + 1);
        validasi.textContent =
          nomor.length === 1
            ? "Baris " + nomor[0] + ": Harga kosong — isi Harga atau hapus barisnya."
            : "Baris " + nomor.join(", ") + ": Harga kosong — isi Harga atau hapus barisnya.";
      }
    }
    const btnPakai = document.getElementById("btnPakaiTemplatePaket");
    if (btnPakai) btnPakai.disabled = invalid > 0 || valid.length === 0;
    const hargaEl = document.getElementById("inpHarga");
    const sel = document.getElementById("inpTemplatePoster");
    if (hargaEl && sel && sel.value === "paket-harga") {
      hargaEl.placeholder = mulai || "Otomatis dari paket termurah";
    }
  }

  function renderBarisPaket(list, ketentuan) {
    const daftar = document.getElementById("daftarPaket");
    const daftarKet = document.getElementById("daftarKetentuan");
    if (daftar) {
      daftar.innerHTML = "";
      // Panel generik selalu mulai dari minimal satu baris agar bisa langsung
      // diisi; preset Indibiz mengisi baris-barisnya sendiri lewat tombolnya.
      const daftarFinal = list && list.length ? list : [{}];
      daftarFinal.forEach((p) => daftar.appendChild(buatBarisPaket(p)));
    }
    if (daftarKet) {
      daftarKet.innerHTML = "";
      (ketentuan || []).forEach((t) => daftarKet.appendChild(buatBarisKetentuan(t)));
    }
    perbaruiNomorBaris();
    perbaruiRingkasanPaket();
  }

  window.sinkronBarisKeTeks = function () {
    const set = (id, v) => {
      const node = document.getElementById(id);
      if (node) node.value = v;
    };
    set("inpPaketHarga", teksDariPaket(bacaBarisPaket()));
    set("inpKetentuan", teksDariKetentuan(bacaBarisKetentuan()));
    simpanDrafPaket();
  };

  window.sinkronTeksKeBaris = function () {
    renderBarisPaket(
      parsePaketDariTeks(nilaiInput("inpPaketHarga")),
      parseKetentuanDariTeks(nilaiInput("inpKetentuan"))
    );
    simpanDrafPaket();
  };

  // Draf panel tersimpan otomatis di localStorage perangkat ini agar refresh
  // di tengah pengisian tidak menghilangkan ketikan. Dipulihkan sekali saat
  // halaman dibuka dengan pilihan jelas untuk membuangnya.
  const KUNCI_DRAF_PAKET = "ca_paket_draft_v1";
  // Isian Studio & Identitas Usaha yang ikut dipulihkan setelah refresh.
  const ID_DRAF_FORM = [
    "inpProduk", "inpHarga", "inpPeriode", "inpAudiens", "inpBrand", "inpKota",
    "inpPlatform", "inpNada", "inpTemplate", "inpRasio", "inpTanggalTayang",
    "inpPic", "inpJadwalkanOtomatis", "inpKategori", "inpCta", "inpKontak",
    "inpWarnaUtama", "inpWarnaAksen", "inpPakaiWarnaBrand", "inpContohGaya",
    "inpLarangan"
  ];
  function ambilNilaiFormDraf() {
    const hasil = {};
    ID_DRAF_FORM.forEach((id) => {
      const node = document.getElementById(id);
      if (!node) return;
      hasil[id] = node.type === "checkbox" ? !!node.checked : node.value;
    });
    return hasil;
  }
  function terapkanNilaiFormDraf(map) {
    if (!map || typeof map !== "object") return;
    Object.keys(map).forEach((id) => {
      const node = document.getElementById(id);
      if (!node) return;
      if (node.type === "checkbox") node.checked = !!map[id];
      else node.value = map[id];
    });
  }
  let timerDrafPaket = null;
  function simpanDrafPaket() {
    clearTimeout(timerDrafPaket);
    timerDrafPaket = setTimeout(() => {
      try {
        localStorage.setItem(
          KUNCI_DRAF_PAKET,
          JSON.stringify({
            paketHarga: bacaBarisPaket(),
            ketentuan: bacaBarisKetentuan(),
            templatePoster: nilaiInput("inpTemplatePoster"),
            paketTema: nilaiInput("inpPaketTema"),
            produk: nilaiInput("inpProduk"),
            audiens: nilaiInput("inpAudiens"),
            brand: nilaiInput("inpBrand"),
            kota: nilaiInput("inpKota"),
            harga: nilaiInput("inpHarga"),
            periode: nilaiInput("inpPeriode"),
            form: ambilNilaiFormDraf(),
            disimpanPada: Date.now()
          })
        );
      } catch (_) {}
    }, 400);
  }

  function muatDrafPaket() {
    let draf = null;
    try {
      draf = JSON.parse(localStorage.getItem(KUNCI_DRAF_PAKET) || "null");
    } catch (_) {}
    if (!draf) return;
    const adaIsi =
      (Array.isArray(draf.paketHarga) && draf.paketHarga.length) ||
      String(draf.produk || "").trim() ||
      (draf.form && Object.keys(draf.form).some((k) => draf.form[k] && draf.form[k] !== ""));
    if (!adaIsi) return;
    const set = (id, v) => {
      const node = document.getElementById(id);
      if (node && v != null) node.value = v;
    };
    set("inpProduk", draf.produk);
    set("inpAudiens", draf.audiens);
    set("inpBrand", draf.brand);
    set("inpKota", draf.kota);
    set("inpHarga", draf.harga);
    set("inpPeriode", draf.periode);
    set("inpTemplatePoster", draf.templatePoster || "");
    set("inpPaketTema", draf.paketTema || "");
    terapkanNilaiFormDraf(draf.form);
    renderBarisPaket(draf.paketHarga || [], draf.ketentuan || []);
    window.sinkronBarisKeTeks();
    if (window.perbaruiValidasiTemplatePaket) window.perbaruiValidasiTemplatePaket();
    perbaruiPratinjauBrand();
    showToastUrungkan("Draf paket sebelumnya dipulihkan.", "Buang Draf", () => {
      clearTimeout(timerDrafPaket);
      renderBarisPaket([], []);
      window.sinkronBarisKeTeks();
      clearTimeout(timerDrafPaket);
      try {
        localStorage.removeItem(KUNCI_DRAF_PAKET);
      } catch (_) {}
      perbaruiRingkasanPaket();
      if (window.renderVarianDariForm) window.renderVarianDariForm();
    });
  }

  window.tambahPaketBaris = function (data) {
    const daftar = document.getElementById("daftarPaket");
    if (!daftar) return;
    daftar.appendChild(buatBarisPaket(data || {}));
    perbaruiNomorBaris();
    window.sinkronBarisKeTeks();
    perbaruiRingkasanPaket();
    jadwalkanPratinjauPaket();
    const inputBaru = daftar.querySelector(".paket-row:last-child .paket-nilai");
    if (inputBaru) inputBaru.focus();
  };

  window.tambahKetentuanBaris = function (teks) {
    const daftar = document.getElementById("daftarKetentuan");
    if (!daftar) return;
    daftar.appendChild(buatBarisKetentuan(teks || ""));
    perbaruiNomorBaris();
    window.sinkronBarisKeTeks();
    jadwalkanPratinjauPaket();
    const inputBaru = daftar.querySelector(".ketentuan-row:last-child .ketentuan-input");
    if (inputBaru) inputBaru.focus();
  };

  // jadwalkanPratinjau dideklarasikan di blok init bawah (function declaration,
  // ter-hoist); pemanggilan dari handler pengguna selalu setelah init selesai.
  function jadwalkanPratinjauPaket() {
    if (typeof jadwalkanPratinjau === "function") jadwalkanPratinjau();
  }

  window.terapkanTemplatePaket = function () {
    // Menekan tombol menerapkan menandai semua baris sebagai "disentuh":
    // mulai titik ini validasi penuh berlaku dan pesan menunjuk barisnya.
    const daftar = document.getElementById("daftarPaket");
    if (daftar) {
      Array.from(daftar.querySelectorAll(".paket-row")).forEach((row) => {
        row.dataset.sentuhHarga = "1";
      });
    }
    perbaruiRingkasanPaket();
    const valid = bacaBarisPaket();
    const invalidList = daftarBarisInvalid();
    if (!valid.length || invalidList.length > 0) {
      const nomor = invalidList.length ? invalidList[0].index + 1 : null;
      showToast(
        nomor
          ? "Baris " + nomor + ": Harga kosong — lengkapi atau hapus barisnya."
          : "Belum ada paket — isi minimal satu baris paket dulu."
      );
      const target = daftar && daftar.querySelector(".paket-row-invalid .paket-harga");
      if (target) target.focus();
      return;
    }
    window.sinkronBarisKeTeks();
    window.pilihModeTemplate("paket-harga");
    window.ciutkanPanelPaket(true);
    showToast("Template Paket Harga diterapkan — " + valid.length + " paket ditampilkan pada poster.");
    const canvas = document.getElementById("posterCanvas");
    if (canvas && canvas.scrollIntoView) canvas.scrollIntoView({ behavior: "smooth", block: "nearest" });
    if (canvas && canvas.focus) canvas.focus({ preventScroll: true });
  };

  window.ciutkanPanelPaket = function (target) {
    const panel = document.getElementById("panelPaketHarga");
    if (!panel) return;
    const ciut = typeof target === "boolean" ? target : !panel.classList.contains("paket-panel-ciut");
    panel.classList.toggle("paket-panel-ciut", ciut);
    const btn = document.getElementById("btnCiutkanPanel");
    if (btn) {
      btn.textContent = ciut ? "Ubah Paket" : "Ciutkan";
      btn.setAttribute("aria-expanded", String(!ciut));
    }
  };

  // Adaptasi form saat mode paket aktif (conditional disclosure): header
  // segmented, panel, label, dan field yang tidak dipakai ikut berubah.
  window.perbaruiValidasiTemplatePaket = function () {
    const sel = document.getElementById("inpTemplatePoster");
    const nilai = sel ? sel.value || "" : "";
    const paket = nilai === "paket-harga";

    document.querySelectorAll("[data-template-poster]").forEach((btn) => {
      const aktif = btn.getAttribute("data-template-poster") === nilai;
      btn.classList.toggle("is-selected", aktif);
      btn.setAttribute("aria-checked", aktif ? "true" : "false");
      // Pola radiogroup: satu tab stop untuk grup, panah untuk berpindah.
      btn.tabIndex = aktif ? 0 : -1;
    });

    const catatanRasio = document.getElementById("catatanRasioPaket");
    if (catatanRasio) catatanRasio.hidden = !paket;

    const produkEl = document.getElementById("inpProduk");
    if (produkEl) {
      produkEl.placeholder = paket ? "Contoh: Penawaran Paket Bulan Ini" : "Contoh: Kopi Susu Gula Aren";
    }
    const audiensEl = document.getElementById("inpAudiens");
    if (audiensEl) {
      audiensEl.placeholder = paket
        ? "Contoh: Untuk keluarga dan tim kantor"
        : "Contoh: Mahasiswa, UMKM, Keluarga";
    }

    const panel = document.getElementById("panelPaketHarga");
    if (panel) panel.hidden = !paket;

    const catatanMode = document.getElementById("catatanModeHarga");
    if (catatanMode) {
      catatanMode.textContent = paket
        ? "Poster memakai grid paket dari panel di bawah dan caption memakai harga termurah."
        : "Satu produk, satu harga — pilih dari 6 varian poster lokal.";
    }

    const setLabel = (id, teks) => {
      const node = document.getElementById(id);
      if (node) node.textContent = teks;
    };
    setLabel("lblProduk", paket ? "Headline Poster *" : "Nama Produk / Judul Promo *");
    setLabel("lblAudiens", paket ? "Subheadline Poster *" : "Target Audiens *");
    setLabel("lblHarga", paket ? "Harga Tunggal (otomatis)" : "Harga / Penawaran *");

    const hargaEl = document.getElementById("inpHarga");
    if (hargaEl) {
      hargaEl.required = !paket;
      hargaEl.disabled = paket;
      if (!paket) hargaEl.placeholder = "Contoh: Rp18.000";
    }

    // Palet & foto hanya dikunci oleh tema Indibiz; di mode paket generik
    // keduanya aktif kembali dan dipakai engine (aksen palet / foto pengguna).
    const temaEl = document.getElementById("inpPaketTema");
    const temaIndibiz = paket && temaEl && temaEl.value === "indibiz";
    const chipTema = document.getElementById("paketTemaAktif");
    if (chipTema) chipTema.hidden = !temaIndibiz;

    const grupPalet = document.getElementById("grupPalet");
    if (grupPalet) grupPalet.classList.toggle("field-nonaktif", !!temaIndibiz);
    const inpTemplate = document.getElementById("inpTemplate");
    if (inpTemplate) inpTemplate.disabled = !!temaIndibiz;
    perbaruiCatatanPalet();

    const grupFoto = document.getElementById("grupFoto");
    if (grupFoto) grupFoto.classList.toggle("field-nonaktif", !!temaIndibiz);
    const inpFoto = document.getElementById("inpFoto");
    if (inpFoto) inpFoto.disabled = !!temaIndibiz;
    const fotoStatus = document.getElementById("fotoStatus");
    if (fotoStatus) {
      if (!fotoStatus.dataset.asli) fotoStatus.dataset.asli = fotoStatus.textContent;
      fotoStatus.textContent = temaIndibiz
        ? "Foto tidak dipakai di tema Indibiz (visual memakai aset 5G statis)."
        : fotoStatus.dataset.asli;
    }

    if (paket) perbaruiRingkasanPaket();
  };

  window.pilihModeTemplate = function (nilai) {
    const sel = document.getElementById("inpTemplatePoster");
    if (sel) sel.value = nilai || "";
    window.perbaruiValidasiTemplatePaket();
    simpanDrafPaket();
    if (window.renderVarianDariForm) window.renderVarianDariForm();
    // Panel editor kini tepat di bawah segmented di puncak form; geser ke
    // tampilan terdekat sebagai umpan balik pilihan Multi-Paket.
    if ((nilai || "") === "paket-harga") {
      const panel = document.getElementById("panelPaketHarga");
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  // Preset Indibiz adalah satu-satunya perlakuan khusus Telkom: ia memasang
  // tema (logo, palet, visual 5G) beserta isi paketnya. Engine di luar itu
  // generik untuk semua bisnis; tema bisa dilepas kapan saja dari panel.
  window.isiPresetPaketIndibiz = function () {
    const set = (id, v) => {
      const node = document.getElementById(id);
      if (node) node.value = v;
    };
    // Snapshot keadaan sebelum preset menimpa, agar pengguna bisa urungkan.
    const snapshot = {
      paket: bacaBarisPaket(),
      ketentuan: bacaBarisKetentuan(),
      brand: nilaiInput("inpBrand"),
      produk: nilaiInput("inpProduk"),
      audiens: nilaiInput("inpAudiens"),
      tema: nilaiInput("inpPaketTema"),
      templatePoster: nilaiInput("inpTemplatePoster")
    };
    set("inpPaketHarga", teksDariPaket(PRESET_PAKET_INDIBIZ));
    set("inpKetentuan", PRESET_KETENTUAN_INDIBIZ.join("\n"));
    renderBarisPaket(PRESET_PAKET_INDIBIZ, PRESET_KETENTUAN_INDIBIZ);
    set("inpBrand", "Indibiz");
    set("inpProduk", "Internet Cepat Cuan Makin Dahsyat!");
    set("inpAudiens", "Lancarkan Operasional Bisnis Anda dengan Solusi Internet Premium dari Indibiz!");
    set("inpPaketTema", "indibiz");
    window.pilihModeTemplate("paket-harga");
    perbaruiPratinjauBrand();
    showToastUrungkan("Preset Indibiz (Telkom) diterapkan: tema, logo, dan 6 paket terisi.", "Urungkan", () => {
      set("inpBrand", snapshot.brand);
      set("inpProduk", snapshot.produk);
      set("inpAudiens", snapshot.audiens);
      set("inpPaketTema", snapshot.tema);
      renderBarisPaket(snapshot.paket, snapshot.ketentuan);
      window.sinkronBarisKeTeks();
      window.pilihModeTemplate(snapshot.templatePoster || "");
      perbaruiPratinjauBrand();
    });
  };

  window.lepasTemaPaket = function () {
    const temaEl = document.getElementById("inpPaketTema");
    if (temaEl) temaEl.value = "";
    window.perbaruiValidasiTemplatePaket();
    simpanDrafPaket();
    if (window.renderVarianDariForm) window.renderVarianDariForm();
    showToast("Tema Indibiz dilepas — isi paket tetap, tampilan kini mengikuti brand dan palet Anda.");
  };

  function bacaInputForm() {
    // Sumber utama paket/ketentuan adalah baris panel; textarea Mode Teks
    // menjadi cadangan bila panel belum dibangun (mis. sebelum init).
    const paketDariBaris = bacaBarisPaket();
    const ketentuanDariBaris = bacaBarisKetentuan();
    const brandKit = {
      kategori: nilaiInput("inpKategori"),
      cta: nilaiInput("inpCta"),
      kontak: nilaiInput("inpKontak"),
      warnaUtama: nilaiInput("inpWarnaUtama"),
      warnaAksen: nilaiInput("inpWarnaAksen"),
      useBrandColors: !!(document.getElementById("inpPakaiWarnaBrand") || {}).checked,
      contohGaya: nilaiInput("inpContohGaya"),
      larangan: nilaiInput("inpLarangan"),
      paketHarga: paketDariBaris.length ? paketDariBaris : parsePaketDariTeks(nilaiInput("inpPaketHarga")),
      ketentuan: ketentuanDariBaris.length ? ketentuanDariBaris : parseKetentuanDariTeks(nilaiInput("inpKetentuan")),
      templatePoster: nilaiInput("inpTemplatePoster") || "",
      paketTema: nilaiInput("inpPaketTema") || ""
    };
    return {
      produk: nilaiInput("inpProduk"),
      harga:
        nilaiInput("inpHarga") ||
        (brandKit.templatePoster === "paket-harga" ? hargaMulaiDariPaket(brandKit.paketHarga) : ""),
      periode: nilaiInput("inpPeriode"),
      audiens: nilaiInput("inpAudiens"),
      brand: nilaiInput("inpBrand"),
      kota: nilaiInput("inpKota"),
      kategori: brandKit.kategori,
      cta: brandKit.cta,
      kontak: brandKit.kontak,
      warnaUtama: brandKit.warnaUtama,
      warnaAksen: brandKit.warnaAksen,
      useBrandColors: brandKit.useBrandColors,
      contohGaya: brandKit.contohGaya,
      larangan: brandKit.larangan,
      paketHarga: brandKit.paketHarga,
      ketentuan: brandKit.ketentuan,
      templatePoster: brandKit.templatePoster,
      paketTema: brandKit.paketTema,
      brandKit,
      platform: nilaiInput("inpPlatform") || "Instagram",
      nada: nilaiInput("inpNada") || "Santai & Ramah",
      template: nilaiInput("inpTemplate") || "telkom-red",
      ratio: nilaiInput("inpRasio") || "feed",
      tanggalTayang: nilaiInput("inpTanggalTayang"),
      pic: nilaiInput("inpPic") || "Tim Konten OJT",
      photoSource: posterPhotoSource,
      referenceImageSource: posterPhotoSource,
      aiBackgroundSource
    };
  }

  function setPosterStatus(text) {
    const el = document.getElementById("posterStatusBar");
    if (el) el.textContent = text;
  }

  function setPosterSourceLabel(text) {
    const el = document.getElementById("posterSourceLabel");
    if (el) el.textContent = text;
  }

  function setCaptionSourceLabel(text) {
    const el = document.getElementById("captionSourceLabel");
    if (el) el.textContent = text;
  }

  function describeAi() {
    return window.ContentAIProvider ? window.ContentAIProvider.describeSettings(aiSettings) : null;
  }

  function aiSourceIsProvider() {
    return !!(aiSettings && aiSettings.sourceMode === "provider");
  }

  function aiMode() {
    const fromSelect = nilaiInput("aiModeSelect");
    if (fromSelect) return fromSelect;
    if (aiSettings && window.ContentAIProvider) {
      return window.ContentAIProvider.deriveMode(aiSettings);
    }
    return "demo";
  }

  function aiModeIsWebllm() {
    return aiMode() === "webllm";
  }

  function webllmModelId() {
    if (aiSettings && aiSettings.webllmModelId) return aiSettings.webllmModelId;
    return window.ContentAIProvider ? window.ContentAIProvider.DEFAULT_WEBLLM_MODEL : "";
  }

  function aiTextReady() {
    const desc = describeAi();
    return !!(desc && desc.readyText);
  }

  function aiImageReady() {
    const desc = describeAi();
    return !!(desc && desc.readyImage);
  }

  function refreshModeStatus() {
    const judul = document.getElementById("modeAktifJudul");
    const deskripsi = document.getElementById("modeAktifDeskripsi");
    const pillAi = document.getElementById("pillAiByok");
    const summary = document.getElementById("aiSettingsSummary");
    const keyStatus = document.getElementById("aiKeyStatus");
    const desc = describeAi();
    if (!desc) return;

    const modeNow = (aiSettings && aiSettings.mode) || desc.mode || aiMode();
    const pillDemoTop = document.getElementById("pillDemo");
    const pillWebllmTop = document.getElementById("pillWebllm");
    if (pillWebllmTop) {
      pillWebllmTop.classList.remove("is-active");
      pillWebllmTop.textContent = "WebLLM";
    }
    if (pillDemoTop) {
      pillDemoTop.classList.toggle("is-active", modeNow === "demo");
      pillDemoTop.textContent = modeNow === "demo" ? "DEMO • Aktif" : "DEMO";
    }

    if (modeNow === "demo" || modeNow === "webllm") {
      if (summary) summary.textContent = modeNow === "demo" ? "tanpa konfigurasi" : "model lokal bawaan";
      if (keyStatus) {
        keyStatus.textContent =
          modeNow === "demo"
            ? "Mode DEMO: tanpa AI eksternal dan tanpa kunci."
            : "Mode WebLLM: tanpa API key. Model berjalan lokal di browser ini.";
      }
      if (pillAi) {
        pillAi.classList.remove("is-active");
        pillAi.textContent = "AI Sistem • Tersedia";
      }
      if (modeNow === "webllm") {
        if (judul) judul.textContent = "Mode aktif: WebLLM";
        if (pillWebllmTop) {
          pillWebllmTop.classList.add("is-active");
          pillWebllmTop.textContent = "WebLLM • Aktif";
        }
        const webllm = window.ContentWebLLM;
        if (deskripsi) {
          if (!webllm || !webllm.isSupported()) {
            deskripsi.textContent = "WebLLM tidak didukung di browser ini (WebGPU tidak tersedia). Generate tetap memakai cadangan lokal.";
          } else if (webllm.loadedModelId()) {
            deskripsi.textContent = `Caption dan direktur desain memakai model lokal ${webllm.getModel(webllm.loadedModelId()).label}. Poster tetap digambar engine lokal.`;
          } else {
            deskripsi.textContent = "Caption dan direktur desain lokal tanpa kunci. Muat model dari halaman Mode bila belum terunduh.";
          }
        }
      } else {
        if (judul) judul.textContent = "Mode aktif: DEMO";
        if (deskripsi) deskripsi.textContent = "Poster dan caption dibuat engine lokal di browser ini. Tanpa kunci dan tanpa unduhan model.";
      }
      const sidebarModeEarly = document.getElementById("sidebarModeStatus");
      if (sidebarModeEarly && judul) sidebarModeEarly.textContent = judul.textContent;
      return;
    }

    if (summary) {
      const parts = [];
      if (desc.readyText) parts.push(`Teks: ${desc.textProviderLabel} • ${desc.textModel}`);
      if (desc.readyImage) parts.push(`Gambar: ${desc.imageProviderLabel} • ${desc.imageModel}`);
      summary.textContent = parts.length
        ? parts.join(" · ")
        : desc.signedIn
          ? "pilih provider di halaman Mode"
          : "masuk untuk memakai AI";
    }
    if (keyStatus) {
      keyStatus.textContent = !desc.signedIn
        ? "AI sistem hanya untuk akun yang masuk. Mode DEMO dan WebLLM tetap berjalan tanpa login."
        : desc.readyText || desc.readyImage
          ? "AI sistem aktif. Kunci provider dikelola pemilik di server; tidak ada kunci di perangkat ini."
          : "Pilih provider AI Text/Image di halaman Mode dengan tombol Gunakan.";
    }
    if (desc.readyText || desc.readyImage) {
      const labelTeks = desc.readyText ? `AI Teks ${desc.textProviderLabel}` : "";
      const labelGambar = desc.readyImage ? `AI Gambar ${desc.imageProviderLabel}` : "";
      if (judul) judul.textContent = `Mode aktif: ${[labelTeks, labelGambar].filter(Boolean).join(" • ")}`;
      if (deskripsi) {
        deskripsi.textContent =
          desc.readyText && desc.readyImage
            ? desc.posterMode === "full"
              ? `Caption/brief memakai ${desc.textModel}; gambar memakai ${desc.imageModel}. Mode AI Penuh aktif: periksa teks gambar dengan teliti.`
              : `Caption/brief memakai ${desc.textModel}; latar memakai ${desc.imageModel}. Teks produk/harga/CTA tetap ditimpakan engine lokal secara akurat.`
            : desc.readyText
              ? "Caption dan design brief memakai provider AI sistem. AI gambar belum dipilih, jadi poster memakai engine lokal."
              : "Provider gambar AI sistem siap. Caption memakai cadangan lokal dan brief dibuat lokal.";
      }
      if (pillAi) {
        pillAi.textContent =
          desc.readyText && desc.readyImage
            ? "AI Teks + Gambar • Aktif"
            : desc.readyText
              ? `${desc.textProviderLabel} • Teks Aktif`
              : `${desc.imageProviderLabel} • Gambar Aktif`;
        pillAi.classList.add("is-active");
      }
    } else if (aiSourceIsProvider()) {
      if (judul) judul.textContent = desc.signedIn ? "Mode aktif: AI dipilih — provider belum siap" : "Mode aktif: AI butuh login";
      if (deskripsi) {
        deskripsi.textContent = desc.signedIn
          ? "Pilih provider AI Text/Image di halaman Mode. Sebelum siap, Generate tetap memakai cadangan lokal."
          : "Masuk ke akun untuk memakai AI Text/Image sistem. Mode DEMO dan WebLLM tetap bisa tanpa login.";
      }
      if (pillAi) {
        pillAi.textContent = desc.signedIn ? "AI Sistem • Belum Siap" : "AI Sistem • Butuh Login";
        pillAi.classList.remove("is-active");
      }
    } else {
      if (judul) judul.textContent = "Mode aktif: DEMO";
      if (deskripsi) deskripsi.textContent = "Poster dan caption dibuat langsung di browser ini, tanpa login dan tanpa kunci API.";
      if (pillAi) {
        pillAi.textContent = "AI Sistem • Tersedia";
        pillAi.classList.add("is-active");
      }
    }
    const sidebarMode = document.getElementById("sidebarModeStatus");
    if (sidebarMode && judul) sidebarMode.textContent = judul.textContent;
  }

  function setelNilaiInput(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value == null ? "" : value;
  }

  const MODE_HINTS = {
    demo: "DEMO aktif: poster dan caption dibuat engine lokal di browser ini.",
    webllm: "WebLLM aktif: caption dan direktur desain berjalan lokal di browser. Tidak ada konfigurasi provider.",
    text: "AI Text Generate: caption dan brief dari provider AI sistem. Poster tetap digambar engine lokal.",
    "text-image": "AI Text + Image Generate: latar gambar dari AI, teks produk/harga/CTA tetap ditimpakan engine lokal secara akurat.",
    full: "FULL AI (eksperimental): model gambar ikut membuat teks di dalam gambar. Periksa nama, harga, dan CTA pada hasil."
  };

  // Baris konsekuensi tepat di bawah dropdown Mode: pengguna langsung tahu
  // apakah mode yang dipilih butuh login/izin, sebelum menekan Generate.
  function updateModeConsequence() {
    const el = document.getElementById("aiModeConsequence");
    if (!el) return;
    const mode = aiMode();
    const needsAi = mode === "text" || mode === "text-image" || mode === "full";
    const desc = describeAi();
    el.classList.remove("is-locked", "is-ready", "is-info");
    if (!needsAi) {
      el.classList.add("is-info");
      el.textContent =
        mode === "webllm"
          ? "Tanpa login — model AI berjalan lokal di browser ini."
          : "Tanpa login — semua dibuat di perangkat ini.";
      return;
    }
    if (!desc || !desc.signedIn) {
      el.classList.add("is-locked");
      el.innerHTML =
        "<strong>Wajib masuk.</strong> AI sistem hanya untuk akun yang sudah masuk dan diizinkan pemilik. " +
        '<a href="#akun">Masuk di halaman Akun</a>';
      return;
    }
    if (!aiAccess.allowed) {
      el.classList.add("is-locked");
      el.textContent =
        aiAccess.reason === "not-listed"
          ? "Belum diizinkan — akun ini belum termasuk daftar yang boleh memakai AI sistem. Hubungi pemilik situs bila Anda merasa seharusnya diizinkan."
          : aiAccess.message || "Izin akun belum dapat diperiksa. Coba lagi nanti.";
      return;
    }
    el.classList.add("is-ready");
    el.textContent =
      mode === "text"
        ? "Siap dipakai — pilih provider AI Text dengan tombol Gunakan di bawah."
        : "Siap dipakai — pilih provider AI Text dan AI Image dengan tombol Gunakan di bawah.";
  }

  function perbaruiModeCepatAI() {
    const mode = aiMode();
    const showText = mode === "text" || mode === "text-image" || mode === "full";
    const showImage = mode === "text-image" || mode === "full";
    const details = document.getElementById("aiSettingsDetails");
    if (details) details.style.display = showText || showImage ? "" : "none";
    const webllmCard = document.getElementById("webllmCard");
    if (webllmCard) webllmCard.hidden = mode !== "webllm";
    const textSection = document.getElementById("aiTextConfigSection");
    if (textSection) textSection.style.display = showText ? "" : "none";
    const imageSection = document.getElementById("aiImageConfigSection");
    if (imageSection) imageSection.style.display = showImage ? "" : "none";
    const allowRow = document.querySelector(".allow-image-row");
    if (allowRow) allowRow.style.display = showImage ? "" : "none";
    const hint = document.getElementById("aiModeHint");
    if (hint) hint.textContent = MODE_HINTS[mode] || MODE_HINTS.demo;
    updateModeConsequence();
    const quickStatus = document.getElementById("aiQuickStatus");
    const keyStatus = document.getElementById("aiKeyStatus");
    if (quickStatus) quickStatus.textContent = keyStatus ? keyStatus.textContent : "";
  }

  // Status "belum disimpan" tidak dipakai lagi: pilihan provider langsung berlaku.
  function updateAiDirtyStatus() {
    return false;
  }

  // Saat masuk mode AI teks + gambar / AI penuh, gunakan pasangan default
  // Gemini (teks) + Cloudflare FLUX (gambar) bila tersedia di katalog.
  function pilihProviderDefaultUntukMode(mode, paksa) {
    if (mode !== "text-image" && mode !== "full") return;
    if (!window.ContentAIProvider) return;
    const katalog =
      window.ContentAIProvider.getProviderCatalog
        ? window.ContentAIProvider.getProviderCatalog()
        : aiCatalog;
    if (!Array.isArray(katalog) || !katalog.length) return;
    const pilih = (kind, pola) => {
      if (!paksa && window.ContentAIProvider.getActiveProviderId(kind)) return true;
      const found = katalog.find(
        (p) => p.kind === kind && pola.test((p.label || "") + " " + (p.model || ""))
      );
      if (!found) return false;
      window.ContentAIProvider.setActiveProviderId(kind, found.id);
      return true;
    };
    pilih("text", /gemini/i);
    // Utamakan Cloudflare; FLUX hanya cadangan bila Cloudflare tidak ada.
    // (Label "Hugging Face FLUX" juga mengandung FLUX, jadi jangan satu pola.)
    if (!pilih("image", /cloudflare/i)) pilih("image", /flux/i);
    renderProviderCards();
    refreshModeStatus();
    perbaruiModeCepatAI();
  }

  window.ubahModePenggunaan = function (mode) {
    if (!window.ContentAIProvider) return;
    const saved = window.ContentAIProvider.loadSettings();
    const next = window.ContentAIProvider.normalizeSettings(
      Object.assign({}, saved, {
        mode: mode,
        // Memilih mode bergambar berarti niat memakai gambar AI; konfirmasi
        // biaya per generate tetap berlaku sebelum panggilan gambar.
        allowImageGeneration: mode === "text-image" || mode === "full" ? true : saved.allowImageGeneration
      })
    );
    aiSettings = window.ContentAIProvider.saveSettings(next);
    const sel = document.getElementById("aiModeSelect");
    if (sel) sel.value = mode;
    const allowEl = document.getElementById("inpAllowImageGeneration");
    if (allowEl) allowEl.checked = !!aiSettings.allowImageGeneration;
    if (aiSettings.posterMode === "local") {
      aiBackgroundSource = null;
      aiBrief = null;
      aiPosterMeta = null;
    }
    perbaruiModeCepatAI();
    refreshModeStatus();
    updateAiDirtyStatus();
    perbaruiPratinjauPrompt();
    if (mode === "webllm") refreshWebllmCard();
    if (aiSettings.posterMode === "local") renderVarianPoster(bacaInputForm());
    if (mode === "text-image" || mode === "full") pilihProviderDefaultUntukMode(mode, true);
    const descNow = describeAi();
    const aiNeedsLogin =
      (mode === "text" || mode === "text-image" || mode === "full") && descNow && !descNow.signedIn;
    const labels = {
      demo: "Mode DEMO aktif. Poster dan caption memakai engine lokal.",
      webllm: "Mode WebLLM aktif. Caption dan direktur desain berjalan lokal di browser.",
      text: aiNeedsLogin
        ? "Mode AI Text dipilih — wajib masuk dulu untuk memakainya. Mode DEMO tetap bisa dipakai."
        : aiTextReady()
          ? "Mode AI Text Generate aktif."
          : "Mode AI Text dipilih — pilih provider di halaman Mode agar siap.",
      "text-image": aiNeedsLogin
        ? "Mode AI Text + Image dipilih — wajib masuk dulu untuk memakainya. Mode DEMO tetap bisa dipakai."
        : aiImageReady()
          ? "Mode AI Text + Image aktif."
          : "Mode AI Text + Image dipilih — pilih provider teks dan gambar di halaman Mode.",
      full: aiNeedsLogin
        ? "Mode FULL AI dipilih (eksperimental) — wajib masuk dulu untuk memakainya."
        : "Mode FULL AI aktif (eksperimental). Periksa teks gambar dengan teliti."
    };
    showToast(labels[mode] || "Mode berubah.");
  };

  function refreshWebllmCard() {
    const api = window.ContentWebLLM;
    const sel = document.getElementById("selWebllmModel");
    const status = document.getElementById("webllmStatus");
    const btnLoad = document.getElementById("btnMuatWebllm");
    if (sel && api && !sel.options.length) {
      api.MODELS.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = `${m.label} — ${m.approxSize}`;
        opt.title = m.note;
        sel.appendChild(opt);
      });
    }
    if (sel) sel.value = webllmModelId();
    if (!status || !api) return;
    if (!api.isSupported()) {
      status.textContent = "WebLLM tidak didukung di browser ini (WebGPU tidak tersedia). Mode DEMO tetap berfungsi penuh.";
      if (btnLoad) btnLoad.disabled = true;
      if (sel) sel.disabled = true;
      return;
    }
    if (btnLoad) btnLoad.disabled = false;
    if (sel) sel.disabled = false;
    const modelId = sel ? sel.value : webllmModelId();
    if (api.loadedModelId() === modelId) {
      status.textContent = `Model aktif: ${api.getModel(modelId).label}. Caption dan direktur desain berjalan lokal.`;
    } else if (api.hasConsent(modelId)) {
      status.textContent = "Model sudah berada di cache browser ini. Klik Muat Model untuk mengaktifkannya, atau langsung klik Generate.";
    } else {
      status.textContent = `Model belum diunduh (${api.getModel(modelId).approxSize}). Klik Muat Model untuk menyetujui unduhan pertama pada perangkat ini.`;
    }
  }

  window.ubahModelWebllm = function (modelId) {
    if (!window.ContentAIProvider) return;
    const saved = window.ContentAIProvider.loadSettings();
    saved.webllmModelId = modelId;
    aiSettings = window.ContentAIProvider.saveSettings(saved);
    const api = window.ContentWebLLM;
    if (api && api.loadedModelId() && api.loadedModelId() !== modelId) {
      api.unload();
    }
    refreshWebllmCard();
    if (api) showToast(`Model WebLLM dipilih: ${api.getModel(modelId).label}. ${api.getModel(modelId).note}`);
  };

  window.muatModelWebllm = async function () {
    const api = window.ContentWebLLM;
    if (!api) return;
    const modelId = webllmModelId();
    const status = document.getElementById("webllmStatus");
    const wrap = document.getElementById("webllmProgressWrap");
    const bar = document.getElementById("webllmProgressBar");
    const text = document.getElementById("webllmProgressText");
    const btn = document.getElementById("btnMuatWebllm");
    if (btn) btn.disabled = true;
    if (wrap) wrap.hidden = false;
    try {
      await api.loadModel(modelId, {
        consented: true,
        onProgress: (report) => {
          const progress = typeof report.progress === "number" ? report.progress : 0;
          if (bar) bar.style.width = `${Math.round(progress * 100)}%`;
          if (text) text.textContent = report.text || `Mengunduh model… ${Math.round(progress * 100)}%`;
          if (status) status.textContent = "Mengunduh/menyiapkan model WebLLM…";
        }
      });
      if (bar) bar.style.width = "100%";
      if (text) text.textContent = "Model WebLLM siap dipakai pada mode WebLLM.";
      showToast("Model WebLLM berhasil dimuat. Mode WebLLM siap dipakai.");
    } catch (err) {
      if (text) text.textContent = "";
      tampilkanErrorAI(err, "webllm-muat", "Model WebLLM gagal dimuat — mode DEMO tetap berfungsi.");
    } finally {
      if (btn) btn.disabled = false;
      refreshWebllmCard();
      refreshModeStatus();
    }
  };

  window.hapusCacheWebllm = async function () {
    const api = window.ContentWebLLM;
    if (!api) return;
    try {
      await api.clearCache();
      const bar = document.getElementById("webllmProgressBar");
      if (bar) bar.style.width = "0%";
      refreshWebllmCard();
      refreshModeStatus();
      showToast("Cache model WebLLM dihapus dari browser ini.");
    } catch (_) {
      showToast("Cache model WebLLM tidak dapat dihapus pada browser ini.");
    }
  };

  // --- Halaman Mode: katalog provider AI sistem ----------------------------
  let aiCatalog = [];
  let aiAccess = { allowed: false, reason: "signed-out" };

  function renderProviderCards() {
    ["text", "image"].forEach((kind) => {
      const wrap = document.getElementById(kind === "text" ? "aiTextProviderGrid" : "aiImageProviderGrid");
      if (!wrap) return;
      wrap.innerHTML = "";
      const activeId = window.ContentAIProvider ? window.ContentAIProvider.getActiveProviderId(kind) : "";
      const list = aiCatalog.filter((p) => p.kind === kind);
      if (!list.length) {
        const empty = document.createElement("p");
        empty.className = "ai-note";
        empty.textContent = "Belum ada provider AI yang tersedia saat ini. Silakan gunakan mode DEMO atau WebLLM, atau kembali lagi nanti.";
        wrap.appendChild(empty);
        return;
      }
      list.forEach((p) => {
        const card = document.createElement("article");
        card.className = "ai-provider-card" + (p.id === activeId ? " is-active" : "");
        const title = document.createElement("h4");
        title.textContent = p.label;
        const model = document.createElement("p");
        model.className = "ai-provider-model";
        model.textContent = p.model;
        card.appendChild(title);
        if (p.id === activeId) {
          const badge = document.createElement("span");
          badge.className = "ai-provider-active-badge";
          badge.textContent = "AKTIF";
          card.appendChild(badge);
        }
        card.appendChild(model);
        if (p.notes) {
          const note = document.createElement("p");
          note.className = "ai-note";
          note.textContent = p.notes;
          card.appendChild(note);
        }
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-mini" + (p.id === activeId ? " btn-accent" : "");
        btn.textContent = p.id === activeId ? "Aktif" : "Gunakan";
        btn.disabled = p.id === activeId;
        btn.onclick = () => window.pilihProviderAI(kind, p.id);
        card.appendChild(btn);
        wrap.appendChild(card);
      });
    });
  }

  function refreshManagedAiUi() {
    updateModeConsequence();
    renderProviderCards();
    const status = document.getElementById("managedAiStatus");
    if (!status) return;
    const desc = describeAi();
    if (!desc) return;
    status.classList.remove("is-locked", "is-ready");
    if (!desc.signedIn) {
      status.classList.add("is-locked");
      status.innerHTML =
        'AI Text &amp; Image hanya untuk akun yang masuk. <a href="#akun">Masuk di halaman Akun</a> untuk memakai AI sistem. Mode DEMO dan WebLLM tetap bisa dipakai tanpa login.';
    } else if (!aiAccess.allowed) {
      status.classList.add("is-locked");
      status.textContent =
        aiAccess.reason === "not-listed"
          ? "Akun ini belum termasuk daftar yang diizinkan memakai AI sistem. Hubungi pemilik situs bila Anda merasa akun ini seharusnya diizinkan."
          : aiAccess.message || "Tidak dapat memeriksa izin akun. Coba lagi nanti.";
    } else {
      status.classList.add("is-ready");
      status.textContent = "Akun terverifikasi. Pilih provider AI Text dan AI Image dengan tombol Gunakan.";
    }
  }

  async function muatKatalogAi() {
    if (!window.ContentAccount) return;
    try {
      aiCatalog = await window.ContentAccount.listAiProviders();
      if (window.ContentAIProvider) window.ContentAIProvider.setProviderCatalog(aiCatalog);
    } catch (err) {
      aiCatalog = [];
      tampilkanErrorAI(err, "tes-teks", "Katalog AI belum dapat dimuat —");
    }
    try {
      aiAccess = await window.ContentAccount.checkAiAccess();
    } catch (_) {
      aiAccess = { allowed: false, reason: "error" };
    }
    refreshManagedAiUi();
    refreshModeStatus();
    pilihProviderDefaultUntukMode(aiMode(), false);
    if (window.ContentAccount && window.ContentAccount.isSignedIn() && window.muatRiwayatProyekCloud) {
      window.muatRiwayatProyekCloud({ silent: true });
    }
  }
  window.muatKatalogAi = muatKatalogAi;

  window.pilihProviderAI = function (kind, providerId) {
    const desc = describeAi();
    if (!desc || !desc.signedIn) {
      showToast("Masuk dulu untuk memakai AI sistem. Mode DEMO dan WebLLM tetap bisa tanpa login.");
      if (window.tampilkanHalamanAplikasi) window.tampilkanHalamanAplikasi("akun", true, true);
      return;
    }
    if (!aiAccess.allowed) {
      showToast("Akun ini belum diizinkan memakai AI. Hubungi pemilik.");
      return;
    }
    if (!window.ContentAIProvider) return;
    window.ContentAIProvider.setActiveProviderId(kind, providerId);
    renderProviderCards();
    refreshModeStatus();
    perbaruiModeCepatAI();
    const picked = aiCatalog.find((p) => p.id === providerId);
    showToast(`${kind === "text" ? "AI Text" : "AI Image"} sekarang memakai ${picked ? picked.label : providerId}.`);
  };

  window.perbaruiIzinGambarAi = function () {
    if (!window.ContentAIProvider) return;
    const allowEl = document.getElementById("inpAllowImageGeneration");
    const saved = window.ContentAIProvider.loadSettings();
    saved.allowImageGeneration = !!(allowEl && allowEl.checked);
    aiSettings = window.ContentAIProvider.saveSettings(saved);
    refreshModeStatus();
    perbaruiModeCepatAI();
  };

  function applyAiSettingsToForm() {
    if (!aiSettings || !window.ContentAIProvider) return;
    setelNilaiInput("aiModeSelect", aiSettings.mode || "demo");
    const allowEl = document.getElementById("inpAllowImageGeneration");
    if (allowEl) allowEl.checked = !!aiSettings.allowImageGeneration;
    refreshManagedAiUi();
    refreshModeStatus();
    perbaruiModeCepatAI();
    refreshWebllmCard();
    perbaruiPratinjauPrompt();
  }

  function collectAiSettingsFromForm(saveToStorage) {
    if (!window.ContentAIProvider) return aiSettings;
    const current = aiSettings || window.ContentAIProvider.loadSettings();
    const next = JSON.parse(JSON.stringify(current));
    const mode = nilaiInput("aiModeSelect") || next.mode || "demo";
    next.mode = mode;
    const fields = window.ContentAIProvider.modeFields(mode);
    next.sourceMode = fields.sourceMode;
    next.posterMode = fields.posterMode;
    const allowEl = document.getElementById("inpAllowImageGeneration");
    next.allowImageGeneration =
      mode === "text-image" || mode === "full" ? !!(allowEl && allowEl.checked) : fields.allowImageGeneration;
    const normalized = window.ContentAIProvider.normalizeSettings(next);
    if (saveToStorage) {
      aiSettings = window.ContentAIProvider.saveSettings(normalized);
      return aiSettings;
    }
    return normalized;
  }

  function refreshAiSettingsFromForm() {
    return aiSettings;
  }

  function perbaruiPratinjauPrompt() {
    const ta = document.getElementById("aiPromptPreview");
    if (!ta || !window.ContentAIProvider) return;
    try {
      ta.value = window.ContentAIProvider.buildCampaignPrompt(bacaInputForm()).preview;
    } catch (_) {
      ta.value = "";
    }
  }

  window.tesKoneksiAI = async function () {
    const btn = document.getElementById("btnTestAi");
    if (!window.ContentAIProvider) return;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Menghubungi…";
    }
    try {
      const result = await window.ContentAIProvider.testConnection();
      showToast(result.message);
    } catch (err) {
      tampilkanErrorAI(err, "tes-teks", "Tes provider teks gagal —");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Tes Provider Teks";
      }
    }
  };

  window.tesKesiapanAiImage = async function () {
    const btn = document.getElementById("btnTestAiImage");
    if (!window.ContentAIProvider) return;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Memeriksa…";
    }
    try {
      const result = await window.ContentAIProvider.probeImageConnection(aiSettings);
      showToast(result.message);
    } catch (err) {
      tampilkanErrorAI(err, "tes-gambar", "Pemeriksaan provider gambar gagal —");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Periksa Provider Gambar";
      }
    }
  };

  function fallbackCaptions(data) {
    aiCaptionMeta = { label: "Engine lokal", providerLabel: "", textModel: "" };
    setCaptionSourceLabel("Engine lokal (cadangan)");
    return window.CaptionEngine.generateLocalCaptions(data);
  }

  async function generateCaptionsOnly(data) {
    refreshAiSettingsFromForm();
    if (aiModeIsWebllm() && window.ContentWebLLM) {
      try {
        const result = await window.ContentWebLLM.generateCaptions(data, webllmModelId(), {});
        aiCaptionMeta = {
          label: `WebLLM • ${result.textModel}`,
          providerLabel: "WebLLM",
          textModel: result.textModel
        };
        setCaptionSourceLabel(`WebLLM • ${result.textModel}`);
        return result.captions;
      } catch (err) {
        tampilkanErrorAI(err, "webllm", "WebLLM gagal — memakai cadangan lokal.");
        return fallbackCaptions(data);
      }
    }
    if (!aiSourceIsProvider() || !aiTextReady() || !window.ContentAIProvider) {
      return fallbackCaptions(data);
    }
    try {
      const result = await window.ContentAIProvider.generateCaptions(data, aiSettings);
      aiCaptionMeta = {
        label: `AI Sistem • ${result.providerLabel}`,
        providerLabel: result.providerLabel,
        textModel: result.textModel
      };
      setCaptionSourceLabel(`AI Sistem • ${result.providerLabel} • ${result.textModel}`);
      return result.captions;
    } catch (err) {
      tampilkanErrorAI(err, "teks", "Caption AI gagal — memakai cadangan lokal.");
      return fallbackCaptions(data);
    }
  }

  async function generateAiVisual(data, existingBrief, allowBriefCall) {
    const result = { mode: "local", brief: existingBrief || null, cancelled: false };
    const desc = describeAi();
    // Paket Harga: hanya AI Penuh yang dilewati karena teksnya dibuat model
    // gambar. Mode teks + gambar boleh membuat LATAR saja; kartu, harga, dan
    // angka paket tetap digambar engine kanvas.
    if (data && data.templatePoster === "paket-harga" && desc && desc.posterMode === "full") {
      result.skippedPaket = true;
      setPosterSourceLabel("Template lokal (Paket Harga · AI Penuh dilewati)");
      return result;
    }
    if (!desc || desc.posterMode === "local") {
      setPosterSourceLabel("Template lokal");
      return result;
    }
    if (!aiImageReady()) {
      setPosterSourceLabel(desc.readyText ? `Caption AI • Poster lokal (${desc.providerLabel})` : "Template lokal");
      return result;
    }
    try {
      let brief = existingBrief || null;
      if (!brief && aiSourceIsProvider() && aiTextReady() && allowBriefCall !== false) {
        try {
          const briefResult = await window.ContentAIProvider.generateDesignBrief(data, aiSettings);
          brief = briefResult.brief;
        } catch (briefErr) {
          tampilkanErrorAI(briefErr, "brief", "Brief AI gagal — memakai brief lokal untuk gambar.");
          brief = window.ContentAIProvider.buildLocalBrief(data);
        }
      }
      if (!brief) brief = window.ContentAIProvider.buildLocalBrief(data);
      aiBrief = brief;
      const imageResult = await window.ContentAIProvider.generateImage(data, brief, aiSettings);
      aiBackgroundSource = imageResult.source;
      // Salinan formData bisa dibuat sebelum AI selesai; isi juga di objek itu
      // agar varian AI langsung memakai latar baru tanpa perlu pindah halaman.
      if (data) data.aiBackgroundSource = imageResult.source;
      aiPosterMeta = {
        providerLabel: imageResult.providerLabel,
        imageProviderLabel: imageResult.imageProviderLabel || imageResult.providerLabel,
        requestedProviderId: imageResult.requestedProviderId || "",
        imageModel: imageResult.imageModel,
        posterMode: imageResult.posterMode,
        mood: brief.mood || "",
        rationale: brief.rationale || ""
      };
      setPosterSourceLabel(imageResult.posterMode === "full" ? "AI Penuh • periksa teks gambar" : "AI Visual + Teks Akurat");
      result.mode = imageResult.posterMode === "full" ? "full" : "visual";
      result.brief = brief;
      return result;
    } catch (err) {
      aiBackgroundSource = null;
      aiPosterMeta = null;
      setPosterSourceLabel("Poster lokal (fallback AI)");
      tampilkanErrorAI(err, "gambar", "Visual AI gagal — memakai poster lokal.");
      result.error = err;
      return result;
    }
  }

  function sisipkanVarianAI(data) {
    if (data && data.templatePoster === "paket-harga") return null;
    if (!aiBackgroundSource) return null;
    const merge = window.ContentSyncMerge || {};
    const dataRender = merge.gabungDataLatar
      ? merge.gabungDataLatar(data, aiBackgroundSource)
      : data;
    const paletteId = (window.PosterEngine.defaultSpec(dataRender) || {}).paletteId;
    const palette = window.PosterEngine.getPalette ? window.PosterEngine.getPalette(paletteId, dataRender) : null;
    const definisi =
      aiPosterMeta && aiPosterMeta.posterMode === "full"
        ? [{ layoutId: "ai-penuh", layoutName: "AI Penuh (Eksperimental)" }]
        : [
            { layoutId: "ai-visual", layoutName: "AI Visual + Teks Akurat" },
            { layoutId: "ai-visual-atas", layoutName: "AI Visual + Teks Atas" },
            { layoutId: "ai-visual-kiri", layoutName: "AI Visual + Teks Kiri" }
          ];
    const baru = definisi.map((d, i) => {
      const spec = { layoutId: d.layoutId, paletteId, ratio: (dataRender && dataRender.ratio) || "feed" };
      const cnv = document.createElement("canvas");
      const dataUrl = window.PosterEngine.renderVariant(dataRender, spec, cnv);
      return {
        id: `VAR-AI-${Date.now()}-${i}`,
        spec,
        layoutId: d.layoutId,
        paletteId,
        layoutName: d.layoutName,
        paletteName: palette ? palette.name : "Palet Brand",
        dataUrl
      };
    });
    currentVariants = [
      ...baru,
      ...currentVariants.filter((v) => String(v.layoutId || "").indexOf("ai-") !== 0)
    ].slice(0, 6);
    selectedVariantId = baru[0].id;
    renderGallery(currentVariants);
    renderMainPoster(dataRender, baru[0].spec);
    perbaruiGaleriSelection();
    return baru[0];
  }

  function getSelectedVariant() {
    return currentVariants.find((v) => v.id === selectedVariantId) || null;
  }

  function perbaruiGaleriSelection() {
    const grid = document.getElementById("posterVariantGrid");
    const countEl = document.getElementById("variantCount");
    const selected = getSelectedVariant();
    if (grid) {
      Array.prototype.forEach.call(grid.children, (btn) => {
        btn.classList.toggle("selected", btn.getAttribute("data-variant-id") === selectedVariantId);
      });
    }
    if (countEl && selected) {
      countEl.textContent = `${currentVariants.length} varian • ${selected.layoutName} • ${selected.paletteName}`;
    }
  }

  function renderMainPoster(data, spec) {
    const useSpec = spec || (getSelectedVariant() && getSelectedVariant().spec) || window.PosterEngine.defaultSpec(data);
    window.PosterEngine.renderVariant(data, useSpec);
    perbaruiMiniPreview();
  }

  // Salinan kecil poster untuk bilah pratinjau lengket di HP.
  function perbaruiMiniPreview() {
    const mini = document.getElementById("miniPreviewCanvas");
    const utama = document.getElementById("posterCanvas");
    if (!mini || !utama || !mini.getContext) return;
    try {
      const ctx = mini.getContext("2d");
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, mini.width, mini.height);
      const rasio = Math.min(mini.width / utama.width, mini.height / utama.height);
      const w = utama.width * rasio;
      const h = utama.height * rasio;
      ctx.drawImage(utama, (mini.width - w) / 2, (mini.height - h) / 2, w, h);
    } catch (_) {}
  }

  function renderGallery(variants) {
    const grid = document.getElementById("posterVariantGrid");
    if (!grid) return;
    grid.innerHTML = "";
    variants.forEach((v) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "variant-thumb" + (v.id === selectedVariantId ? " selected" : "");
      btn.setAttribute("data-variant-id", v.id);
      btn.title = `${v.layoutName} — ${v.paletteName}`;

      const img = document.createElement("img");
      img.src = v.dataUrl;
      img.alt = `Varian poster ${v.layoutName} (${v.paletteName})`;
      img.loading = "lazy";

      const name = document.createElement("span");
      name.className = "variant-name";
      name.textContent = v.layoutName;

      btn.appendChild(img);
      btn.appendChild(name);
      btn.onclick = () => window.pilihVarianPoster(v.id);
      grid.appendChild(btn);
    });
  }

  function renderVarianPoster(data, directive) {
    const jumlahVarian =
      window.matchMedia && window.matchMedia("(max-width: 640px)").matches ? 4 : 6;
    const semuaVarian = window.PosterEngine.generateVariants(data, jumlahVarian, directive || null);
    // Di mode Paket Harga hanya varian paket yang ditawarkan: varian generik
    // satu-harga akan membuang informasi multi-paket tanpa peringatan.
    const modePaket = !!(data && data.templatePoster === "paket-harga");
    const khususPaket = modePaket ? semuaVarian.filter((v) => v.layoutId === "paket-harga") : [];
    currentVariants = khususPaket.length ? khususPaket : semuaVarian;
    selectedVariantId = currentVariants.length ? currentVariants[0].id : null;
    const variantCount = document.getElementById("variantCount");
    if (variantCount) {
      variantCount.textContent = modePaket
        ? "1 varian · Paket Harga"
        : currentVariants.length + " varian";
    }
    renderGallery(currentVariants);
    renderMainPoster(data, getSelectedVariant() ? getSelectedVariant().spec : null);
    perbaruiGaleriSelection();
    return currentVariants;
  }

  window.pilihVarianPoster = function (variantId) {
    const variant = currentVariants.find((v) => v.id === variantId);
    if (!variant) return;
    selectedVariantId = variantId;
    const data = bacaInputForm();
    renderMainPoster(data, variant.spec);
    perbaruiGaleriSelection();
    syncProyekCloud({
      varianLayout: variant.layoutName,
      varianPalet: variant.paletteName,
      thumbnail: buatThumbnailPoster(240)
    });
    showToast(`Varian "${variant.layoutName}" dipilih.`);
  };

  window.renderVarianDariForm = function () {
    renderVarianPoster(bacaInputForm());
  };

  // Live preview saat mengetik: pertahankan layout/palet yang sedang dipilih,
  // hanya teksnya yang berubah.
  window.renderPosterDariForm = function () {
    const data = bacaInputForm();
    renderMainPoster(data, null);
  };

  // --- Muat kembali proyek dari akun ke Studio (Fase E/F-05) ----------------
  function pisahCaptionTersimpan(raw) {
    const text = String(raw || "").trim();
    const idx = text.lastIndexOf("\n\n#");
    if (idx >= 0) return { teks: text.slice(0, idx).trim(), hashtags: text.slice(idx + 2).trim() };
    return { teks: text, hashtags: "" };
  }

  function perbaruiTombolSimpanProyek(keadaan) {
    const btn = document.getElementById("btnSimpanProyek");
    const st = document.getElementById("statusSimpanProyek");
    if (!btn) return;
    if (keadaan === "tersimpan") {
      btn.disabled = false;
      btn.textContent = "Tersimpan ✓";
      if (st) st.textContent = "Tersimpan di akun. Perubahan caption/poster berikutnya memperbarui baris yang sama.";
    } else if (keadaan === "menyimpan") {
      btn.disabled = true;
      btn.textContent = "Menyimpan…";
      if (st) st.textContent = "Menyimpan ke akun…";
    } else {
      btn.disabled = !cloudProjectData;
      btn.textContent = "Simpan ke Proyek";
      if (st) st.textContent = cloudProjectData
        ? "Belum disimpan. Klik untuk menambahkannya ke riwayat proyek."
        : "Generate dulu, lalu simpan bila ingin masuk riwayat.";
    }
  }

  window.simpanProyekSekarang = async function () {
    if (!cloudProjectData) {
      showToast("Generate dulu sebelum menyimpan proyek.");
      return;
    }
    if (!window.ContentAccount || !window.ContentAccount.isSignedIn()) {
      showToastDenganAksi("Masuk dulu untuk menyimpan proyek ke akun.", "Ke halaman Akun", "akun");
      return;
    }
    perbaruiTombolSimpanProyek("menyimpan");
    try {
      const row = cloudProjectId
        ? await window.ContentAccount.updateProject(cloudProjectId, cloudProjectData)
        : await window.ContentAccount.saveProject(cloudProjectData);
      if (row && row.id) cloudProjectId = row.id;
      perbaruiTombolSimpanProyek("tersimpan");
      showToast("Proyek disimpan ke akun Anda.");
      if (window.muatRiwayatProyekCloud) window.muatRiwayatProyekCloud({ silent: true });
    } catch (err) {
      perbaruiTombolSimpanProyek("belum");
      const detail = String((err && (err.userMessage || err.message)) || "").trim();
      showToastDenganAksi(
        "Gagal menyimpan proyek." + (detail ? " (" + detail.slice(0, 140) + ")" : ""),
        "Ke halaman Akun",
        "akun"
      );
    }
  };

  // Sinkronkan perubahan pasca-Generate ke baris proyek cloud yang sama.
  // Kegagalan dilaporkan sekali secara jujur; data lokal tetap yang terbaru.
  async function syncProyekCloud(patch) {
    if (!window.ContentAccount || !window.ContentAccount.isSignedIn() || !cloudProjectData) return;
    if (cloudSavePromise) {
      try {
        await cloudSavePromise;
      } catch (_) {}
    }
    if (!cloudProjectId) return;
    const merged = Object.assign({}, cloudProjectData, patch || {});
    try {
      await window.ContentAccount.updateProject(cloudProjectId, merged);
      cloudProjectData = merged;
    } catch (err) {
      if (typeof console !== "undefined" && console.error) {
        console.error("[ContentAutomator] Gagal menyinkronkan proyek ke akun:", (err && (err.userMessage || err.message)) || err);
      }
      const detailSinkron = String((err && (err.userMessage || err.message)) || "").trim();
      showToastDenganAksi(
        "Perubahan belum tersinkron ke akun." +
          (detailSinkron ? " (" + detailSinkron.slice(0, 140) + ")" : "") +
          " Data di perangkat ini tetap yang terbaru.",
        "Ke halaman Akun",
        "akun"
      );
    }
  }

  window.muatProyekKeStudio = function (project) {
    const data = project && project.data && typeof project.data === "object" ? project.data : project || {};
    const bk = data.brandKit && typeof data.brandKit === "object" ? data.brandKit : {};
    setelNilaiInput("inpProduk", data.produk || "");
    setelNilaiInput("inpHarga", data.harga || "");
    setelNilaiInput("inpPeriode", data.periode || "");
    setelNilaiInput("inpAudiens", data.audiens || "");
    setelNilaiInput("inpBrand", data.brand || "");
    setelNilaiInput("inpKota", data.kota || "");
    setelNilaiInput("inpTanggalTayang", data.tanggalTayang || todayStr());
    setelNilaiInput("inpPic", data.pic || "");
    setelNilaiInput("inpKategori", bk.kategori || data.kategori || "");
    setelNilaiInput("inpCta", bk.cta || data.cta || "");
    setelNilaiInput("inpKontak", bk.kontak || data.kontak || "");
    setelNilaiInput("inpWarnaUtama", bk.warnaUtama || data.warnaUtama || "#7f1d1d");
    setelNilaiInput("inpWarnaAksen", bk.warnaAksen || data.warnaAksen || "#f87171");
    setelNilaiInput("inpContohGaya", bk.contohGaya || data.contohGaya || "");
    setelNilaiInput("inpLarangan", bk.larangan || data.larangan || "");
    setelNilaiInput(
      "inpPaketHarga",
      teksDariPaket((bk.paketHarga && bk.paketHarga.length ? bk.paketHarga : data.paketHarga) || [])
    );
    setelNilaiInput(
      "inpKetentuan",
      teksDariKetentuan((bk.ketentuan && bk.ketentuan.length ? bk.ketentuan : data.ketentuan) || [])
    );
    const pakaiWarna = document.getElementById("inpPakaiWarnaBrand");
    if (pakaiWarna) pakaiWarna.checked = !!(bk.useBrandColors || data.useBrandColors);
    const setSelect = (id, value) => {
      const node = document.getElementById(id);
      if (!node || !value) return;
      if (Array.prototype.some.call(node.options, (o) => o.value === value)) node.value = value;
    };
    setSelect("inpPlatform", data.platform);
    setSelect("inpNada", data.nada);
    setSelect("inpTemplate", data.template);
    setSelect("inpRasio", data.ratio);
    // Mode template kini segmented control + hidden input, bukan <select>:
    // nilai ditulis langsung lalu UI panel/segmented diperbarui.
    const selTemplatePoster = document.getElementById("inpTemplatePoster");
    if (selTemplatePoster) selTemplatePoster.value = bk.templatePoster || data.templatePoster || "";
    const selPaketTema = document.getElementById("inpPaketTema");
    if (selPaketTema) selPaketTema.value = bk.paketTema || data.paketTema || "";
    if (window.sinkronTeksKeBaris) window.sinkronTeksKeBaris();
    if (window.perbaruiValidasiTemplatePaket) window.perbaruiValidasiTemplatePaket();

    // Foto produk tidak disimpan di akun: kosongkan agar poster lama tidak
    // tercampur dengan proyek yang dimuat.
    posterPhotoSource = null;
    if (posterPhotoObjectUrl) {
      URL.revokeObjectURL(posterPhotoObjectUrl);
      posterPhotoObjectUrl = "";
    }
    const fotoInput = document.getElementById("inpFoto");
    if (fotoInput) fotoInput.value = "";
    const btnHapusFoto = document.getElementById("btnHapusFoto");
    if (btnHapusFoto) btnHapusFoto.style.display = "none";
    const fotoStatus = document.getElementById("fotoStatus");
    if (fotoStatus) fotoStatus.textContent = "Proyek dimuat tanpa foto (foto tidak disimpan di akun).";
    aiBackgroundSource = null;
    aiBrief = null;
    aiPosterMeta = null;

    const cap = pisahCaptionTersimpan(data.caption);
    currentCaptions = [
      {
        opsi: "Opsi A",
        gaya: "Tersimpan di akun",
        teks: cap.teks || "(caption kosong)",
        hashtags: cap.hashtags
      }
    ];
    selectedCaptionIndex = 0;
    renderKartuCaption(currentCaptions);

    cloudProjectId = project && project.id ? project.id : null;
    cloudProjectData = JSON.parse(JSON.stringify(data));
    cloudSavePromise = null;
    perbaruiTombolSimpanProyek(cloudProjectId ? "tersimpan" : "belum");

    activeScheduleId =
      data.scheduleId && window.ContentScheduler.getSchedules().some((s) => s.id === data.scheduleId)
        ? data.scheduleId
        : null;

    window.tampilkanHalamanAplikasi("studio", true, true);
    renderVarianPoster(bacaInputForm());
    perbaruiPratinjauPrompt();
    perbaruiPratinjauBrand();
    showToast("Proyek dari akun dimuat ke Studio. Periksa teks sebelum generate ulang.");
  };

  // Caption ikut berubah saat Platform/Gaya diganti (mode lokal saja, agar
  // caption AI yang sudah dibuat tidak tertimpa).
  let timerCaptionLangsung = null;
  function jadwalkanCaptionLangsung() {
    if (aiMode() !== "demo") return;
    clearTimeout(timerCaptionLangsung);
    timerCaptionLangsung = setTimeout(() => {
      renderKartuCaption(window.CaptionEngine.generateLocalCaptions(bacaInputForm()));
    }, 350);
  }

  function perbaruiCatatanPalet() {
    const note = document.getElementById("catatanPalet");
    if (!note) return;
    const paket = nilaiInput("inpTemplatePoster") === "paket-harga";
    const tema = nilaiInput("inpPaketTema") === "indibiz";
    const brand = document.getElementById("inpPakaiWarnaBrand");
    let teks = "Mengubah palet warna poster.";
    let peringatan = false;
    if (tema) {
      teks = "Tema Indibiz aktif — pilihan warna dinonaktifkan.";
      peringatan = true;
    } else if (paket) {
      teks = "Mode Daftar Paket memakai palet terangnya sendiri.";
      peringatan = true;
    } else if (brand && brand.checked) {
      teks = "Warna brand aktif di Identitas Usaha menggantikan pilihan ini.";
      peringatan = true;
    }
    note.textContent = teks;
    note.classList.toggle("is-warning", peringatan);
  }

  function renderKartuCaption(list) {
    currentCaptions = list || [];
    const container = document.getElementById("captionList");
    const pill = document.getElementById("selectedCaptionPill");
    if (!container) return;

    container.innerHTML = "";
    currentCaptions.forEach((item, idx) => {
      const isSelected = idx === selectedCaptionIndex;
      const card = document.createElement("div");
      card.className = `caption-card ${isSelected ? "selected" : ""}`;

      const top = document.createElement("div");
      top.className = "caption-card-top";

      const label = document.createElement("span");
      label.className = "opt-label";
      label.textContent = `${item.opsi} • ${item.gaya}`;

      const actions = document.createElement("div");
      actions.className = "caption-actions";

      const btnPilih = document.createElement("button");
      btnPilih.type = "button";
      btnPilih.className = `btn-mini ${isSelected ? "btn-accent" : ""}`;
      btnPilih.textContent = isSelected ? "Terpilih" : "Gunakan";
      btnPilih.onclick = () => {
        selectedCaptionIndex = idx;
        renderKartuCaption(currentCaptions);
        if (activeScheduleId) {
          const fullText = `${item.teks}\n\n${item.hashtags}`;
          window.ContentScheduler.updateCaptionForSchedule(activeScheduleId, fullText);
          syncProyekCloud({ caption: fullText });
          showToast(`${item.opsi} diterapkan ke jadwal kalender.`);
        }
      };

      const btnSalin = document.createElement("button");
      btnSalin.type = "button";
      btnSalin.className = "btn-mini";
      btnSalin.textContent = "Salin";
      btnSalin.onclick = async () => {
        const fullText = `${item.teks}\n\n${item.hashtags}`;
        try {
          await navigator.clipboard.writeText(fullText);
          showToast(`${item.opsi} berhasil disalin ke clipboard!`);
        } catch (_) {
          // Fallback untuk konteks non-secure / izin clipboard yang ditolak.
          try {
            const ta = document.createElement("textarea");
            ta.value = fullText;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand("copy");
            ta.remove();
            showToast(ok ? `${item.opsi} berhasil disalin ke clipboard!` : "Gagal menyalin — salin teks secara manual.");
          } catch (__) {
            showToast("Gagal menyalin — salin teks secara manual.");
          }
        }
      };

      actions.appendChild(btnPilih);
      actions.appendChild(btnSalin);
      top.appendChild(label);
      top.appendChild(actions);

      const body = document.createElement("div");
      body.className = "caption-text";
      body.textContent = item.teks;

      const tags = document.createElement("div");
      tags.className = "caption-tags";
      tags.textContent = item.hashtags;

      card.appendChild(top);
      card.appendChild(body);
      card.appendChild(tags);
      container.appendChild(card);
    });

    if (pill && currentCaptions[selectedCaptionIndex]) {
      pill.textContent = `${currentCaptions[selectedCaptionIndex].opsi} Terpilih`;
    }
  }

  window.jalankanGenerator = async function (event) {
    if (event) event.preventDefault();
    if (aiBusy) return;

    const btn = document.getElementById("btnGenerate");
    refreshAiSettingsFromForm();
    const formData = bacaInputForm();
    const newId = buatIdBaru();
    formData.id = newId;
    formData.action = "generate";

    // Generate utama selalu mulai dari visual baru; jangan memakai latar AI lama.
    aiBackgroundSource = null;
    aiBrief = null;
    aiPosterMeta = null;
    formData.aiBackgroundSource = null;

    const desc = describeAi();
    const useAiText = aiSourceIsProvider() && aiTextReady();

    if (btn) {
      btn.disabled = true;
      btn.textContent = aiModeIsWebllm()
        ? "WebLLM lokal membuat caption & direktur desain..."
        : useAiText
          ? `Menghubungi AI teks ${desc.providerLabel}...`
          : desc && desc.readyImage
            ? `Membuat visual AI (${desc.imageProviderLabel})...`
            : "Membuat poster lokal, caption & jadwal...";
    }
    aiBusy = true;

    try {
      // Galeri lokal selalu disiapkan lebih dulu sebagai fallback yang aman.
      renderVarianPoster(formData);
      setPosterSourceLabel("Template lokal");

      let captionsResult;
      let brief = null;
      let campaignFailed = false;
      let layoutDirective = null;

      if (aiModeIsWebllm() && window.ContentWebLLM) {
        try {
          const capResult = await window.ContentWebLLM.generateCaptions(formData, webllmModelId(), {});
          captionsResult = capResult.captions;
          aiCaptionMeta = {
            label: `WebLLM • ${capResult.textModel}`,
            providerLabel: "WebLLM",
            textModel: capResult.textModel
          };
          setCaptionSourceLabel(`WebLLM • ${capResult.textModel}`);
          if (btn) btn.textContent = "Direktur desain WebLLM memilih layout...";
          try {
            layoutDirective = await window.ContentWebLLM.generateDesignDirective(formData, webllmModelId(), {});
            if (layoutDirective && (layoutDirective.layoutId || layoutDirective.paletteId)) {
              renderVarianPoster(formData, layoutDirective);
              if (layoutDirective.rationale) {
                setPosterStatus(`Direktur desain WebLLM: ${layoutDirective.rationale}`);
              }
            }
          } catch (_) {
            // Direktur desain gagal bersifat opsional: varian aturan tetap dipakai.
          }
        } catch (err) {
          campaignFailed = true;
          tampilkanErrorAI(err, "webllm", "WebLLM gagal — memakai cadangan lokal.");
          captionsResult = fallbackCaptions(formData);
        }
      } else if (useAiText && window.ContentAIProvider) {
        try {
          const campaign = await window.ContentAIProvider.generateCampaign(formData, aiSettings);
          captionsResult = campaign.captions;
          brief = campaign.brief;
          aiBrief = brief;
          aiCaptionMeta = {
            label: `AI Sistem • ${campaign.providerLabel}`,
            providerLabel: campaign.providerLabel,
            textModel: campaign.textModel
          };
          setCaptionSourceLabel(`AI Sistem • ${campaign.providerLabel} • ${campaign.textModel}`);
          if (btn) btn.textContent = "Menyiapkan visual poster...";
        } catch (err) {
          campaignFailed = true;
          tampilkanErrorAI(err, "teks", "AI gagal — memakai cadangan lokal.");
          captionsResult = fallbackCaptions(formData);
        }
      } else {
        captionsResult = fallbackCaptions(formData);
        if (aiSourceIsProvider() && !aiTextReady()) {
          setPosterStatus("AI sistem belum siap (masuk dan pilih provider di halaman Mode) — memakai DEMO. Jadwal tersimpan di kalender browser.");
        }
      }

      selectedCaptionIndex = 0;
      renderKartuCaption(captionsResult);

      const aiVisual = await generateAiVisual(formData, brief, !campaignFailed);
      let posterSourceLabel = "Template lokal";
      if (formData.templatePoster === "paket-harga" && aiVisual.mode === "visual") {
        // Paket Harga tetap memakai layout paket; latar AI dipasang di
        // belakangnya lalu varian dirender ulang dengan teks yang sama.
        renderVarianPoster(formData);
        const paketVariant = getSelectedVariant();
        if (paketVariant) {
          formData.variantLayout = paketVariant.layoutName;
          formData.variantPalette = paketVariant.paletteName;
        }
        posterSourceLabel = "AI Visual + Teks Paket Akurat";
      } else if (aiVisual.mode === "visual" || aiVisual.mode === "full") {
        const aiVariant = sisipkanVarianAI(formData);
        if (aiVariant) {
          formData.variantLayout = aiVariant.layoutName;
          formData.variantPalette = aiVariant.paletteName;
          posterSourceLabel = aiVisual.mode === "full" ? "AI Penuh (eksperimental)" : "AI Visual + Teks Akurat";
        }
      } else if (aiSourceIsProvider() && aiTextReady()) {
        posterSourceLabel = "Poster lokal (caption AI sistem)";
      } else if (aiModeIsWebllm()) {
        posterSourceLabel = layoutDirective ? "Poster lokal (direktur desain WebLLM)" : "Poster lokal (caption WebLLM)";
      }

      const selectedVariant = getSelectedVariant();
      if (selectedVariant && !(aiVisual.mode === "visual" || aiVisual.mode === "full")) {
        formData.variantLayout = selectedVariant.layoutName;
        formData.variantPalette = selectedVariant.paletteName;
      }

      const chosen = captionsResult[0];
      activeScheduleId = newId;

      // Jadwal trial disimpan lokal hanya bila pengguna memilihnya. Metadata AI
      // yang ikut disimpan hanya label provider/model dan ringkasan brief —
      // tidak pernah API key atau prompt mentah.
      const jadwalkanOtomatis = !(
        document.getElementById("inpJadwalkanOtomatis") &&
        !document.getElementById("inpJadwalkanOtomatis").checked
      );
      if (jadwalkanOtomatis) {
      window.ContentScheduler.addOrUpdateSchedule({
        id: newId,
        tanggal: formData.tanggalTayang,
        platform: formData.platform,
        produk: formData.produk,
        harga: formData.harga,
        brand: formData.brand || "",
        kategori: formData.kategori || "",
        varianLayout: formData.variantLayout || "",
        varianPalet: formData.variantPalette || "",
        pic: formData.pic,
        caption: `${chosen.teks}\n\n${chosen.hashtags}`,
        sumberCaption: aiCaptionMeta.label || "Engine lokal",
        sumberPoster: posterSourceLabel,
        providerAi: aiCaptionMeta.providerLabel || "",
        modelTeks: aiCaptionMeta.textModel || "",
        providerGambar: aiVisual.skippedPaket
          ? ""
          : aiPosterMeta
            ? aiPosterMeta.imageProviderLabel || aiPosterMeta.providerLabel
            : desc && desc.readyImage
              ? desc.imageProviderLabel
              : "",
        modelGambar: aiVisual.skippedPaket ? "" : aiPosterMeta ? aiPosterMeta.imageModel : desc && desc.readyImage ? desc.imageModel : "",
        aiMood: aiBrief ? aiBrief.mood || "" : "",
        aiRationale: aiBrief ? aiBrief.rationale || "" : "",
        status: "scheduled"
      });
      window.ContentScheduler.renderAllScheduler(formData.tanggalTayang);
      } else {
        activeScheduleId = null;
      }
      const infoJadwal = jadwalkanOtomatis
        ? `Jadwal tersimpan untuk ${formData.tanggalTayang}.`
        : "Tidak ditambahkan ke kalender.";

      // Simpan manual: payload disiapkan di sini, tetapi baru ditulis ke akun
      // saat pengguna menekan "Simpan ke Proyek". Ini mencegah baris ganda di
      // riwayat/caption proyek setiap kali generate.
      // Payload dibuat eksplisit dari field aman — tidak pernah berisi
      // kredensial provider atau bahan mentah selain caption/metadata.
      cloudProjectId = null;
      cloudSavePromise = null;
      cloudProjectData = {
        produk: formData.produk,
        harga: formData.harga,
        periode: formData.periode || "",
        audiens: formData.audiens || "",
        brand: formData.brand || "",
        kota: formData.kota || "",
        kategori: formData.kategori || "",
        platform: formData.platform,
        nada: formData.nada || "",
        template: formData.template || "",
        ratio: formData.ratio || "feed",
        cta: formData.cta || "",
        kontak: formData.kontak || "",
        brandKit: formData.brandKit,
        scheduleId: jadwalkanOtomatis ? newId : "",
        thumbnail: buatThumbnailPoster(240),
        tanggalTayang: formData.tanggalTayang,
        pic: formData.pic || "",
        varianLayout: formData.variantLayout || "",
        varianPalet: formData.variantPalette || "",
        caption: `${chosen.teks}\n\n${chosen.hashtags}`,
        sumberCaption: aiCaptionMeta.label || "Engine lokal",
        sumberPoster: posterSourceLabel,
        providerAi: aiCaptionMeta.providerLabel || "",
        modelTeks: aiCaptionMeta.textModel || "",
        providerGambar: aiPosterMeta ? aiPosterMeta.imageProviderLabel || aiPosterMeta.providerLabel : "",
        modelGambar: aiPosterMeta ? aiPosterMeta.imageModel : "",
        aiMood: aiBrief ? aiBrief.mood || "" : "",
        aiRationale: aiBrief ? aiBrief.rationale || "" : ""
      };
      perbaruiTombolSimpanProyek("belum");

      if (aiVisual.mode === "full") {
        setPosterStatus(`AI Penuh selesai — periksa nama, harga, dan CTA pada gambar karena teks dibuat model gambar. ${infoJadwal}`);
        showToast("AI Penuh selesai. Periksa teks pada gambar sebelum dipublikasikan.");
      } else if (aiVisual.mode === "visual") {
        const paketVisual = formData.templatePoster === "paket-harga";
        setPosterStatus(`${paketVisual ? "Latar AI + Teks Paket Akurat" : "AI Visual + Teks Akurat"} siap diunduh • ${infoJadwal}`);
        showToast(
          paketVisual
            ? "Berhasil! Latar AI dibuat dan seluruh teks paket tetap akurat."
            : aiCaptionMeta.providerLabel
              ? "Berhasil! Caption AI, visual AI, teks akurat, dan jadwal lokal telah dibuat."
              : "Berhasil! Visual AI dengan teks akurat dan jadwal lokal telah dibuat."
        );
      } else if (aiVisual.skippedPaket) {
        setPosterStatus(`Template Paket Harga lokal siap diunduh — AI Penuh dilewati agar semua paket akurat • ${infoJadwal}`);
        showToast("Berhasil! Template Paket Harga lokal dan jadwal telah dibuat. Caption tetap mengikuti mode AI yang dipilih.");
      } else if (aiCaptionMeta.providerLabel) {
        const rationaleSuffix =
          typeof layoutDirective !== "undefined" && layoutDirective && layoutDirective.rationale
            ? ` • Direktur desain: ${layoutDirective.rationale}`
            : "";
        setPosterStatus(`Caption ${aiCaptionMeta.providerLabel} + poster lokal siap diunduh${rationaleSuffix} • ${infoJadwal}`);
        showToast(`Berhasil! Caption ${aiCaptionMeta.providerLabel} dan poster lokal telah dibuat.`);
      } else {
        setPosterStatus(`Poster lokal siap diunduh • ${infoJadwal}`);
        showToast("Berhasil! Poster lokal, 3 variasi caption & jadwal kalender browser telah dibuat.");
      }
    } finally {
      aiBusy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Buat Poster & Caption";
      }
    }
  };

  window.buatUlangCaptionAI = async function () {
    if (aiBusy) return;
    const btn = document.getElementById("btnRegenCaption");
    aiBusy = true;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Membuat caption...";
    }
    try {
      const data = bacaInputForm();
      const captions = await generateCaptionsOnly(data);
      selectedCaptionIndex = 0;
      renderKartuCaption(captions);
      if (activeScheduleId && captions[0]) {
        window.ContentScheduler.updateScheduleFields(activeScheduleId, {
          caption: `${captions[0].teks}\n\n${captions[0].hashtags}`,
          sumberCaption: aiCaptionMeta.label || "Engine lokal",
          providerAi: aiCaptionMeta.providerLabel || "",
          modelTeks: aiCaptionMeta.textModel || ""
        });
        syncProyekCloud({
          caption: `${captions[0].teks}\n\n${captions[0].hashtags}`,
          sumberCaption: aiCaptionMeta.label || "Engine lokal",
          providerAi: aiCaptionMeta.providerLabel || "",
          modelTeks: aiCaptionMeta.textModel || ""
        });
      }
      showToast(aiCaptionMeta.providerLabel ? "Caption AI baru dibuat." : "Caption lokal baru dibuat.");
    } finally {
      aiBusy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "↻ Caption Baru";
      }
    }
  };

  window.buatUlangPosterAI = async function () {
    if (aiBusy) return;
    const btn = document.getElementById("btnRegenPoster");
    refreshAiSettingsFromForm();
    aiBusy = true;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Membuat visual...";
    }
    try {
      const data = bacaInputForm();
      const visual = await generateAiVisual(data, null, true);
      if (visual.cancelled) return;
      if (data.templatePoster === "paket-harga" && visual.mode === "visual") {
        renderVarianPoster(data);
        setPosterSourceLabel("AI Visual + Teks Paket Akurat");
        showToast("Latar AI untuk Paket Harga dibuat; semua teks paket tetap akurat.");
      } else if (visual.mode === "visual" || visual.mode === "full") {
        const variant = sisipkanVarianAI(data);
        if (variant && activeScheduleId && window.ContentScheduler.updateScheduleFields) {
          window.ContentScheduler.updateScheduleFields(activeScheduleId, {
            varianLayout: variant.layoutName,
            varianPalet: variant.paletteName,
            sumberPoster: visual.mode === "full" ? "AI Penuh (eksperimental)" : "AI Visual + Teks Akurat",
            providerGambar: aiPosterMeta ? aiPosterMeta.imageProviderLabel || aiPosterMeta.providerLabel : "",
            modelGambar: aiPosterMeta ? aiPosterMeta.imageModel : "",
            aiMood: aiBrief ? aiBrief.mood || "" : "",
            aiRationale: aiBrief ? aiBrief.rationale || "" : ""
          });
          syncProyekCloud({
            varianLayout: variant.layoutName,
            varianPalet: variant.paletteName,
            sumberPoster: visual.mode === "full" ? "AI Penuh (eksperimental)" : "AI Visual + Teks Akurat",
            providerGambar: aiPosterMeta ? aiPosterMeta.imageProviderLabel || aiPosterMeta.providerLabel : "",
            modelGambar: aiPosterMeta ? aiPosterMeta.imageModel : "",
            aiMood: aiBrief ? aiBrief.mood || "" : "",
            aiRationale: aiBrief ? aiBrief.rationale || "" : "",
            thumbnail: buatThumbnailPoster(240)
          });
        }
        showToast(visual.mode === "full" ? "AI Penuh baru dibuat. Periksa teks gambar." : "Visual AI baru dibuat dengan teks akurat.");
      } else {
        aiBackgroundSource = null;
        data.aiBackgroundSource = null;
        renderVarianPoster(data);
        setPosterSourceLabel(aiTextReady() ? "Poster lokal (caption AI sistem)" : "Template lokal");
        showToast(
          visual.skippedPaket
            ? "Mode Paket Harga memakai template lokal agar semua paket akurat — visual AI dilewati."
            : "Visual AI tidak tersedia — varian poster lokal baru dibuat."
        );
      }
    } finally {
      aiBusy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "↻ Visual Baru";
      }
    }
  };

  // Ekspor canvas aman: canvas yang tercemar gambar lintas-origin tanpa CORS
  // membuat toDataURL melempar SecurityError. Beri pesan jujur, jangan crash.
  function canvasPngDataUrl(canvas) {
    try {
      return canvas.toDataURL("image/png");
    } catch (_) {
      showToast("Poster tidak dapat diekspor karena gambar AI berasal dari sumber yang membatasi akses canvas. Pilih varian poster lokal atau coba provider gambar lain.");
      return "";
    }
  }

  // Thumbnail kecil untuk riwayat proyek akun. Bila canvas tercemar gambar AI
  // lintas-origin, kembalikan string kosong — riwayat tetap tampil tanpa gambar.
  function buatThumbnailPoster(maxWidth) {
    const canvas = document.getElementById("posterCanvas");
    if (!canvas) return "";
    try {
      const scale = Math.min(1, (maxWidth || 240) / Math.max(1, canvas.width));
      const cnv = document.createElement("canvas");
      cnv.width = Math.max(1, Math.round(canvas.width * scale));
      cnv.height = Math.max(1, Math.round(canvas.height * scale));
      const ctx = cnv.getContext("2d");
      if (!ctx) return "";
      ctx.drawImage(canvas, 0, 0, cnv.width, cnv.height);
      return cnv.toDataURL("image/jpeg", 0.72);
    } catch (_) {
      return "";
    }
  }

  window.unduhPosterPNG = function () {
    const produkInput = document.getElementById("inpProduk");
    const produk = ((produkInput && produkInput.value) || "poster-promo")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const canvas = document.getElementById("posterCanvas");
    if (!canvas) return;
    const dataUrl = canvasPngDataUrl(canvas);
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.download = `poster-${produk || "poster-promo"}.png`;
    link.href = dataUrl;
    link.click();
    showToast("File poster PNG berhasil diunduh.");
  };

  // --- Ekspor paket: PNG + caption + metadata proyek dalam satu ZIP ---
  const CRC_TABLE = (() => {
    const table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function base64ToBytes(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function zipStore(files) {
    const encoder = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;
    files.forEach((file) => {
      const nameBytes = encoder.encode(file.name);
      const crc = crc32(file.data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(8, 0, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, file.data.length, true);
      local.setUint32(22, file.data.length, true);
      local.setUint16(26, nameBytes.length, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, file.data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(10, 0, true);
      cen.setUint32(16, crc, true);
      cen.setUint16(20, file.data.length, true);
      cen.setUint16(24, file.data.length, true);
      cen.setUint16(28, nameBytes.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), nameBytes);
      offset += 30 + nameBytes.length + file.data.length;
    });
    const centralSize = central.reduce((sum, c) => sum + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
  }

  window.unduhPaketKonten = function () {
    const canvas = document.getElementById("posterCanvas");
    if (!canvas) return;
    const data = bacaInputForm();
    const slug = (data.produk || "poster-promo").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "poster-promo";
    const caption = currentCaptions[selectedCaptionIndex] || currentCaptions[0] || null;
    const selected = getSelectedVariant();
    const meta = {
      produk: data.produk,
      harga: data.harga,
      platform: data.platform,
      tanggalTayang: data.tanggalTayang,
      rasio: data.ratio || "feed",
      mode: (aiSettings && aiSettings.mode) || "demo",
      sumberCaption: aiCaptionMeta.label || "Engine lokal",
      modelTeks: aiCaptionMeta.textModel || "",
      varian: selected ? { layout: selected.layoutName, palet: selected.paletteName } : null,
      alasanDesain: aiBrief ? aiBrief.rationale || "" : "",
      dieksporPada: new Date().toISOString(),
      catatan: "Metadata ini tidak memuat API key, prompt mentah, atau data akun."
    };
    const encoder = new TextEncoder();
    const pngDataUrl = canvasPngDataUrl(canvas);
    if (!pngDataUrl) return;
    const files = [
      { name: `poster-${slug}.png`, data: base64ToBytes(pngDataUrl.split(",")[1] || "") },
      {
        name: `caption-${slug}.txt`,
        data: encoder.encode(caption ? `${caption.teks}\n\n${caption.hashtags}` : "(caption belum dibuat)")
      },
      { name: `metadata-${slug}.json`, data: encoder.encode(JSON.stringify(meta, null, 2)) }
    ];
    const blob = zipStore(files);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `paket-${slug}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast("Paket konten (PNG + caption + metadata) berhasil diunduh.");
  };

  // --- Ekstraksi warna dari logo/foto untuk Brand Kit ---
  window.ambilWarnaDariGambar = async function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    if (!/^image\//.test(file.type || "")) {
      showToast("File yang dipilih bukan gambar.");
      inputEl.value = "";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast("Ukuran gambar melebihi 8 MB. Pilih gambar yang lebih kecil.");
      inputEl.value = "";
      return;
    }
    const status = document.getElementById("extractColorStatus");
    const wrap = document.getElementById("extractedColors");
    if (status) status.textContent = "Menganalisis warna dominan…";
    const colors =
      window.ContentColorUtils && window.ContentColorUtils.extractColorsFromFile
        ? await window.ContentColorUtils.extractColorsFromFile(file, 5)
        : [];
    inputEl.value = "";
    if (!wrap) return;
    wrap.innerHTML = "";
    if (!colors.length) {
      if (status) status.textContent = "Warna tidak dapat dibaca dari gambar ini. Coba gambar lain.";
      return;
    }
    colors.forEach((hex) => {
      const chip = document.createElement("span");
      chip.className = "extracted-swatch";
      const dot = document.createElement("span");
      dot.className = "sw-chip";
      dot.style.background = hex;
      const label = document.createElement("span");
      label.textContent = hex;
      const btnUtama = document.createElement("button");
      btnUtama.type = "button";
      btnUtama.textContent = "→ Utama";
      btnUtama.title = `Jadikan ${hex} sebagai warna utama`;
      btnUtama.onclick = () => {
        const input = document.getElementById("inpWarnaUtama");
        if (input) input.value = hex;
        if (typeof perbaruiPratinjauBrand === "function") perbaruiPratinjauBrand();
        window.renderVarianDariForm();
        showToast(`Warna utama diatur ke ${hex}.`);
      };
      const btnAksen = document.createElement("button");
      btnAksen.type = "button";
      btnAksen.textContent = "Aksen";
      btnAksen.title = `Jadikan ${hex} sebagai warna aksen`;
      btnAksen.onclick = () => {
        const input = document.getElementById("inpWarnaAksen");
        if (input) input.value = hex;
        if (typeof perbaruiPratinjauBrand === "function") perbaruiPratinjauBrand();
        window.renderVarianDariForm();
        showToast(`Warna aksen diatur ke ${hex}.`);
      };
      chip.appendChild(dot);
      chip.appendChild(label);
      chip.appendChild(btnUtama);
      chip.appendChild(btnAksen);
      wrap.appendChild(chip);
    });
    if (status) status.textContent = "Pilih warna untuk dijadikan utama atau aksen.";
  };

  // Nama lama dipertahankan (tombol lama mungkin masih memanggilnya),
  // tetapi isinya kini memeriksa jadwal HARI INI dengan benar.
  window.simulasiCekPengingatPagi = function () {
    const hariIni = todayStr();
    const list = window.ContentScheduler.getSchedules().filter((s) => s.status === "scheduled");
    const untukHariIni = list.filter((s) => s.tanggal === hariIni);

    if (untukHariIni.length > 0) {
      const pertama = untukHariIni[0];
      showToast(
        `Hari ini ada ${untukHariIni.length} konten yang harus tayang. Pertama: [${pertama.platform}] "${pertama.produk}" (PIC: ${pertama.pic}).`
      );
      return;
    }

    const mendatang = list.filter((s) => s.tanggal > hariIni);
    if (mendatang.length > 0) {
      const terdekat = mendatang[0];
      showToast(
        `Tidak ada tayang hari ini (${hariIni}). Terdekat: [${terdekat.platform}] "${terdekat.produk}" pada ${terdekat.tanggal} (PIC: ${terdekat.pic}).`
      );
      return;
    }

    showToast("Tidak ada antrean konten terjadwal.");
  };
  window.cekJadwalHariIni = window.simulasiCekPengingatPagi;

  // Palet cepat kini tinggal di Identitas Usaha; Studio tidak punya kontrol
  // warna terpisah lagi.
  window.pakaiPaletCepat = function (btn) {
    if (!btn) return;
    const utama = document.getElementById("inpWarnaUtama");
    const aksen = document.getElementById("inpWarnaAksen");
    const brand = document.getElementById("inpPakaiWarnaBrand");
    if (utama) {
      utama.value = btn.getAttribute("data-palet-utama") || utama.value;
      utama.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (aksen) {
      aksen.value = btn.getAttribute("data-palet-aksen") || aksen.value;
      aksen.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (brand && !brand.checked) {
      brand.checked = true;
      brand.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (window.renderVarianDariForm) {
      window.renderVarianDariForm();
    }
    if (window.perbaruiPratinjauBrand) window.perbaruiPratinjauBrand();
    showToast("Palet diterapkan. Warna brand kini dipakai di poster.");
  };

  window.tutupOnboarding = function () {
    const bar = document.getElementById("onboardingBar");
    if (bar) bar.style.display = "none";
    try {
      localStorage.setItem(cfg.STORAGE_ONBOARDING_KEY, "1");
    } catch (_) {}
  };

  // Contoh netral untuk usaha kecil (bukan Telkom) agar pengguna awam bisa
  // langsung melihat hasil tanpa mengisi semua field dari nol.
  window.isiContohUmkm = function () {
    const set = (id, v) => {
      const node = document.getElementById(id);
      if (node) node.value = v;
    };
    set("inpProduk", "Kopi Susu Gula Aren");
    set("inpHarga", "Rp18.000");
    set("inpPeriode", "");
    set("inpAudiens", "Mahasiswa & pekerja kantor");
    set("inpBrand", "Kopi Senja");
    set("inpKota", "Pekanbaru");
    set("inpKategori", "Kedai kopi");
    set("inpCta", "Pesan sekarang →");
    set("inpKontak", "@kopisenja / 0812-3456-7890");
    set("inpPaketTema", "");
    renderBarisPaket(
      [
        { label: "Kopi Susu", nilai: "1", satuan: "cup", harga: "18.000", mataUang: "Rp", periode: "/cup", catatan: "" },
        { label: "Americano", nilai: "1", satuan: "cup", harga: "15.000", mataUang: "Rp", periode: "/cup", catatan: "" },
        { label: "Bundle 2 Cup", nilai: "2", satuan: "cup", harga: "30.000", mataUang: "Rp", periode: "", catatan: "Hemat Rp3.000" }
      ],
      ["Harga belum termasuk pajak", "Buka 08.00–22.00"]
    );
    window.sinkronBarisKeTeks();
    window.pilihModeTemplate("paket-harga");
    perbaruiPratinjauBrand();
    showToast("Contoh usaha dimuat. Ubah nama, harga, dan kontak sesuai usaha Anda.");
  };

  // --- Tema gelap/terang ---------------------------------------------------
  function temaAktif() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function preferensiTema() {
    try {
      const t = localStorage.getItem(cfg.STORAGE_THEME_KEY || "ca_theme_v1");
      if (t === "dark" || t === "light") return t;
    } catch (_) {}
    return "system";
  }

  function terapkanTema(pilihan, diam) {
    let berikut;
    if (pilihan === "system") {
      try {
        localStorage.removeItem(cfg.STORAGE_THEME_KEY || "ca_theme_v1");
      } catch (_) {}
      berikut =
        window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark";
    } else {
      berikut = pilihan === "light" ? "light" : "dark";
      try {
        localStorage.setItem(cfg.STORAGE_THEME_KEY || "ca_theme_v1", berikut);
      } catch (_) {}
    }
    document.documentElement.setAttribute("data-theme", berikut);
    document.documentElement.style.colorScheme = berikut;
    perbaruiTombolTema();
    if (!diam) {
      showToast(
        pilihan === "system"
          ? "Tema mengikuti pengaturan HP."
          : berikut === "light"
            ? "Tema terang aktif."
            : "Tema gelap aktif."
      );
    }
  }
  window.setTema = function (pilihan) {
    terapkanTema(pilihan, false);
  };

  function perbaruiTombolTema() {
    const btn = document.getElementById("themeToggle");
    const meta = document.getElementById("metaThemeColor");
    const aktif = temaAktif();
    if (btn) {
      btn.textContent = aktif === "dark" ? "☀" : "☾";
      btn.title = aktif === "dark" ? "Ganti ke tema terang" : "Ganti ke tema gelap";
    }
    const pref = preferensiTema();
    document.querySelectorAll("[data-tema]").forEach((b) => {
      const dipilih = b.getAttribute("data-tema") === pref;
      b.classList.toggle("is-selected", dipilih);
      b.setAttribute("aria-checked", dipilih ? "true" : "false");
    });
    if (meta) meta.setAttribute("content", aktif === "light" ? "#f7f7f8" : "#050505");
  }

  window.gantiTema = function () {
    terapkanTema(temaAktif() === "dark" ? "light" : "dark", false);
  };

  // "Ikuti HP": ikut berubah bila pengaturan tema perangkat berubah.
  if (window.matchMedia) {
    const mqTema = window.matchMedia("(prefers-color-scheme: light)");
    if (mqTema.addEventListener) {
      mqTema.addEventListener("change", () => {
        if (preferensiTema() === "system") terapkanTema("system", true);
      });
    }
  }

  // --- Foto produk (lokal, tidak pernah diunggah) --------------------------
  window.tanganiFotoProduk = function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      showToast("File yang dipilih bukan gambar.");
      inputEl.value = "";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast("Ukuran foto melebihi 8 MB. Pilih foto yang lebih kecil.");
      inputEl.value = "";
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      let source = img;
      if (Math.max(w, h) > maxDim) {
        const scale = maxDim / Math.max(w, h);
        const cnv = document.createElement("canvas");
        cnv.width = Math.round(w * scale);
        cnv.height = Math.round(h * scale);
        cnv.getContext("2d").drawImage(img, 0, 0, cnv.width, cnv.height);
        source = cnv;
      }
      if (posterPhotoObjectUrl) URL.revokeObjectURL(posterPhotoObjectUrl);
      posterPhotoSource = source;
      posterPhotoObjectUrl = url;
      aiBackgroundSource = null;
      aiBrief = null;
      aiPosterMeta = null;
      setPosterSourceLabel(aiSourceIsProvider() && aiTextReady() ? "Poster lokal (menunggu visual AI)" : "Template lokal");

      const status = document.getElementById("fotoStatus");
      if (status) status.textContent = `Foto dipilih: ${file.name} (diproses di perangkat ini; hanya dikirim ke provider bila Anda menjalankan generate gambar AI)`;
      const btnHapus = document.getElementById("btnHapusFoto");
      if (btnHapus) btnHapus.style.display = "";
      showToast("Foto produk ditambahkan ke poster.");
      renderVarianPoster(bacaInputForm());
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast("Foto tidak dapat dibaca. Coba gambar lain.");
    };
    img.src = url;
  };

  window.hapusFotoProduk = function () {
    posterPhotoSource = null;
    aiBackgroundSource = null;
    aiBrief = null;
    aiPosterMeta = null;
    setPosterSourceLabel(aiSourceIsProvider() && aiTextReady() ? "Poster lokal (caption AI sistem)" : "Template lokal");
    if (posterPhotoObjectUrl) {
      URL.revokeObjectURL(posterPhotoObjectUrl);
      posterPhotoObjectUrl = "";
    }
    const inputEl = document.getElementById("inpFoto");
    if (inputEl) inputEl.value = "";
    const status = document.getElementById("fotoStatus");
    if (status) status.textContent = "Tanpa foto, poster memakai tipografi dan gradasi.";
    const btnHapus = document.getElementById("btnHapusFoto");
    if (btnHapus) btnHapus.style.display = "none";
    renderVarianPoster(bacaInputForm());
    showToast("Foto produk dihapus dari poster.");
  };

  // --- Ekspor jadwal (JSON) -------------------------------------------------
  window.eksporJadwalJSON = function () {
    const data = {
      aplikasi: "Content Automator",
      versi: cfg.APP_VERSION || "",
      dieksporPada: new Date().toISOString(),
      jadwal: window.ContentScheduler.getSchedules()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `jadwal-content-automator-${todayStr()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Jadwal berhasil diekspor sebagai JSON.");
  };

  // --- Navigasi halaman aplikasi (sidebar + hash routing) -----------------
  const HALAMAN_APLIKASI = ["studio", "proyek", "jadwal", "brand", "ai", "akun", "sinkron", "lainnya", "tentang"];
  const JUDUL_HALAMAN = {
    studio: "Buat Konten",
    proyek: "Proyek",
    jadwal: "Jadwal",
    brand: "Identitas Usaha",
    ai: "Tenaga AI",
    akun: "Akun",
    sinkron: "Sinkronisasi",
    lainnya: "Lainnya",
    tentang: "Tentang & Privasi"
  };
  const SUBJUDUL_HALAMAN = {
    studio: "Isi singkat, pilih gaya, unduh hasilnya",
    proyek: "Poster & caption yang tersimpan",
    jadwal: "Kalender dan antrean konten",
    brand: "Nama, kontak, warna, dan gaya bahasa",
    ai: "Lokal, AI di perangkat, atau AI sistem",
    akun: "Masuk, keluar, dan kelola akun",
    sinkron: "Data akun & perangkat",
    lainnya: "Pengaturan & bantuan",
    tentang: "Kejujuran trial, privasi, dan roadmap"
  };
  const ALIAS_HALAMAN = {
    "brand-kit": "brand",
    brandkit: "brand",
    "ai-provider": "ai",
    aiprovider: "ai",
    schedule: "jadwal",
    account: "akun",
    login: "akun",
    masuk: "akun",
    project: "proyek",
    projects: "proyek",
    more: "lainnya",
    menu: "lainnya",
    settings: "lainnya",
    sync: "sinkron",
    sinkronisasi: "sinkron",
    about: "tentang",
    tentangtrial: "tentang"
  };

  function normalisasiHalamanAplikasi(nama) {
    const bersih = String(nama || "").replace(/^#/, "").toLowerCase().trim();
    if (ALIAS_HALAMAN[bersih]) return ALIAS_HALAMAN[bersih];
    return HALAMAN_APLIKASI.includes(bersih) ? bersih : "studio";
  }

  function halamanDariHashAplikasi() {
    return normalisasiHalamanAplikasi(window.location ? window.location.hash : "");
  }

  let halamanAktif = "studio";

  function tampilkanHalamanAplikasi(nama, pushHash, fokus) {
    const aktif = normalisasiHalamanAplikasi(nama);
    document.querySelectorAll("[data-page-section]").forEach((section) => {
      const cocok = section.getAttribute("data-page-section") === aktif;
      section.hidden = !cocok;
      section.classList.toggle("is-active", cocok);
    });
    document.querySelectorAll("[data-nav]").forEach((link) => {
      const cocok = link.getAttribute("data-nav") === aktif;
      link.classList.toggle("is-active", cocok);
      if (cocok) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
    const judulTop = document.getElementById("pageTitle");
    if (judulTop) judulTop.textContent = JUDUL_HALAMAN[aktif];
    const subTop = document.getElementById("pageSubtitle");
    if (subTop) subTop.textContent = SUBJUDUL_HALAMAN[aktif];
    if (pushHash !== false && window.history && window.history.pushState) {
      const target = "#" + aktif;
      if (!window.location || window.location.hash !== target) {
        try {
          window.history.pushState({ halaman: aktif }, "", target);
        } catch (_) {}
      }
    }
    window.tutupSidebarMobile();
    halamanAktif = aktif;
    perbaruiAksiHalaman(aktif);
    perbaruiTombolKembali(aktif);
    if (aktif === "proyek" && window.ContentAccount && window.ContentAccount.isSignedIn() && window.muatRiwayatProyekCloud) {
      window.muatRiwayatProyekCloud({ silent: true });
    }
    if (aktif === "brand" && window.ContentAccount && window.ContentAccount.isSignedIn() && window.muatDaftarBrandKit) {
      window.muatDaftarBrandKit({ silent: true });
    }
    if (fokus) {
      const sectionAktif = document.querySelector('[data-page-section="' + aktif + '"]');
      const fokusEl = (sectionAktif && sectionAktif.querySelector(".page-title")) || judulTop;
      if (fokusEl) {
        fokusEl.setAttribute("tabindex", "-1");
        try {
          fokusEl.focus({ preventScroll: true });
        } catch (_) {
          fokusEl.focus();
        }
      }
    }
    return aktif;
  }
  window.tampilkanHalamanAplikasi = tampilkanHalamanAplikasi;
  window.pindahHalaman = tampilkanHalamanAplikasi;
  window.halamanDariHashAplikasi = halamanDariHashAplikasi;

  // --- Aksi per halaman, tombol kembali, bantuan, dan command palette ------
  const INDUK_HALAMAN = {
    proyek: "studio",
    jadwal: "studio",
    brand: "lainnya",
    ai: "lainnya",
    akun: "lainnya",
    sinkron: "lainnya",
    tentang: "lainnya"
  };

  function perbaruiTombolKembali(aktif) {
    const btn = document.getElementById("btnKembaliHalaman");
    if (!btn) return;
    // Halaman yang sudah punya tab utama atau aksi "+ Buat" tidak perlu
    // tombol Kembali: keduanya hanya menambah kebingungan.
    const tabUtama = aktif === "proyek" || aktif === "jadwal" || aktif === "brand";
    btn.hidden = tabUtama || !INDUK_HALAMAN[aktif];
  }

  window.kembaliHalaman = function () {
    window.pindahHalaman(INDUK_HALAMAN[halamanAktif] || "studio");
  };

  function perbaruiAksiHalaman(aktif) {
    const wrap = document.getElementById("topbarPageActions");
    if (!wrap) return;
    wrap.innerHTML = "";
    const tambah = (label, aksi, kelas) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-mini" + (kelas ? " " + kelas : "");
      btn.textContent = label;
      btn.onclick = aksi;
      wrap.appendChild(btn);
    };
    if (aktif === "proyek" || aktif === "jadwal") {
      tambah("+ Buat", () => window.pindahHalaman("studio"), "btn-accent");
    } else if (aktif === "brand") {
      tambah("Simpan", () => window.simpanBrandKitCloud && window.simpanBrandKitCloud());
    } else if (aktif === "akun" && window.ContentAccount && window.ContentAccount.isSignedIn()) {
      tambah("Keluar", () => window.keluarAkun && window.keluarAkun());
    }
  }

  window.bukaBantuan = function () {
    const d = document.getElementById("dialogBantuan");
    if (d && d.showModal) d.showModal();
  };
  window.tutupBantuan = function () {
    const d = document.getElementById("dialogBantuan");
    if (d && d.open) d.close();
  };
  window.mulaiTurSingkat = function () {
    window.tutupBantuan();
    window.pindahHalaman("studio");
    const bar = document.getElementById("onboardingBar");
    if (bar) {
      bar.style.display = "";
      try { bar.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (_) { bar.scrollIntoView(); }
    }
    try { localStorage.removeItem(cfg.STORAGE_ONBOARDING_KEY); } catch (_) {}
  };

  window.bukaSheetAi = function () {
    const d = document.getElementById("sheetTenagaAi");
    if (d && d.showModal) d.showModal();
  };
  window.tutupSheetAi = function () {
    const d = document.getElementById("sheetTenagaAi");
    if (d && d.open) d.close();
  };
  window.pilihTenagaAiCepat = function (mode) {
    const sel = document.getElementById("aiModeSelect");
    if (sel) sel.value = mode;
    if (window.ubahModePenggunaan) window.ubahModePenggunaan(mode);
    window.tutupSheetAi();
    showToast("Tenaga AI diganti. Detailnya ada di halaman Tenaga AI.");
  };

  // Command palette (Ctrl/Cmd+K) mengikuti pola Figma/Linear/Supabase.
  function daftarAksiPerintah() {
    const daftar = [
      { label: "Buat Konten", hint: "Studio", jalankan: () => window.pindahHalaman("studio") },
      { label: "Proyek", hint: "Riwayat tersimpan", jalankan: () => window.pindahHalaman("proyek") },
      { label: "Jadwal", hint: "Kalender konten", jalankan: () => window.pindahHalaman("jadwal") },
      { label: "Identitas Usaha", hint: "Pengaturan", jalankan: () => window.pindahHalaman("brand") },
      { label: "Tenaga AI", hint: "Pengaturan", jalankan: () => window.pindahHalaman("ai") },
      { label: "Akun & Sinkronisasi", hint: "Pengaturan", jalankan: () => window.pindahHalaman("akun") },
      { label: "Lainnya", hint: "Semua menu", jalankan: () => window.pindahHalaman("lainnya") },
      { label: "Tentang & Privasi", hint: "Bantuan", jalankan: () => window.pindahHalaman("tentang") },
      { label: "Ganti Tema", hint: "Tampilan", jalankan: () => window.gantiTema() },
      { label: "Coba Contoh Usaha", hint: "Isi cepat", jalankan: () => { window.pindahHalaman("studio"); setTimeout(() => window.isiContohUmkm(), 80); } }
    ];
    if (window.ContentAccount && window.ContentAccount.isSignedIn()) {
      daftar.push({ label: "Sinkronkan Sekarang", hint: "Akun", jalankan: () => window.sinkronkanJadwalSekarang() });
      daftar.push({ label: "Unduh Data Akun", hint: "Ekspor JSON", jalankan: () => window.eksporDataAkunCloud() });
    }
    return daftar;
  }
  let hasilPerintah = [];
  let indeksPerintah = 0;

  window.bukaPerintah = function () {
    const d = document.getElementById("dialogPerintah");
    if (!d || !d.showModal) return;
    const inp = document.getElementById("inpPerintah");
    if (inp) inp.value = "";
    indeksPerintah = 0;
    window.renderPerintah();
    d.showModal();
    if (inp) setTimeout(() => inp.focus(), 30);
  };
  window.tutupPerintah = function () {
    const d = document.getElementById("dialogPerintah");
    if (d && d.open) d.close();
  };
  window.renderPerintah = function () {
    const inp = document.getElementById("inpPerintah");
    const q = String(inp ? inp.value : "").toLowerCase().trim();
    hasilPerintah = daftarAksiPerintah().filter((a) => !q || (a.label + " " + a.hint).toLowerCase().indexOf(q) >= 0);
    if (indeksPerintah >= hasilPerintah.length) indeksPerintah = 0;
    const wrap = document.getElementById("daftarPerintah");
    if (!wrap) return;
    wrap.innerHTML = "";
    if (!hasilPerintah.length) {
      const kosong = document.createElement("p");
      kosong.className = "ai-note";
      kosong.textContent = "Tidak ada aksi yang cocok.";
      wrap.appendChild(kosong);
      return;
    }
    hasilPerintah.forEach((aksi, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "command-item" + (i === indeksPerintah ? " is-active" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", i === indeksPerintah ? "true" : "false");
      const strong = document.createElement("strong");
      strong.textContent = aksi.label;
      const span = document.createElement("span");
      span.textContent = aksi.hint;
      btn.appendChild(strong);
      btn.appendChild(span);
      btn.onclick = () => jalankanPerintah(i);
      wrap.appendChild(btn);
    });
  };
  function jalankanPerintah(i) {
    const aksi = hasilPerintah[i];
    if (!aksi) return;
    window.tutupPerintah();
    aksi.jalankan();
  }
  window.tanganiKeyboardPerintah = function (event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      indeksPerintah = Math.min(indeksPerintah + 1, hasilPerintah.length - 1);
      window.renderPerintah();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      indeksPerintah = Math.max(indeksPerintah - 1, 0);
      window.renderPerintah();
    } else if (event.key === "Enter") {
      event.preventDefault();
      jalankanPerintah(indeksPerintah);
    } else if (event.key === "Escape") {
      window.tutupPerintah();
    }
  };

  window.tandaiBrandDirty = function (dirty) {
    document.querySelectorAll('[data-nav="brand"]').forEach((node) => {
      node.classList.toggle("has-dot", !!dirty);
    });
  };

  function perbaruiTombolSidebar() {
    const ciut = document.documentElement.getAttribute("data-sidebar") === "collapsed";
    const btn = document.getElementById("btnSidebarToggle");
    const icon = document.getElementById("sidebarToggleIcon");
    if (icon) icon.textContent = ciut ? "›" : "‹";
    const lblToggle = document.querySelector(".sidebar-toggle-label");
    if (lblToggle) lblToggle.textContent = ciut ? "Tampilkan detail" : "Sembunyikan detail";
    if (btn) {
      btn.setAttribute("aria-expanded", String(!ciut));
      btn.title = ciut ? "Tampilkan detail navigasi" : "Sembunyikan detail navigasi";
      btn.setAttribute("aria-label", ciut ? "Tampilkan detail navigasi" : "Sembunyikan detail navigasi");
    }
    document.querySelectorAll("[data-nav]").forEach((link) => {
      const label = JUDUL_HALAMAN[link.getAttribute("data-nav")];
      if (label) {
        link.title = label;
        link.setAttribute("aria-label", label);
      }
    });
  }

  window.gantiSidebarCiut = function () {
    const berikut = document.documentElement.getAttribute("data-sidebar") === "collapsed" ? "expanded" : "collapsed";
    document.documentElement.setAttribute("data-sidebar", berikut);
    try {
      localStorage.setItem(cfg.STORAGE_SIDEBAR_KEY || "ca_sidebar_collapsed_v1", berikut === "collapsed" ? "1" : "0");
    } catch (_) {}
    perbaruiTombolSidebar();
    showToast(berikut === "collapsed" ? "Detail navigasi disembunyikan." : "Detail navigasi ditampilkan lagi.");
  };

  window.bukaSidebarMobile = function () {
    const shell = document.querySelector(".app-shell");
    if (shell) shell.classList.add("sidebar-open");
    const scrim = document.getElementById("sidebarScrim");
    if (scrim) scrim.hidden = false;
    const btn = document.getElementById("btnMenuMobile");
    if (btn) btn.setAttribute("aria-expanded", "true");
  };

  window.tutupSidebarMobile = function () {
    const shell = document.querySelector(".app-shell");
    if (shell) shell.classList.remove("sidebar-open");
    const scrim = document.getElementById("sidebarScrim");
    if (scrim) scrim.hidden = true;
    const btn = document.getElementById("btnMenuMobile");
    if (btn) btn.setAttribute("aria-expanded", "false");
  };

  if (window.addEventListener) {
    window.addEventListener("hashchange", () => {
      tampilkanHalamanAplikasi(halamanDariHashAplikasi(), false, true);
    });
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") window.tutupSidebarMobile();
      if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === "k") {
        event.preventDefault();
        window.bukaPerintah();
      }
    });
  }

  function perbaruiPratinjauBrand() {
    const namaEl = document.getElementById("brandPreviewNama");
    const kategoriEl = document.getElementById("brandPreviewKategori");
    const ctaEl = document.getElementById("brandPreviewCta");
    const utamaEl = document.getElementById("brandPreviewWarnaUtama");
    const aksenEl = document.getElementById("brandPreviewWarnaAksen");
    if (!namaEl && !kategoriEl && !ctaEl) return;
    if (namaEl) namaEl.textContent = nilaiInput("inpBrand") || "Nama bisnis Anda";
    if (kategoriEl) kategoriEl.textContent = nilaiInput("inpKategori") || "Kategori belum diisi";
    if (ctaEl) ctaEl.textContent = nilaiInput("inpCta") || "CTA default belum diisi";
    if (utamaEl) utamaEl.style.background = nilaiInput("inpWarnaUtama") || "#7f1d1d";
    if (aksenEl) aksenEl.style.background = nilaiInput("inpWarnaAksen") || "#f87171";
    const ringkasBrand = document.getElementById("ringkasanBrand");
    const ringkasKota = document.getElementById("ringkasanKota");
    if (ringkasBrand) ringkasBrand.textContent = nilaiInput("inpBrand") || "Belum diisi";
    if (ringkasKota) ringkasKota.textContent = nilaiInput("inpKota") || "Belum diisi";
  }
  window.perbaruiPratinjauBrand = perbaruiPratinjauBrand;

  // --- Langkah Studio di HP -------------------------------------------------
  // Di desktop semua langkah tampil sekaligus; kelas ini hanya berpengaruh di
  // layar <860px lewat CSS.
  function gantiLangkahStudio(step) {
    const n = Math.min(3, Math.max(1, Number(step) || 1));
    const halamanStudio = document.getElementById("page-studio");
    if (halamanStudio) halamanStudio.setAttribute("data-langkah", String(n));
    document.querySelectorAll(".studio-step").forEach((node) => {
      node.classList.toggle("is-step-active", Number(node.getAttribute("data-step")) === n);
    });
    document.querySelectorAll("[data-step-btn]").forEach((btn) => {
      const aktif = Number(btn.getAttribute("data-step-btn")) === n;
      btn.classList.toggle("is-active", aktif);
      if (aktif) btn.setAttribute("aria-current", "step");
      else btn.removeAttribute("aria-current");
    });
    const panel = document.querySelector(".page-studio .input-panel");
    if (panel && window.matchMedia && window.matchMedia("(max-width: 860px)").matches) {
      try {
        panel.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (_) {
        panel.scrollIntoView();
      }
    }
  }
  window.gantiLangkahStudio = gantiLangkahStudio;

  window.lihatHasilStudio = function () {
    const target = document.querySelector(".page-studio .output-panel");
    if (!target) return;
    try {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (_) {
      target.scrollIntoView();
    }
  };

  // --- Inisialisasi -------------------------------------------------------

  const hariIni = todayStr();
  const dateInp = document.getElementById("inpTanggalTayang");
  if (dateInp && !dateInp.value) dateInp.value = hariIni;

  // Banner onboarding hanya muncul sekali per browser (sampai di-reset manual).
  try {
    if (localStorage.getItem(cfg.STORAGE_ONBOARDING_KEY) === "1") {
      const bar = document.getElementById("onboardingBar");
      if (bar) bar.style.display = "none";
    }
  } catch (_) {}

  if (cfg.APP_VERSION) {
    const pill = document.getElementById("versionPill");
    if (pill) pill.textContent = cfg.APP_VERSION;
  }
  if (cfg.FEEDBACK_URL) {
    const fb = document.getElementById("feedbackBtn");
    if (fb) fb.href = cfg.FEEDBACK_URL;
  }
  perbaruiTombolTema();
  applyAiSettingsToForm();
  tampilkanHalamanAplikasi(halamanDariHashAplikasi(), false);
  perbaruiTombolSidebar();
  perbaruiPratinjauBrand();

  window.ContentScheduler.loadSchedules();
  window.ContentScheduler.renderAllScheduler(hariIni);

  // Sesi akun yang masih tersimpan: sinkronkan diam-diam setelah jadwal lokal
  // siap, agar login tidak perlu menyinkronkan semuanya secara manual.
  if (window.sinkronisasiAkunAwal) {
    window.sinkronisasiAkunAwal({ diam: true }).catch(() => {});
  }

  // Baris panel dibangun dari isi awal textarea preset sebelum render pertama,
  // agar bacaInputForm membaca struktur baris sebagai sumber utama.
  renderBarisPaket(
    parsePaketDariTeks(nilaiInput("inpPaketHarga")),
    parseKetentuanDariTeks(nilaiInput("inpKetentuan"))
  );
  if (window.perbaruiValidasiTemplatePaket) window.perbaruiValidasiTemplatePaket();
  muatDrafPaket();

  // Autosave seluruh isian Studio & Identitas Usaha (debounce ada di simpanDrafPaket).
  ["campaignForm", "brandKitPanel"].forEach((id) => {
    const node = document.getElementById(id);
    if (!node) return;
    node.addEventListener("input", simpanDrafPaket);
    node.addEventListener("change", simpanDrafPaket);
  });
  // Titik kecil di menu Identitas Usaha saat ada perubahan brand yang belum
  // disimpan ke akun (draf lokal tetap tersimpan otomatis).
  const ID_BRAND_DIRTY = [
    "inpBrand", "inpKota", "inpKategori", "inpCta", "inpKontak",
    "inpWarnaUtama", "inpWarnaAksen", "inpPakaiWarnaBrand",
    "inpContohGaya", "inpLarangan"
  ];
  ["input", "change"].forEach((jenis) => {
    document.addEventListener(jenis, (e) => {
      const id = e.target && e.target.id;
      if (id && ID_BRAND_DIRTY.indexOf(id) >= 0) window.tandaiBrandDirty(true);
    });
  });

  const inpPlatformLive = document.getElementById("inpPlatform");
  if (inpPlatformLive) {
    inpPlatformLive.addEventListener("change", () => {
      window.renderPosterDariForm();
      jadwalkanCaptionLangsung();
    });
  }
  const inpNadaLive = document.getElementById("inpNada");
  if (inpNadaLive) inpNadaLive.addEventListener("change", jadwalkanCaptionLangsung);
  const inpWarnaBrandLive = document.getElementById("inpPakaiWarnaBrand");
  if (inpWarnaBrandLive) {
    inpWarnaBrandLive.addEventListener("change", () => {
      perbaruiCatatanPalet();
      window.renderVarianDariForm();
    });
  }
  perbaruiCatatanPalet();
  // Jika field wajib yang tersembunyi di langkah lain tidak valid, pindahkan
  // pengguna ke langkah tersebut agar pesan validasi browser terlihat.
  const formKampanye = document.getElementById("campaignForm");
  if (formKampanye) {
    formKampanye.addEventListener("invalid", (e) => {
      const step = e.target.closest && e.target.closest(".studio-step");
      if (step) gantiLangkahStudio(step.getAttribute("data-step"));
    }, true);
  }

  // PWA: bisa dipasang di layar utama Android dan tetap terbuka saat offline.
  if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  // Tombol "Pasang aplikasi" hanya muncul bila browser menawarkan pemasangan.
  let deferredInstallPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    const btn = document.getElementById("btnPasangPwa");
    const berdiri = window.matchMedia && window.matchMedia("(display-mode: standalone)").matches;
    if (btn && !berdiri) btn.hidden = false;
  });
  window.pasangPwa = async function () {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch (_) {}
    deferredInstallPrompt = null;
    const btn = document.getElementById("btnPasangPwa");
    if (btn) btn.hidden = true;
  };
  const versiLainnya = document.getElementById("versiLainnya");
  if (versiLainnya && cfg.APP_VERSION) versiLainnya.textContent = "Content Automator · " + cfg.APP_VERSION;

  const initialData = bacaInputForm();
  renderVarianPoster(initialData);
  const initialCaptions = window.CaptionEngine.generateLocalCaptions(initialData);
  renderKartuCaption(initialCaptions);

  // Poster pertama bisa tergambar sebelum font web selesai dimuat; saat font
  // siap, gambar ulang varian yang sama (layout tidak dirotasi ulang).
  if (document.fonts && typeof document.fonts.ready.then === "function") {
    document.fonts.ready.then(() => {
      if (!currentVariants.length) return;
      const data = bacaInputForm();
      currentVariants = currentVariants.map((v) => {
        const cnv = document.createElement("canvas");
        const url = window.PosterEngine.renderVariant(data, v.spec, cnv);
        return Object.assign({}, v, { dataUrl: url });
      });
      renderGallery(currentVariants);
      renderMainPoster(data, getSelectedVariant() ? getSelectedVariant().spec : null);
      perbaruiGaleriSelection();
    });
  }

  // Live preview: poster langsung berubah setiap field visual diubah,
  // tanpa harus menunggu tombol Generate diklik.
  let previewTimer = null;
  function jadwalkanPratinjau() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      window.renderPosterDariForm();
      perbaruiPratinjauPrompt();
      perbaruiPratinjauBrand();
    }, 150);
  }
  [
    "inpProduk",
    "inpHarga",
    "inpPeriode",
    "inpAudiens",
    "inpBrand",
    "inpKota",
    "inpKategori",
    "inpCta",
    "inpKontak",
    "inpWarnaUtama",
    "inpWarnaAksen",
    "inpContohGaya",
    "inpLarangan",
    "inpPaketHarga",
    "inpKetentuan",
    "inpPlatform",
    "inpNada",
    "inpRasio",
    "inpTanggalTayang"
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", jadwalkanPratinjau);
    el.addEventListener("change", jadwalkanPratinjau);
  });
  const pakaiWarnaEl = document.getElementById("inpPakaiWarnaBrand");
  if (pakaiWarnaEl) pakaiWarnaEl.addEventListener("change", jadwalkanPratinjau);

  // Panel Paket Harga: input baris -> sinkron ke Mode Teks + ringkasan;
  // input Mode Teks -> bangun ulang baris. Keduanya memicu live preview yang sama.
  const daftarPaketEl = document.getElementById("daftarPaket");
  if (daftarPaketEl) {
    const tanganiBaris = (e) => {
      // Validasi pristine: baris baru ditandai "disentuh" hanya ketika
      // Harga-nya mulai diketik/ditinggalkan, bukan sejak panel dibuka.
      if (e && e.target && e.target.classList && e.target.classList.contains("paket-harga")) {
        const row = e.target.closest(".paket-row");
        if (row) row.dataset.sentuhHarga = "1";
      }
      window.sinkronBarisKeTeks();
      perbaruiRingkasanPaket();
      jadwalkanPratinjau();
    };
    daftarPaketEl.addEventListener("input", tanganiBaris);
    daftarPaketEl.addEventListener("change", tanganiBaris);
    daftarPaketEl.addEventListener("focusout", (e) => {
      if (e.target && e.target.classList && e.target.classList.contains("paket-harga")) {
        const row = e.target.closest(".paket-row");
        if (row) row.dataset.sentuhHarga = "1";
        perbaruiRingkasanPaket();
      }
    });
  }
  // Segmented Mode Harga mengikuti pola radiogroup: satu tab stop (tabIndex
  // diatur di perbaruiValidasiTemplatePaket), panah berpindah sekaligus memilih.
  const segmentedGrup = document.querySelector(".segmented");
  if (segmentedGrup) {
    segmentedGrup.addEventListener("keydown", (e) => {
      const tombol = Array.from(segmentedGrup.querySelectorAll("[data-template-poster]"));
      const kini = tombol.indexOf(document.activeElement);
      if (kini < 0) return;
      let tujuan = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") tujuan = tombol[(kini + 1) % tombol.length];
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") tujuan = tombol[(kini - 1 + tombol.length) % tombol.length];
      else if (e.key === "Home") tujuan = tombol[0];
      else if (e.key === "End") tujuan = tombol[tombol.length - 1];
      if (!tujuan) return;
      e.preventDefault();
      window.pilihModeTemplate(tujuan.getAttribute("data-template-poster") || "");
      tujuan.focus();
    });
  }
  const daftarKetentuanEl = document.getElementById("daftarKetentuan");
  if (daftarKetentuanEl) {
    daftarKetentuanEl.addEventListener("input", () => {
      window.sinkronBarisKeTeks();
      jadwalkanPratinjau();
    });
  }
  ["inpPaketHarga", "inpKetentuan"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", () => {
        window.sinkronTeksKeBaris();
        jadwalkanPratinjau();
      });
    }
  });

  // Logo/visual statis template paket selesai dimuat engine poster: gambar
  // ulang varian agar aset muncul (render pertama memakai fallback teks).
  window.addEventListener("ca-static-assets-ready", () => {
    renderVarianPoster(bacaInputForm());
  });

  // Katalog dan izin AI dimuat ulang setiap sesi akun berubah (masuk/keluar).
  window.addEventListener("content-account-changed", () => {
    muatKatalogAi();
    refreshManagedAiUi();
    refreshModeStatus();
  });

  muatKatalogAi();
})();
