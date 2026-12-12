(function () {
  function slugHashtag(text) {
    const cleaned = String(text || "")
      .replace(/[^a-zA-Z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join("");
    return cleaned ? "#" + cleaned : "";
  }

  function generateLocalCaptions(data) {
    const brand = String(data.brand || "").trim();
    const kota = String(data.kota || "").trim();
    const produk = data.produk || (brand ? `Produk ${brand}` : "Produk Unggulan");
    const harga = data.harga || "penawaran spesial";
    const periode = data.periode || "bulan ini";
    const audiens = data.audiens || "Anda";
    const platform = data.platform || "Instagram";
    const nada = data.nada || "Santai & Ramah";
    const brandKit = data.brandKit || {};
    const cta = String(data.cta || brandKit.cta || "").trim();
    const kontak = String(data.kontak || brandKit.kontak || "").trim();
    const closingA = cta
      ? `${cta}${kontak ? ` — ${kontak}` : ""}!`
      : kontak
        ? `Hubungi kami di ${kontak} untuk info lebih lanjut!`
        : "Yuk amankan paketnya sekarang lewat tautan di bio atau hubungi tim kami!";
    const closingC = kontak
      ? `Info lebih lanjut: ${kontak}${cta ? ` • ${cta}` : ""}!`
      : "Info pendaftaran & cek jangkauan wilayah: DM kami sekarang!";

    // Mode Multi-Paket: caption memuat daftar paket aslinya, bukan hanya
    // harga termurah sintetis. Di luar mode itu teks lama dipertahankan apa adanya.
    const paketList = (Array.isArray(data.paketHarga) ? data.paketHarga : []).filter(
      (p) => p && (p.harga || p.nilai || p.kecepatan || p.label)
    );
    const modePaket = data.templatePoster === "paket-harga" && paketList.length > 0;
    function teksSatuPaket(p) {
      const label = String(p.label || "").trim();
      const nilai = String(p.nilai || p.kecepatan || "").trim();
      const satuan = String(p.satuan || "").trim();
      const mu = String(p.mataUang || "Rp").trim() || "Rp";
      let hargaBersih = String(p.harga || "").trim();
      if (mu && hargaBersih.toLowerCase().startsWith(mu.toLowerCase())) {
        hargaBersih = hargaBersih.slice(mu.length).trim();
      }
      const periode = String(p.periode || "").trim();
      const hargaTeks = hargaBersih ? mu + hargaBersih + periode : "";
      const nilaiTeks = [nilai, satuan].filter(Boolean).join(" ");
      return [label ? label + " —" : "", nilaiTeks, hargaTeks].filter(Boolean).join(" ").trim();
    }
    const daftarPaket = paketList.map((p, i) => `${i + 1}. ${teksSatuPaket(p)}`).join("\n");
    const tengahA = modePaket
      ? `Pilihan paket untuk ${audiens}:\n${daftarPaket}\n\nTinggal pilih yang paling sesuai dengan kebutuhan dan anggaran.`
      : `Nikmati performa maksimal dengan penawaran ${harga} (${periode}). Dirancang khusus agar aktivitas harian maupun pekerjaan berjalan lancar tanpa hambatan.`;
    const tengahB = modePaket
      ? `Kami punya pilihan paket untuk semua kebutuhan:\n${daftarPaket}\n\n${audiens} bisa lebih fokus berkarya setiap saat.`
      : `Dengan kualitas andal dan harga ${harga} selama ${periode}, ${audiens} bisa lebih fokus berkarya setiap saat.`;

    const isTelkom = /telkom|indihome/i.test(`${brand} ${produk}`);
    let hashtagBase;
    if (isTelkom) {
      hashtagBase =
        platform === "TikTok"
          ? "#TelkomIndonesia #IndiHome #FYP #DigitalRiau #PromoInternet"
          : platform === "Facebook"
          ? "#TelkomIndonesia #TelkomPekanbaru #SolusiDigital #PromoTelkom"
          : "#TelkomIndonesia #IndiHome #InternetCepat #Pekanbaru #PromoSpesial";
    } else {
      const tags = [];
      const brandTag = slugHashtag(brand);
      const kotaTag = slugHashtag(kota);
      const produkTag = slugHashtag(produk.split(" ").slice(0, 2).join(" "));
      if (brandTag) tags.push(brandTag);
      if (kotaTag) tags.push(kotaTag);
      if (produkTag && produkTag !== brandTag) tags.push(produkTag);
      if (platform === "TikTok") tags.push("#FYP", "#PromoHariIni");
      else if (platform === "Facebook") tags.push("#InfoPromo");
      else tags.push("#PromoSpesial");
      hashtagBase = [...new Set(tags)].join(" ") || "#PromoSpesial #InfoPromo";
    }

    const salamA =
      nada.includes("Profesional")
        ? `Tingkatkan keandalan aktivitas digital ${audiens} bersama ${produk}${brand ? ` dari ${brand}` : ""}.`
        : nada.includes("Persuasif")
        ? `Jangan sampai ketinggalan! Kesempatan terbaik bagi ${audiens} untuk menikmati ${produk}!`
        : `Hai Sobat! Lagi cari solusi terbaik untuk ${audiens}? Kenalan dulu sama ${produk}!`;

    return [
      {
        opsi: "Opsi A",
        gaya: "Hook & Manfaat Utama",
        teks: `${salamA}\n\n${tengahA}\n\n${closingA}`,
        hashtags: hashtagBase
      },
      {
        opsi: "Opsi B",
        gaya: "Problem - Solution",
        teks: `Sering terganggu masalah yang sama setiap hari? Saatnya beralih ke ${produk}!\n\n${tengahB}\n\nSimpan postingan ini dan bagikan ke rekan yang membutuhkan!`,
        hashtags: `${hashtagBase} #ProduktifTanpaBatas`
      },
      {
        opsi: "Opsi C",
        gaya: "Singkat, Padat & CTA",
        teks: modePaket
          ? `${produk} — Mulai ${harga}! (${periode})\n\n${daftarPaket}\n\n${closingC}`
          : `${produk} — Cuma ${harga}! (${periode})\n\nPilihan cerdas untuk ${audiens} yang mengutamakan kecepatan, stabilitas, dan kemudahan layanan dalam satu paket.\n\n${closingC}`,
        hashtags: `${hashtagBase} #InfoPromo`
      }
    ];
  }

  window.CaptionEngine = {
    generateLocalCaptions
  };
})();
