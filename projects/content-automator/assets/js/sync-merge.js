(function () {
  // Aturan sinkronisasi murni (tanpa DOM/network) agar mudah diuji di Node.
  //
  // Sync v1 sengaja konservatif:
  // - tidak pernah menghapus apa pun dari akun,
  // - baris yang hanya ada di perangkat tetap dipertahankan dan nantinya
  //   didorong ke akun,
  // - bila waktu perubahan tidak bisa dibandingkan, versi perangkat yang
  //   dipertahankan (lebih aman daripada menimpa pekerjaan lokal),
  // - salinan jadwal demo lama tidak dimunculkan lagi.

  // Jadwal contoh bawaan versi lama (sebelum demo dihapus). Hanya salinan
  // yang belum pernah diubah pengguna yang dikenali sebagai demo: produk,
  // platform, harga, PIC, status, dan awal caption harus masih sama.
  const DEMO_LAMA = {
    "SCH-101": {
      platform: "Instagram",
      produk: "IndiHome Paket 50 Mbps",
      harga: "Rp299.000/bln",
      pic: "Khairul Azra",
      status: "scheduled",
      captionAwal: "Wifi ngebut"
    },
    "SCH-102": {
      platform: "Facebook",
      produk: "Paket Bundling UMKM Digital",
      harga: "Diskon 20%",
      pic: "Tim Konten OJT",
      status: "scheduled",
      captionAwal: "Tingkatkan produktivitas"
    },
    "SCH-103": {
      platform: "Instagram",
      produk: "Promo Upgrade Speed",
      harga: "Rp199.000/bln",
      pic: "Tim Konten OJT",
      status: "published",
      captionAwal: "Baru tayang"
    }
  };
  const KUNCI_INTI = ["id", "tanggal", "platform", "produk", "harga", "pic", "caption", "status"];

  function adalahJadwalDemoLama(item) {
    if (!item) return false;
    const demo = DEMO_LAMA[String(item.id || "")];
    if (!demo) return false;
    if (String(item.produk || "") !== demo.produk) return false;
    if (String(item.platform || "") !== demo.platform) return false;
    if (String(item.harga || "") !== demo.harga) return false;
    if (String(item.pic || "") !== demo.pic) return false;
    if (String(item.status || "") !== demo.status) return false;
    if (String(item.caption || "").indexOf(demo.captionAwal) !== 0) return false;
    // Bila pengguna menambah/mengubah field lain (brand, kategori, varian,
    // dsb), jadwal itu dianggap milik pengguna dan tidak boleh dibuang.
    const kunciTerisi = Object.keys(item).filter(
      (k) => k !== "updatedAt" && item[k] !== "" && item[k] != null
    );
    return kunciTerisi.every((k) => KUNCI_INTI.indexOf(k) !== -1);
  }

  function waktu(item) {
    return Date.parse((item && item.updatedAt) || "") || 0;
  }

  // Hanya isi yang benar-benar bermakna untuk dibandingkan; metadata teknis
  // kosong tidak boleh dianggap perbedaan.
  function isiJadwal(item) {
    const i = item || {};
    return JSON.stringify([
      i.tanggal || "",
      i.platform || "",
      i.produk || "",
      i.harga || "",
      i.brand || "",
      i.pic || "",
      i.caption || "",
      i.status || "",
      i.kategori || "",
      i.varianLayout || "",
      i.varianPalet || "",
      i.sumberCaption || "",
      i.sumberPoster || "",
      i.providerAi || "",
      i.modelTeks || "",
      i.providerGambar || "",
      i.modelGambar || "",
      i.aiMood || "",
      i.aiRationale || ""
    ]);
  }

  // Menggabungkan jadwal lokal dan akun per ID.
  // Hasil: daftar gabungan + ringkasan untuk pesan pengguna.
  function gabungJadwal(lokal, awan) {
    const peta = new Map();
    (Array.isArray(lokal) ? lokal : []).forEach((item) => {
      if (item && item.id) peta.set(String(item.id), Object.assign({}, item));
    });

    const hasil = { ditarik: 0, dipertahankan: 0, konflik: 0, demoDiabaikan: 0 };
    (Array.isArray(awan) ? awan : []).forEach((item) => {
      if (!item || !item.id) return;
      if (adalahJadwalDemoLama(item)) {
        hasil.demoDiabaikan += 1;
        return;
      }
      const id = String(item.id);
      const lokalItem = peta.get(id);
      if (!lokalItem) {
        peta.set(id, Object.assign({}, item));
        hasil.ditarik += 1;
        return;
      }
      const wl = waktu(lokalItem);
      const wa = waktu(item);
      if (!wl && wa) {
        // Usia salinan lokal tidak diketahui (data sebelum fitur sync).
        // Jangan menimpa isi yang berbeda; laporkan sebagai konflik.
        if (isiJadwal(lokalItem) === isiJadwal(item)) {
          lokalItem.updatedAt = item.updatedAt;
        } else {
          hasil.konflik += 1;
        }
        return;
      }
      if (wa > wl) {
        peta.set(id, Object.assign({}, item));
        hasil.ditarik += 1;
      } else if (wl > wa) {
        hasil.dipertahankan += 1;
      } else if (isiJadwal(lokalItem) !== isiJadwal(item)) {
        // Waktu sama/tidak diketahui tetapi isi berbeda: jangan menimpa
        // lokal diam-diam. Versi perangkat dipertahankan dan dilaporkan.
        hasil.konflik += 1;
      } else if (!lokalItem.updatedAt && item.updatedAt) {
        // Isi sama; adopsi stempel waktu akun agar sinkron berikutnya mulus.
        lokalItem.updatedAt = item.updatedAt;
      }
    });

    const daftar = Array.from(peta.values()).sort((a, b) =>
      String(a.tanggal || "").localeCompare(String(b.tanggal || ""))
    );
    return Object.assign({ daftar }, hasil);
  }

  function teksNilai(v) {
    return String(v == null ? "" : v).trim();
  }

  function brandLokalKosong(data) {
    if (!data) return true;
    const teks = ["brand", "kota", "kategori", "cta", "kontak", "contohGaya", "larangan", "templatePoster", "paketTema"];
    if (teks.some((k) => teksNilai(data[k]))) return false;
    if (Array.isArray(data.paketHarga) && data.paketHarga.length) return false;
    if (Array.isArray(data.ketentuan) && data.ketentuan.length) return false;
    return true;
  }

  function samaBrandKit(a, b) {
    const rapikan = (d) => {
      const x = d || {};
      return JSON.stringify({
        brand: teksNilai(x.brand),
        kota: teksNilai(x.kota),
        kategori: teksNilai(x.kategori),
        cta: teksNilai(x.cta),
        kontak: teksNilai(x.kontak),
        warnaUtama: teksNilai(x.warnaUtama),
        warnaAksen: teksNilai(x.warnaAksen),
        useBrandColors: !!x.useBrandColors,
        contohGaya: teksNilai(x.contohGaya),
        larangan: teksNilai(x.larangan),
        paketHarga: Array.isArray(x.paketHarga) ? x.paketHarga : [],
        ketentuan: Array.isArray(x.ketentuan) ? x.ketentuan : [],
        templatePoster: teksNilai(x.templatePoster),
        paketTema: teksNilai(x.paketTema)
      });
    };
    return rapikan(a) === rapikan(b);
  }

  function ringkasBrandKit(data) {
    if (!data) return "kosong";
    const paket = Array.isArray(data.paketHarga) ? data.paketHarga.length : 0;
    return [
      teksNilai(data.brand) || "Tanpa nama",
      paket + " paket",
      teksNilai(data.paketTema) || "tema generik"
    ].join(" · ");
  }

  // Data render harus memakai sumber latar AI terbaru. Bila objek data disalin
  // sebelum AI selesai, salinan itu belum punya aiBackgroundSource.
  function gabungDataLatar(data, sumber) {
    if (!sumber) return data || {};
    if (data && data.aiBackgroundSource) return data;
    return Object.assign({}, data || {}, { aiBackgroundSource: sumber });
  }

  // Buang jadwal yang sudah dihapus pengguna (tombstone) dari daftar akun,
  // agar auto-sync tidak memunculkannya kembali.
  function saringTombstone(list, tombstone) {
    const map = tombstone && typeof tombstone === "object" ? tombstone : {};
    return (Array.isArray(list) ? list : []).filter(
      (item) => !item || !item.id || !map[String(item.id)]
    );
  }

  window.ContentSyncMerge = {
    adalahJadwalDemoLama,
    gabungJadwal,
    saringTombstone,
    brandLokalKosong,
    samaBrandKit,
    ringkasBrandKit,
    gabungDataLatar
  };
})();
