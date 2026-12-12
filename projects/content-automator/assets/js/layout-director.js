(function () {
  // Direktur layout deterministik: menilai setiap layout berdasarkan isi
  // brief (panjang judul, harga, foto, CTA, platform, rasio, riwayat pakai)
  // lalu mengurutkannya. WebLLM (bila aktif) dapat mengusulkan layout/palet
  // melalui direktif yang divalidasi; direktur ini tetap menjadi pagarnya.

  function layoutTraits(id) {
    return {
      needsPhoto: ["split", "foto-penuh", "foto-atas", "duotone", "polaroid", "ai-visual", "ai-penuh"].includes(id),
      priceLed: id === "harga-besar" || id === "stiker",
      minimal: id === "editorial" || id === "kutipan"
    };
  }

  function isPaketMode(data) {
    return !!(data && data.templatePoster === "paket-harga");
  }

  function scoreLayout(data, layout, recentIds) {
    const d = data || {};
    const traits = layoutTraits(layout.id);
    let score = Math.random() * 0.6; // jitter kecil agar variasi tetap segar
    const reasons = [];

    const judul = String(d.produk || "").trim();
    const harga = String(d.harga || "").trim();
    const hasPhoto = !!(d.photoSource || d.aiBackgroundSource);
    const cta = String(d.cta || (d.brandKit && d.brandKit.cta) || "").trim();
    const ctaKuat = cta.length >= 8 || /pesan|beli|daftar|hubungi|order|klaim|kunjungi/i.test(cta);
    const platform = String(d.platform || "Instagram");
    const story = (d.ratio || "") === "story";

    if (traits.needsPhoto && !layout.aiOnly) {
      if (hasPhoto) {
        score += 3;
        reasons.push("foto produk dimanfaatkan sebagai komposisi utama");
      } else {
        score -= 2.5;
      }
    }
    if (traits.priceLed) {
      if (harga) {
        score += 2.5;
        reasons.push("harga menjadi fokus visual");
      } else {
        score -= 4;
      }
    }
    if (judul.length > 48) {
      if (layout.id === "harga-besar" || layout.id === "kutipan" || layout.id === "stiker") score -= 3;
      if (layout.id === "hero" || layout.id === "editorial") {
        score += 1.5;
        reasons.push("judul panjang diberi ruang aman");
      }
    } else if (judul.length > 0 && judul.length <= 26) {
      if (layout.id === "harga-besar" || layout.id === "kutipan") {
        score += 1.5;
        reasons.push("judul singkat cocok untuk tipografi besar");
      }
    }
    if (ctaKuat) {
      if (layout.id === "stiker" || layout.id === "kartu-bawah" || layout.id === "hero") {
        score += 1.5;
        if (!reasons.length) reasons.push("CTA kuat ditonjolkan");
      }
    }
    if (/tiktok|reels/i.test(platform)) {
      if (layout.id === "brutalis" || layout.id === "geometris" || layout.id === "foto-penuh") {
        score += 1.5;
        reasons.push("gaya visual cocok untuk video vertikal");
      }
    }
    if (/facebook/i.test(platform) && layout.id === "editorial") {
      score += 1;
      reasons.push("gaya editorial terbaca jelas di feed Facebook");
    }
    if (story) {
      if (layout.id === "foto-penuh" || layout.id === "editorial" || layout.id === "hero") {
        score += 1.5;
        reasons.push("komposisi vertikal Story/Reels");
      }
      if (layout.id === "split") score -= 1.5;
    }
    if (!harga && layout.id === "kartu-bawah") score -= 1;
    // Template khusus Paket Harga: teratas saat dipilih pengguna, dan tidak
    // kena penalti "baru dipakai" (poster paket memang sengaja berulang).
    if (layout.id === "paket-harga") {
      if (isPaketMode(d)) {
        score += 14;
        reasons.push("template Paket Harga Indibiz dipilih — grid multi-paket ditampilkan");
      } else {
        score -= 8;
      }
    }
    if (recentIds && recentIds.includes(layout.id) && !(layout.id === "paket-harga" && isPaketMode(d))) score -= 8;

    return { layout, score, reasons };
  }

  function rankLayouts(data, layouts, recentIds) {
    const list = (layouts || []).filter((l) => !l.aiOnly && (l.id !== "paket-harga" || isPaketMode(data)));
    return list
      .map((layout) => scoreLayout(data, layout, recentIds || []))
      .sort((a, b) => b.score - a.score);
  }

  // Susun daftar layout terpilih: direktif tervalidasi (dari WebLLM) selalu
  // ditempatkan pertama bila ada, sisanya mengikuti skor direktur aturan.
  function chooseLayouts(data, layouts, count, recentIds, directive) {
    const wanted = count || 6;
    const ranked = rankLayouts(data, layouts, recentIds);
    let ordered = ranked.map((r) => ({
      layout: r.layout,
      reason: r.reasons[0] || ""
    }));

    if (directive && directive.layoutId) {
      const hit = ordered.find((o) => o.layout.id === directive.layoutId);
      if (hit) {
        ordered = [hit, ...ordered.filter((o) => o !== hit)];
        hit.reason = directive.rationale || "pilihan direktur desain";
      }
    }
    return ordered.slice(0, wanted);
  }

  window.ContentLayoutDirector = {
    layoutTraits,
    scoreLayout,
    rankLayouts,
    chooseLayouts,
    isPaketMode
  };
})();
