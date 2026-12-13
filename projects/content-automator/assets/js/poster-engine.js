(function () {
  const cfg = window.ContentAutomatorConfig || {};
  const W = 1080;
  const H = 1350;
  const RATIOS = {
    feed: { id: "feed", label: "Feed 4:5", w: 1080, h: 1350 },
    story: { id: "story", label: "Story/Reels 9:16", w: 1080, h: 1920 }
  };

  function ratioFor(spec, data) {
    const id =
      (spec && spec.ratio) || (data && data.ratio) || "feed";
    return RATIOS[id] || RATIOS.feed;
  }
  const HEAD_FONT = "'Space Grotesk', 'Segoe UI', sans-serif";
  const BODY_FONT = "'Inter', 'Segoe UI', sans-serif";
  const RECENT_KEY = cfg.STORAGE_RECENT_LAYOUTS_KEY || "ca_recent_layouts_v1";

  // Aset statis tema Indibiz pada template Paket Harga (logo crop + visual 5G 3D);
  // hanya dimuat/digambar bila data.paketTema === "indibiz".
  // Dimuat sekali secara async; render sinkron memakai yang sudah siap dan
  // layout menggambar fallback teks/busur bila aset belum/tidak tersedia.
  // Ketika semua aset selesai (berhasil/gagal), event berikut memicu app.js
  // me-render ulang varian agar logo muncul tanpa perlu interaksi.
  const STATIC_ASSETS = {
    danantara: "assets/img/logo-danantara.png",
    indibizLogo: "assets/img/logo-indibiz.png",
    telkom: "assets/img/logo-telkom.png",
    g5: "assets/img/indibiz-5g-3d.png"
  };
  const assetCache = {};
  let assetSettledCount = 0;
  let assetReadySent = false;

  function getStaticAsset(key) {
    if (!STATIC_ASSETS[key]) return null;
    let entry = assetCache[key];
    if (!entry) {
      entry = assetCache[key] = { img: null, settled: false };
      if (typeof Image !== "undefined") {
        const img = new Image();
        entry.img = img;
        const selesai = () => {
          if (entry.settled) return;
          entry.settled = true;
          assetSettledCount += 1;
          if (assetSettledCount >= Object.keys(STATIC_ASSETS).length && !assetReadySent) {
            assetReadySent = true;
            try {
              window.dispatchEvent(new Event("ca-static-assets-ready"));
            } catch (_) {}
          }
        };
        img.onload = selesai;
        img.onerror = selesai;
        img.src = STATIC_ASSETS[key];
      }
    }
    const img = entry.img;
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  // Gambar image utuh (contain, proporsional) di tengah kotak; false bila belum siap.
  function drawStaticContain(ctx, img, x, y, w, h) {
    if (!img || !img.naturalWidth) return false;
    const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return true;
  }

  // Palet poster bersifat independen dari tema UI (dark/light halaman).
  const PALETTES = [
    {
      id: "crimson", name: "Crimson Promo", badgeLabel: "PROMO SPESIAL",
      bgTop: "#450a0a", bgMid: "#991b1b", bgBottom: "#0b1120", accent: "#fb7185", accent2: "#fb923c", onAccent: "#1c0a10",
      badgeBg: "#ef4444", badgeText: "#ffffff", cardBg: "rgba(15, 23, 42, 0.72)",
      text: "#f8fafc", sub: "#cbd5e1", muted: "#94a3b8", pillBg: "rgba(248, 250, 252, 0.12)", pillText: "#f8fafc"
    },
    {
      id: "slate", name: "Slate-Blue Tech", badgeLabel: "LAYANAN DIGITAL & FIBER",
      bgTop: "#082f49", bgMid: "#0369a1", bgBottom: "#020617", accent: "#38bdf8", accent2: "#818cf8", onAccent: "#082f49",
      badgeBg: "#0284c7", badgeText: "#ffffff", cardBg: "rgba(2, 6, 23, 0.72)",
      text: "#f8fafc", sub: "#cbd5e1", muted: "#94a3b8", pillBg: "rgba(248, 250, 252, 0.12)", pillText: "#f8fafc"
    },
    {
      id: "emerald", name: "Emerald Corporate", badgeLabel: "INFO & PENGUMUMAN",
      bgTop: "#022c22", bgMid: "#065f46", bgBottom: "#020617", accent: "#34d399", accent2: "#a3e635", onAccent: "#052e16",
      badgeBg: "#10b981", badgeText: "#052e16", cardBg: "rgba(2, 6, 23, 0.72)",
      text: "#f8fafc", sub: "#cbd5e1", muted: "#94a3b8", pillBg: "rgba(248, 250, 252, 0.12)", pillText: "#f8fafc"
    },
    {
      id: "mono", name: "Mono Editorial", badgeLabel: "PROMO SPESIAL",
      bgTop: "#27272a", bgMid: "#18181b", bgBottom: "#09090b", accent: "#fafafa", accent2: "#a1a1aa", onAccent: "#111113",
      badgeBg: "#f4f4f5", badgeText: "#111113", cardBg: "rgba(255, 255, 255, 0.08)",
      text: "#f4f4f5", sub: "#d4d4d8", muted: "#8b8b92", pillBg: "rgba(255, 255, 255, 0.1)", pillText: "#f4f4f5"
    },
    {
      id: "amber", name: "Warm Amber", badgeLabel: "PENAWARAN TERBAIK",
      bgTop: "#451a03", bgMid: "#92400e", bgBottom: "#11100e", accent: "#fbbf24", accent2: "#f97316", onAccent: "#1c1005",
      badgeBg: "#f59e0b", badgeText: "#1c1005", cardBg: "rgba(0, 0, 0, 0.45)",
      text: "#fff7ed", sub: "#fed7aa", muted: "#fdba74", pillBg: "rgba(255, 247, 237, 0.12)", pillText: "#fff7ed"
    },
    {
      id: "light", name: "Light Editorial", badgeLabel: "INFO & PENGUMUMAN",
      bgTop: "#ffffff", bgMid: "#f5efe6", bgBottom: "#e7e2d9", accent: "#111827", accent2: "#57534e", onAccent: "#ffffff",
      badgeBg: "#111827", badgeText: "#ffffff", cardBg: "rgba(255, 255, 255, 0.85)",
      text: "#171717", sub: "#44403c", muted: "#78716c", pillBg: "rgba(23, 23, 23, 0.08)", pillText: "#171717"
    },
    {
      // Palet terang template Paket Harga generik (latar putih-biru pucat,
      // kartu putih, header kartu biru->toska). Id lama "indibiz" dipertahankan
      // agar spesifikasi varian/proyek tersimpan tetap valid; tema Indibiz
      // kini hanya dipilih lewat preset (data.paketTema), bukan bawaan engine.
      id: "indibiz", name: "Terang Bisnis", badgeLabel: "PAKET TERBAIK",
      bgTop: "#f2f9ff", bgMid: "#ffffff", bgBottom: "#ddeefb", accent: "#0090da", accent2: "#00a98f", onAccent: "#ffffff",
      badgeBg: "#0072bc", badgeText: "#ffffff", cardBg: "rgba(255, 255, 255, 0.94)",
      text: "#07293d", sub: "#2c4f68", muted: "#6d8aa0", pillBg: "rgba(0, 114, 188, 0.10)", pillText: "#0072bc"
    }
  ];

  const TEMPLATE_TO_PALETTE = {
    "telkom-red": "crimson",
    "cyber-blue": "slate",
    "emerald-clean": "emerald",
    "indibiz": "indibiz"
  };

  const LAYOUTS = [
    { id: "hero", name: "Hero Tipografi" },
    { id: "harga-besar", name: "Harga Jadi Bintang" },
    { id: "split", name: "Teks + Panel Foto", photo: true },
    { id: "foto-penuh", name: "Foto Penuh + Scrim", photo: true },
    { id: "foto-atas", name: "Foto Atas + Teks", photo: true },
    { id: "editorial", name: "Editorial Minimalis" },
    { id: "kutipan", name: "Tipografi Kutipan" },
    { id: "kartu-bawah", name: "Kartu Bawah" },
    { id: "geometris", name: "Geometri Modern" },
    { id: "duotone", name: "Foto Duotone Berani", photo: true },
    { id: "polaroid", name: "Kartu Foto Polaroid", photo: true },
    { id: "brutalis", name: "Neo-Brutalism" },
    { id: "paket-harga", name: "Paket Harga" },
    { id: "ai-visual", name: "AI Visual + Teks Akurat", photo: true, aiOnly: true },
    { id: "ai-visual-atas", name: "AI Visual + Teks Atas", photo: true, aiOnly: true },
    { id: "ai-visual-kiri", name: "AI Visual + Teks Kiri", photo: true, aiOnly: true },
    { id: "ai-penuh", name: "AI Penuh (Eksperimental)", photo: true, aiOnly: true }
  ];

  function isHexColor(value) {
    return /^#[0-9a-fA-F]{6}$/.test(String(value || "").trim());
  }

  function customBrandPalette(data) {
    const primary = String((data && (data.warnaUtama || (data.brandKit && data.brandKit.warnaUtama))) || "").trim();
    const accent = String((data && (data.warnaAksen || (data.brandKit && data.brandKit.warnaAksen))) || "").trim();
    if (!isHexColor(primary) || !isHexColor(accent)) return null;
    const base = PALETTES[0];
    const palette = Object.assign({}, base, {
      id: "brand-custom",
      name: "Warna Brand Kustom",
      bgTop: primary,
      bgMid: primary,
      bgBottom: "#111827",
      accent: accent,
      accent2: primary,
      badgeBg: accent,
      badgeText: "#111827",
      cardBg: "rgba(17, 24, 39, 0.78)"
    });
    // Validasi kontras: warna teks brand tidak boleh tenggelam di latarnya.
    if (window.ContentColorUtils && window.ContentColorUtils.ensurePaletteContrast) {
      return window.ContentColorUtils.ensurePaletteContrast(palette);
    }
    return palette;
  }

  // Palet terang generik untuk mode Paket Harga umum: fondasi terang yang
  // sama, aksennya diambil dari warna brand kustom (bila dipilih pengguna)
  // atau palet awal poster, lalu digelapkan secukupnya agar teks putih pada
  // header kartu tetap terbaca (rasio >= 3.2:1 untuk teks besar tebal).
  function genericPaketPalette(data) {
    const d = data || {};
    const base = PALETTES.find((p) => p.id === "indibiz") || PALETTES[0];
    const pakaiCustom = d.useBrandColors || d.paletteId === "brand-custom";
    const custom = pakaiCustom ? customBrandPalette(d) : null;
    const sel = PALETTES.find((p) => p.id === (TEMPLATE_TO_PALETTE[d.template || ""] || "crimson")) || PALETTES[0];
    const utils = window.ContentColorUtils || {};
    const gelapkan = (hex) => {
      if (utils.adjustForContrast && isHexColor(hex)) return utils.adjustForContrast(hex, "#FFFFFF", 3.2);
      return hex;
    };
    const accent = gelapkan(custom ? custom.accent : sel.badgeBg);
    const pal = Object.assign({}, base, {
      id: "paket-terang",
      name: "Terang Bisnis",
      accent,
      accent2: gelapkan(custom ? custom.bgTop : sel.accent),
      badgeBg: accent
    });
    return utils.ensurePaletteContrast ? utils.ensurePaletteContrast(pal) : pal;
  }

  function getPalette(id, data) {
    if (id === "brand-custom") return customBrandPalette(data || {}) || PALETTES[0];
    if (id === "paket-terang") return genericPaketPalette(data || {});
    return PALETTES.find((p) => p.id === id) || PALETTES[0];
  }

  function preferredPaletteId(data) {
    if (isPaketMode(data)) return isTemaIndibiz(data) ? "indibiz" : "paket-terang";
    if (data && data.paletteId === "brand-custom" && customBrandPalette(data)) return "brand-custom";
    if (data && data.useBrandColors && customBrandPalette(data)) return "brand-custom";
    if (data && data.paletteId && getPalette(data.paletteId, data)) return data.paletteId;
    return TEMPLATE_TO_PALETTE[(data && data.template) || ""] || "crimson";
  }

  function setFont(ctx, weight, size, family) {
    ctx.font = `${weight} ${size}px ${family || BODY_FONT}`;
  }

  function wrapText(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    words.forEach((word) => {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    });
    if (current) lines.push(current);
    return lines.length ? lines : [""];
  }

  function fitFont(ctx, text, maxWidth, startSize, minSize, weight, family) {
    let size = startSize;
    setFont(ctx, weight, size, family);
    while (ctx.measureText(text).width > maxWidth && size > minSize) {
      size -= 2;
      setFont(ctx, weight, size, family);
    }
    return size;
  }

  // Gambar teks (maks. maxLines) mulai dari baseline y; mengembalikan y setelah baris terakhir.
  function drawTextBlock(ctx, text, x, y, maxWidth, opts) {
    const o = Object.assign(
      { size: 32, minSize: 20, weight: "500", color: "#fff", family: BODY_FONT, lineHeight: 1.35, maxLines: 3, align: "left" },
      opts || {}
    );
    let size = o.size;
    let lines = [];
    while (size >= o.minSize) {
      setFont(ctx, o.weight, size, o.family);
      lines = wrapText(ctx, text, maxWidth);
      if (lines.length <= o.maxLines) break;
      size -= 2;
    }
    lines = lines.slice(0, o.maxLines);
    ctx.fillStyle = o.color;
    ctx.textAlign = o.align;
    let cursorY = y;
    lines.forEach((line) => {
      ctx.fillText(line, x, cursorY);
      cursorY += Math.round(size * o.lineHeight);
    });
    ctx.textAlign = "left";
    return cursorY - Math.round(size * o.lineHeight) + size; // baseline baris terakhir + ukuran fontnya
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fillRoundRect(ctx, x, y, w, h, r, fill) {
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // Ukuran kanvas opsional: layout Feed tetap memakai 1080x1350 (W/H),
  // sedangkan komposisi Story 9:16 meminta 1080x1920 secara eksplisit.
  function gradientBg(ctx, pal, horizontal, w, h) {
    const bw = w || W;
    const bh = h || H;
    const grad = horizontal
      ? ctx.createLinearGradient(0, 0, bw, bh)
      : ctx.createLinearGradient(0, 0, 0, bh);
    grad.addColorStop(0, pal.bgTop);
    grad.addColorStop(0.55, pal.bgMid || pal.bgTop);
    grad.addColorStop(1, pal.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, bw, bh);
  }

  function accentGradient(ctx, x, y, w, pal) {
    const grad = ctx.createLinearGradient(x, y, x + Math.max(w, 1), y);
    grad.addColorStop(0, pal.accent);
    grad.addColorStop(1, pal.accent2 || pal.accent);
    return grad;
  }

  // Bola cahaya lembut (blur) — ciri khas poster modern, tanpa aset eksternal.
  function drawGlow(ctx, x, y, r, color, alpha) {
    ctx.save();
    try {
      ctx.filter = "blur(70px)";
    } catch (_) {}
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    try {
      ctx.filter = "none";
    } catch (_) {}
    ctx.restore();
  }

  function decorCircles(ctx, pal, w, h) {
    const bw = w || W;
    const bh = h || H;
    drawGlow(ctx, bw - 140, 170, 300, pal.accent2 || pal.accent, 0.5);
    drawGlow(ctx, 120, bh - 120, 260, pal.accent, 0.4);
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(bw - 120, 180, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Tekstur grain halus (dibuat sekali, diulang sebagai pola) agar hasil
  // cetak/digital terasa premium dan tidak datar.
  let grainPattern = null;
  function drawGrain(ctx, w, h) {
    try {
      if (!grainPattern) {
        const c = document.createElement("canvas");
        c.width = 140;
        c.height = 140;
        const g = c.getContext("2d");
        const imgData = g.createImageData(140, 140);
        let seed = 987654321;
        const rnd = () => {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          return seed / 4294967296;
        };
        for (let i = 0; i < imgData.data.length; i += 4) {
          const v = Math.floor(rnd() * 255);
          imgData.data[i] = v;
          imgData.data[i + 1] = v;
          imgData.data[i + 2] = v;
          imgData.data[i + 3] = Math.floor(rnd() * 255);
        }
        g.putImageData(imgData, 0, 0);
        grainPattern = ctx.createPattern(c, "repeat");
      }
      if (!grainPattern) return;
      ctx.save();
      ctx.globalAlpha = 0.05;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, w || W, h || H);
      ctx.restore();
    } catch (_) {}
  }

  function drawStarburst(ctx, cx, cy, outerR, innerR, points, fill) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI * i) / points - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // Foto duotone: hitam-putih kontras ditimpa warna aksen — fallback gradasi
  // dengan pola yang sama bila tidak ada foto.
  function drawPhotoDuotone(ctx, img, pal) {
    if (img && drawPhotoCover(ctx, img, 0, 0, W, H, "grayscale(1) contrast(1.15) brightness(0.92)")) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = pal.accent;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      return true;
    }
    gradientBg(ctx, pal, false);
    decorCircles(ctx, pal);
    return false;
  }

  function drawFrame(ctx, pal, w, h) {
    const bw = w || W;
    const bh = h || H;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, bw - 96, bh - 96);
    ctx.restore();
  }

  function badgeLabel(data, pal) {
    const brand = String((data && data.brand) || "").trim();
    return (brand || pal.badgeLabel || "PROMO").toUpperCase();
  }

  function drawBadge(ctx, data, pal, x, y, w) {
    const label = badgeLabel(data, pal);
    fillRoundRect(ctx, x, y, w, 56, 28, pal.badgeBg);
    const size = fitFont(ctx, label, w - 52, 24, 14, "bold", BODY_FONT);
    setFont(ctx, "bold", size, BODY_FONT);
    ctx.fillStyle = pal.badgeText;
    ctx.textAlign = "left";
    ctx.fillText(label, x + 32, y + 37);
  }

  function drawBadgeCentered(ctx, data, pal, centerX, y) {
    const label = badgeLabel(data, pal);
    const size = fitFont(ctx, label, 408, 24, 14, "bold", BODY_FONT);
    const w = Math.min(460, ctx.measureText(label).width + 64);
    const x = centerX - w / 2;
    fillRoundRect(ctx, x, y, w, 56, 28, pal.badgeBg);
    setFont(ctx, "bold", size, BODY_FONT);
    ctx.fillStyle = pal.badgeText;
    ctx.textAlign = "center";
    ctx.fillText(label, centerX, y + 37);
    ctx.textAlign = "left";
  }

  function drawPlatformPill(ctx, data, pal, x, y, w) {
    const text = String((data && data.platform) || "INSTAGRAM").toUpperCase();
    fillRoundRect(ctx, x, y, w, 56, 28, pal.pillBg);
    const size = fitFont(ctx, text, w - 34, 23, 13, "600", BODY_FONT);
    setFont(ctx, "600", size, BODY_FONT);
    ctx.fillStyle = pal.pillText;
    ctx.textAlign = "center";
    ctx.fillText(text, x + w / 2, y + 37);
    ctx.textAlign = "left";
  }

  function drawTopBadges(ctx, data, pal) {
    drawBadge(ctx, data, pal, 90, 105, 460);
    drawPlatformPill(ctx, data, pal, 760, 105, 230);
  }

  function drawPhotoCover(ctx, img, x, y, w, h, filterValue, focalY) {
    if (!img) return false;
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    if (!sw || !sh) return false;
    const scale = Math.max(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    // Crop pintar: titik fokus vertikal (0 atas, 1 bawah; default tengah)
    // menjaga wajah/subjek atas foto produk tetap terlihat.
    const fy = typeof focalY === "number" ? Math.max(0, Math.min(1, focalY)) : 0.5;
    const dy = y + (h - dh) * fy;
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 0);
    ctx.clip();
    if (filterValue) {
      try {
        ctx.filter = filterValue;
      } catch (_) {}
    }
    ctx.drawImage(img, x + (w - dw) / 2, dy, dw, dh);
    try {
      ctx.filter = "none";
    } catch (_) {}
    ctx.restore();
    return true;
  }

  function drawPriceCard(ctx, data, pal, x, y, w, h, compact) {
    // Kartu kaca: bayangan lembut + isi translusen + garis sorot di tepi atas.
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    roundRectPath(ctx, x, y, w, h, 28);
    ctx.fillStyle = pal.cardBg;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    roundRectPath(ctx, x, y, w, h, 28);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 34, y + 3);
    ctx.lineTo(x + w - 34, y + 3);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = pal.accent;
    setFont(ctx, "bold", compact ? 22 : 26, BODY_FONT);
    ctx.textAlign = "left";
    ctx.fillText("PENAWARAN TERBAIK", x + 50, y + (compact ? 48 : 62));

    const harga = String(data.harga || "Hubungi Kami");
    const hs = fitFont(ctx, harga, w - 100, compact ? 56 : 76, 30, "800", HEAD_FONT);
    // Baseline harga mengikuti tinggi kartu agar kartu pendek tidak
    // menumpuk harga dan periode.
    const priceY = y + (compact ? 116 : Math.min(158, Math.round(h * 0.62)));
    setFont(ctx, "800", hs, HEAD_FONT);
    ctx.fillStyle = accentGradient(ctx, x + 50, y, w - 100, pal);
    ctx.fillText(harga, x + 50, priceY);

    const periode = `Berlaku: ${data.periode || "Periode Terbatas"}`;
    const ps = fitFont(ctx, periode, w - 100, compact ? 24 : 28, 17, "600", BODY_FONT);
    setFont(ctx, "600", ps, BODY_FONT);
    ctx.fillStyle = pal.muted;
    const periodeY = Math.min(
      y + h - (compact ? 10 : 18),
      Math.max(y + h - (compact ? 24 : 48), priceY + Math.round(hs * 0.35) + 30)
    );
    ctx.fillText(periode, x + 50, periodeY);
  }

  // Kartu harga khusus Story: hierarki lebih rapi (mata uang kecil, angka
  // dominan, periode di baris sendiri) dan tidak pernah menabrak teks.
  function drawPriceCardStory(ctx, data, pal, x, y, w, h, compact) {
    const f = Math.max(0.86, Math.min(1.08, h / 230));
    const pad = 44;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    roundRectPath(ctx, x, y, w, h, 28);
    ctx.fillStyle = pal.cardBg;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    roundRectPath(ctx, x, y, w, h, 28);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 34, y + 3);
    ctx.lineTo(x + w - 34, y + 3);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = "left";
    ctx.fillStyle = pal.accent;
    setFont(ctx, "700", Math.round(22 * f), BODY_FONT);
    ctx.fillText("PENAWARAN TERBAIK", x + pad, y + Math.round(46 * f));

    const mentah = String(data.harga || "").trim() || "Hubungi Kami";
    const m = mentah.match(/^([A-Za-z$€£¥]{1,3})\s*(\d[\d.,]*.*)$/);
    const mata = m ? m[1] : "";
    const angka = m ? m[2] : mentah;
    const numSize = fitFont(ctx, angka, w - pad * 2 - (mata ? 60 : 0), Math.round((compact ? 64 : 76) * f), 34, "800", HEAD_FONT);
    const per = String(data.periode || "").trim();
    const priceBase = y + Math.round(h * (per ? 0.56 : 0.62));
    let hx = x + pad;
    if (mata) {
      setFont(ctx, "700", Math.round(numSize * 0.36), BODY_FONT);
      const mataW = ctx.measureText(mata).width;
      ctx.fillStyle = pal.accent;
      ctx.fillText(mata, hx, priceBase - numSize * 0.34);
      hx += mataW + 10;
    }
    ctx.fillStyle = pal.accent;
    setFont(ctx, "800", numSize, HEAD_FONT);
    ctx.fillText(angka, hx, priceBase);

    if (per) {
      const divY = priceBase + Math.round(20 * f);
      const dg = ctx.createLinearGradient(x + pad, divY, x + w - pad, divY);
      dg.addColorStop(0, hexAlpha(pal.accent, "00"));
      dg.addColorStop(0.5, hexAlpha(pal.accent, "8C"));
      dg.addColorStop(1, hexAlpha(pal.accent2 || pal.accent, "00"));
      ctx.fillStyle = dg;
      ctx.fillRect(x + pad, divY, w - pad * 2, 2);
      setFont(ctx, "600", Math.round(24 * f), BODY_FONT);
      ctx.fillStyle = pal.muted;
      ctx.fillText("Berlaku: " + per, x + pad, divY + Math.round(30 * f));
    }
    ctx.textAlign = "left";
  }

  function ctaText(data) {
    const custom = String((data && (data.cta || (data.brandKit && data.brandKit.cta))) || "").trim();
    if (custom) return custom.toUpperCase();
    return "DAFTAR / INFO LEBIH LANJUT →";
  }

  function drawCTA(ctx, pal, x, y, w, label, data) {
    fillRoundRect(ctx, x, y, w, 78, 39, accentGradient(ctx, x, y, w, pal));
    const text = label || ctaText(data);
    const size = fitFont(ctx, text, w - 60, 30, 19, "800", BODY_FONT);
    setFont(ctx, "800", size, BODY_FONT);
    ctx.fillStyle = pal.onAccent;
    ctx.textAlign = "left";
    ctx.fillText(text, x + 38, y + 51);
  }

  // Footer poster hanya berisi nama brand (bila ada) — metadata internal
  // seperti tanggal penjadwalan tidak pernah dicetak ke artwork.
  function footerText(data) {
    return String((data && data.brand) || "").trim().toUpperCase();
  }

  function drawFooter(ctx, data, pal, x, y, align) {
    const text = footerText(data);
    if (!text) return;
    setFont(ctx, "600", 22, BODY_FONT);
    ctx.fillStyle = pal.muted;
    ctx.textAlign = align || "left";
    ctx.fillText(text, x, y);
    ctx.textAlign = "left";
  }

  function audienceText(data) {
    return String((data && data.audiens) || "").trim() || "kebutuhan digital Anda";
  }

  function titleAndAudience(ctx, data, pal, x, y, maxW, titleSize, titleMin, audSize) {
    const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", x, y, maxW, {
      size: titleSize, minSize: titleMin, weight: "800", color: pal.text, family: HEAD_FONT, lineHeight: 1.2, maxLines: 3
    });
    return drawTextBlock(ctx, `${audienceText(data)}`, x, afterTitle + 34, maxW, {
      size: audSize, minSize: 21, weight: "500", color: pal.sub, family: BODY_FONT, lineHeight: 1.35, maxLines: 3
    });
  }

  /* ---------------- Paket harga (multi-paket) ---------------- */

  function isPaketMode(data) {
    return !!(data && data.templatePoster === "paket-harga");
  }

  // Perlakuan khusus Telkom hanya aktif bila preset Indibiz diterapkan
  // (data.paketTema === "indibiz"); engine selebihnya generik untuk semua brand.
  function isTemaIndibiz(data) {
    return !!(data && data.paketTema === "indibiz");
  }

  // Latar Paket Harga: gradasi tema, atau latar AI (mode teks + gambar) yang
  // ditimpa gradasi agar seluruh teks dan kartu paket tetap terbaca.
  function drawPaketBackdrop(ctx, data, pal, w, h) {
    const bw = w || W;
    const bh = h || H;
    if (data && data.aiBackgroundSource && drawPhotoCover(ctx, data.aiBackgroundSource, 0, 0, bw, bh, null, 0.45)) {
      ctx.save();
      ctx.globalAlpha = 0.8;
      gradientBg(ctx, pal, false, bw, bh);
      ctx.restore();
      return true;
    }
    gradientBg(ctx, pal, false, bw, bh);
    return false;
  }

  function normalizePeriodePoster(raw) {
    const teks = String(raw || "").trim();
    if (!teks) return "";
    return teks.startsWith("/") ? teks : "/" + teks.replace(/^\//, "");
  }

  // Normalisasi daftar paket dari app.js (objek) maupun data tersimpan lama
  // (string "50 Mbps | 320.000 | catatan") menjadi bentuk gambar yang seragam.
  function normalizePaket(data) {
    const raw = (data && (data.paketHarga || data.pakets)) || [];
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => {
        let o = item && typeof item === "object" ? item : null;
        if (!o && typeof item === "string") {
          const parts = item.split("|").map((s) => s.trim());
          o = { kecepatan: parts[0] || "", harga: parts[1] || "", catatan: parts.slice(2).join(" | ") };
        }
        if (!o) return null;
        let nilai = String(o.nilai || o.kecepatan || o.speed || "").trim();
        let satuan = String(o.satuan || "").trim();
        const m = nilai.match(/^(.*?)\s*(\d+(?:[.,]\d+)?)\s*([A-Za-z][A-Za-z0-9 /-]*)?$/i);
        if (m && m[2]) {
          if (!satuan && m[3]) satuan = (m[3] || "").trim();
          nilai = m[2];
          if (!o.label && m[1]) o = Object.assign({}, o, { label: m[1] });
        }
        // Harga, mata uang, dan periode adalah data per paket — bukan konstanta
        // "/bulan". Sufiks lama pada teks harga ("45.000/pcs") tetap diterima;
        // paket internet lama tanpa periode disimpulkan "/bulan" dari satuan.
        let hargaMentah = String(o.harga || "").trim();
        let periode = normalizePeriodePoster(o.periode);
        let mataUang = String(o.mataUang || "").trim();
        if (!periode) {
          const suf = hargaMentah.match(/\s*(?:\/|per\s+)([A-Za-z][A-Za-z0-9_-]*)\s*$/i);
          if (suf && /\d/.test(hargaMentah)) {
            periode = "/" + suf[1];
            hargaMentah = hargaMentah.slice(0, suf.index).trim();
          }
        }
        if (!mataUang) {
          const pre = hargaMentah.match(/^([A-Za-z$]{1,3})\s*(?=\d)/);
          if (pre) {
            mataUang = pre[1];
            hargaMentah = hargaMentah.slice(pre[0].length).trim();
          } else {
            mataUang = "Rp";
          }
        }
        const harga = hargaMentah.replace(/\s+/g, " ");
        if (!periode && /^(mbps|gbps|kbps)$/i.test(satuan)) periode = "/bulan";
        const catatanRaw = Array.isArray(o.catatan) ? o.catatan.join("\n") : String(o.catatan || "");
        const catatanLines = catatanRaw
          .split(/\n|•/)
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          label: String(o.label || "Paket").trim(),
          nilai,
          kecepatan: nilai,
          satuan,
          harga,
          mataUang,
          periode,
          catatanLines
        };
      })
      .filter((p) => p && (p.nilai || p.harga));
  }

  function normalizeKetentuan(data) {
    const raw = data && (data.ketentuan != null ? data.ketentuan : data.ketentuanItems);
    if (Array.isArray(raw)) return raw.map((s) => String(s || "").trim()).filter(Boolean);
    return String(raw || "")
      .split("\n")
      .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
      .filter(Boolean);
  }

  // Rencana komposisi Story 9:16 Paket Harga: maksimal 4 kartu bertumpuk;
  // bila Ketentuan ikut tampil, 3 kartu agar semuanya tetap terbaca.
  // Sisa paket dilaporkan sebagai `extra` untuk baris "+N paket lainnya".
  function storyPaketPlan(data) {
    const list = normalizePaket(data);
    const ketentuan = normalizeKetentuan(data);
    const limit = ketentuan.length && list.length > 3 ? 3 : 4;
    const shown = list.slice(0, limit);
    return {
      total: list.length,
      shown,
      extra: Math.max(0, list.length - shown.length),
      ketentuan
    };
  }

  function hexAlpha(hex, alpha) {
    return /^#[0-9a-fA-F]{6}$/.test(String(hex || "")) ? hex + alpha : "rgba(0, 144, 218, 0.35)";
  }

  function drawPaketCard(ctx, paket, pal, x, y, w, h) {
    ctx.save();
    ctx.shadowColor = "rgba(7, 41, 61, 0.18)";
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    roundRectPath(ctx, x, y, w, h, 20);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, x, y, w, h, 20);
    ctx.stroke();
    ctx.restore();

    const f = Math.max(0.78, Math.min(1.05, h / 262));
    const headH = Math.round(46 * f);
    // Header kartu: gradasi biru -> toska, hanya sudut atas.
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 20);
    ctx.clip();
    const hg = ctx.createLinearGradient(x, y, x + w, y);
    hg.addColorStop(0, pal.accent);
    hg.addColorStop(1, pal.accent2);
    ctx.fillStyle = hg;
    ctx.fillRect(x, y, w, headH);
    ctx.restore();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    const labelSize = fitFont(ctx, paket.label.toUpperCase(), w - 24, Math.round(24 * f), 14, "700", BODY_FONT);
    setFont(ctx, "700", labelSize, BODY_FONT);
    ctx.fillText(paket.label.toUpperCase(), x + w / 2, y + headH / 2 + labelSize * 0.36);

    // Nilai utama besar + satuan, digambar sebagai satu kelompok terpusat.
    // Nilai bersifat bebas (angka+satuan, teks seperti "Reguler", atau kosong
    // bila paket hanya berupa nama + harga); ukurannya di-fit ke lebar kartu.
    const nilaiTeks = String(paket.nilai || paket.kecepatan || "").trim();
    const satuanTeks = String(paket.satuan || "").trim();
    let hargaBase;
    if (nilaiTeks) {
      const numSize = fitFont(ctx, nilaiTeks, w - 40, Math.round(58 * f), 24, "800", HEAD_FONT);
      setFont(ctx, "800", numSize, HEAD_FONT);
      const numW = ctx.measureText(nilaiTeks).width;
      setFont(ctx, "700", Math.round(27 * f), BODY_FONT);
      const satW = satuanTeks ? ctx.measureText(satuanTeks).width : 0;
      let cursorX = x + (w - (numW + satW + (satW ? 10 : 0))) / 2;
      const speedBase = y + headH + Math.round(60 * f);
      ctx.textAlign = "left";
      ctx.fillStyle = pal.text;
      setFont(ctx, "800", numSize, HEAD_FONT);
      ctx.fillText(nilaiTeks, cursorX, speedBase);
      if (satW) {
        cursorX += numW + 10;
        ctx.fillStyle = pal.accent;
        setFont(ctx, "700", Math.round(27 * f), BODY_FONT);
        ctx.fillText(satuanTeks, cursorX, speedBase);
      }
      hargaBase = speedBase + Math.round(42 * f);
    } else {
      hargaBase = y + headH + Math.round(86 * f);
    }

    // Harga: mata uang kecil + angka besar + periode per paket (boleh kosong).
    const rpText = String(paket.mataUang || "Rp").trim() || "Rp";
    const perText = String(paket.periode || "").trim();
    setFont(ctx, "700", Math.round(22 * f), BODY_FONT);
    const rpW = ctx.measureText(rpText).width;
    setFont(ctx, "600", Math.round(19 * f), BODY_FONT);
    const perW = perText ? ctx.measureText(perText).width : 0;
    const hargaSize = fitFont(
      ctx,
      paket.harga || "Hubungi Kami",
      Math.max(60, w - 40 - rpW - perW - 10),
      Math.round(42 * f),
      22,
      "800",
      HEAD_FONT
    );
    setFont(ctx, "800", hargaSize, HEAD_FONT);
    const hargaW = ctx.measureText(paket.harga || "Hubungi Kami").width;
    let hx = x + (w - (rpW + hargaW + perW + (perText ? 10 : 5))) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = pal.accent;
    setFont(ctx, "700", Math.round(22 * f), BODY_FONT);
    ctx.fillText(rpText, hx, hargaBase - hargaSize * 0.42);
    hx += rpW + 5;
    ctx.fillStyle = pal.accent;
    setFont(ctx, "800", hargaSize, HEAD_FONT);
    ctx.fillText(paket.harga || "Hubungi Kami", hx, hargaBase);
    if (perText) {
      hx += hargaW + 5;
      ctx.fillStyle = pal.muted;
      setFont(ctx, "600", Math.round(19 * f), BODY_FONT);
      ctx.fillText(perText, hx, hargaBase);
    }

    const divY = hargaBase + Math.round(16 * f);
    const dg = ctx.createLinearGradient(x + 18, divY, x + w - 18, divY);
    dg.addColorStop(0, hexAlpha(pal.accent, "00"));
    dg.addColorStop(0.5, hexAlpha(pal.accent, "8C"));
    dg.addColorStop(1, hexAlpha(pal.accent2, "00"));
    ctx.fillStyle = dg;
    ctx.fillRect(x + 18, divY, w - 36, 2.5);

    // Catatan per paket sebagai poin-poin kecil. Ritme kartu dibuat rapat
    // agar dua poin catatan muat dalam tinggi kartu baris ganda (262-268px).
    let cy = divY + Math.round(24 * f);
    const noteSize = Math.max(15, Math.round(17 * f));
    paket.catatanLines.slice(0, 3).forEach((line) => {
      if (cy > y + h - 10) return;
      cy = drawTextBlock(ctx, "• " + line, x + 14, cy, w - 26, {
        size: noteSize, minSize: 13, weight: "500", color: pal.sub, family: BODY_FONT, lineHeight: 1.22, maxLines: 2, align: "left"
      }) + Math.round(4 * f);
    });
    ctx.textAlign = "left";
  }

  // Kartu paket versi Story 9:16: harga menjadi elemen paling dominan,
  // label dan kecepatan kecil di atasnya, catatan hanya bila ada isi.
  function drawPaketCardStory(ctx, paket, pal, x, y, w, h) {
    const f = Math.max(0.8, Math.min(1.12, h / 200));
    ctx.save();
    ctx.shadowColor = "rgba(7, 41, 61, 0.2)";
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 12;
    roundRectPath(ctx, x, y, w, h, 26);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, x, y, w, h, 26);
    ctx.stroke();
    ctx.restore();

    // Tepi kiri beraksen sebagai penanda paket.
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 26);
    ctx.clip();
    const edge = ctx.createLinearGradient(x, y, x, y + h);
    edge.addColorStop(0, pal.accent);
    edge.addColorStop(1, pal.accent2);
    ctx.fillStyle = edge;
    ctx.fillRect(x, y, 10, h);
    ctx.restore();

    const pad = 28;
    const labelSize = Math.round(19 * f);
    const label = String(paket.label || "Paket").toUpperCase();
    setFont(ctx, "700", labelSize, BODY_FONT);
    const labelW = Math.max(120, Math.min(w - pad * 2 - 190, ctx.measureText(label).width + 36));
    fillRoundRect(ctx, x + pad, y + 18, labelW, Math.round(32 * f), 16, pal.accent);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    setFont(ctx, "700", labelSize, BODY_FONT);
    ctx.fillText(label, x + pad + 18, y + 18 + Math.round(22 * f));

    const nilaiTeks = String(paket.nilai || paket.kecepatan || "").trim();
    const satuanTeks = String(paket.satuan || "").trim();
    if (nilaiTeks || satuanTeks) {
      const numSize = Math.round(30 * f);
      const unitSize = Math.round(20 * f);
      setFont(ctx, "800", numSize, HEAD_FONT);
      const numW = ctx.measureText(nilaiTeks).width;
      setFont(ctx, "700", unitSize, BODY_FONT);
      const unitW = satuanTeks ? ctx.measureText(satuanTeks).width : 0;
      let sx = x + w - pad - (numW + (unitW ? 8 + unitW : 0));
      const speedBase = y + 18 + Math.round(24 * f);
      ctx.fillStyle = pal.text;
      setFont(ctx, "800", numSize, HEAD_FONT);
      ctx.fillText(nilaiTeks, sx, speedBase);
      if (unitW) {
        sx += numW + 8;
        ctx.fillStyle = pal.accent;
        setFont(ctx, "700", unitSize, BODY_FONT);
        ctx.fillText(satuanTeks, sx, speedBase);
      }
    }

    const rp = String(paket.mataUang || "Rp").trim() || "Rp";
    const per = String(paket.periode || "").trim();
    const hargaTeks = String(paket.harga || "").trim() || "Hubungi Kami";
    const priceBase = y + Math.round(h * (paket.catatanLines.length ? 0.62 : 0.68));
    setFont(ctx, "700", Math.round(24 * f), BODY_FONT);
    const rpW = ctx.measureText(rp).width;
    setFont(ctx, "600", Math.round(20 * f), BODY_FONT);
    const perW = per ? ctx.measureText(per).width : 0;
    const priceSize = fitFont(ctx, hargaTeks, w - pad * 2 - rpW - perW - 30, Math.round(72 * f), 40, "800", HEAD_FONT);
    setFont(ctx, "800", priceSize, HEAD_FONT);
    const hargaW = ctx.measureText(hargaTeks).width;
    let hx = x + pad;
    ctx.fillStyle = pal.accent;
    setFont(ctx, "700", Math.round(24 * f), BODY_FONT);
    ctx.fillText(rp, hx, priceBase - priceSize * 0.38);
    hx += rpW + 8;
    ctx.fillStyle = pal.accent;
    setFont(ctx, "800", priceSize, HEAD_FONT);
    ctx.fillText(hargaTeks, hx, priceBase);
    if (per) {
      hx += hargaW + 8;
      ctx.fillStyle = pal.muted;
      setFont(ctx, "600", Math.round(20 * f), BODY_FONT);
      ctx.fillText(per, hx, priceBase);
    }

    const notes = paket.catatanLines || [];
    if (notes.length) {
      const divY = priceBase + Math.round(18 * f);
      const dg = ctx.createLinearGradient(x + pad, divY, x + w - pad, divY);
      dg.addColorStop(0, hexAlpha(pal.accent, "00"));
      dg.addColorStop(0.5, hexAlpha(pal.accent, "8C"));
      dg.addColorStop(1, hexAlpha(pal.accent2, "00"));
      ctx.fillStyle = dg;
      ctx.fillRect(x + pad, divY, w - pad * 2, 2);
      const noteSize = Math.max(15, Math.round(17 * f));
      let cy = divY + Math.round(22 * f);
      notes.slice(0, 2).forEach((line) => {
        if (cy > y + h - 12) return;
        cy = drawTextBlock(ctx, "• " + line, x + pad, cy, w - pad * 2 - 8, {
          size: noteSize, minSize: 13, weight: "500", color: pal.sub, family: BODY_FONT, lineHeight: 1.2, maxLines: 1, align: "left"
        }) + 4;
      });
    }
    ctx.textAlign = "left";
  }

  function drawKetentuanBlock(ctx, data, pal, x, y, w, h) {
    const items = normalizeKetentuan(data);
    if (!items.length) return;
    ctx.textAlign = "left";
    ctx.fillStyle = pal.text;
    setFont(ctx, "800", 28, HEAD_FONT);
    ctx.fillText("Ketentuan:", x, y + 28);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x, y + 38, 64, 4);
    // Blok selebar penuh memakai dua kolom agar semua poin muat vertikal;
    // blok sempit di samping grid tetap satu kolom seperti flyer acuan.
    const ketCols = w >= 700 ? 2 : 1;
    const colGap = 28;
    const colW = (w - (ketCols - 1) * colGap) / ketCols;
    const perCol = Math.max(1, Math.ceil(items.length / ketCols));
    let endY = y + 48;
    for (let c = 0; c < ketCols; c++) {
      const colX = x + c * (colW + colGap);
      let cy = y + 48;
      items.slice(c * perCol, (c + 1) * perCol).forEach((item, j) => {
        const i = c * perCol + j;
        if (cy > y + h - 22) return;
        setFont(ctx, "700", 20, BODY_FONT);
        ctx.fillStyle = pal.accent;
        ctx.fillText(String(i + 1) + ".", colX, cy + 19);
        cy = drawTextBlock(ctx, item, colX + 34, cy + 19, colW - 40, {
          size: 20, minSize: 16, weight: "500", color: pal.sub, family: BODY_FONT, lineHeight: 1.28, maxLines: 3, align: "left"
        }) + 9;
      });
      endY = Math.max(endY, cy);
    }
    ctx.textAlign = "left";
    return endY;
  }

  function drawHubungiBox(ctx, data, pal, x, y, w, h) {
    ctx.save();
    ctx.shadowColor = "rgba(7, 41, 61, 0.14)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, x, y, w, h, 18);
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    roundRectPath(ctx, x, y, w, h, 18);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = pal.text;
    setFont(ctx, "800", 29, HEAD_FONT);
    ctx.textAlign = "left";
    ctx.fillText("Hubungi Kami:", x + 24, y + 42);
    const kontak = String((data && (data.kontak || (data.brandKit && data.brandKit.kontak))) || "").trim();
    if (kontak) {
      drawTextBlock(ctx, kontak, x + 24, y + 80, w - 48, {
        size: 25, minSize: 18, weight: "700", color: pal.accent, family: BODY_FONT, lineHeight: 1.3, maxLines: 2, align: "left"
      });
    }
    ctx.textAlign = "left";
  }

  /* ---------------- Layouts ---------------- */

  // Tiga komposisi AI Visual: teks bawah (default), atas, dan kiri. Latar AI
  // sama, tetapi posisi blok teks/scrim berbeda agar hasil tidak monoton.
  function drawAiVisual(ctx, data, pal, posisi) {
    const bg = data.aiBackgroundSource || data.photoSource;
    if (!(bg && drawPhotoCover(ctx, bg, 0, 0, W, H))) {
      gradientBg(ctx, pal, false);
      decorCircles(ctx, pal);
    }
    const topScrim = ctx.createLinearGradient(0, 0, 0, 620);
    topScrim.addColorStop(0, posisi === "atas" ? "rgba(0,0,0,0.82)" : "rgba(0,0,0,0.62)");
    topScrim.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, W, 620);
    const bottomScrim = ctx.createLinearGradient(0, 650, 0, H);
    bottomScrim.addColorStop(0, "rgba(0,0,0,0)");
    bottomScrim.addColorStop(1, posisi === "bawah" ? "rgba(0,0,0,0.78)" : "rgba(0,0,0,0.55)");
    ctx.fillStyle = bottomScrim;
    ctx.fillRect(0, 650, W, H - 650);

    const inkPal = Object.assign({}, pal, { text: "#ffffff", sub: "#e5e7eb", muted: "#cbd5e1" });
    drawTopBadges(ctx, data, pal);

    if (posisi === "atas") {
      const after = titleAndAudience(ctx, data, inkPal, 90, 300, 900, 70, 38, 30);
      drawPriceCard(ctx, data, pal, 90, Math.min(after + 34, 520), 900, 220, false);
      drawCTA(ctx, pal, 90, 1060, 560, null, data);
      drawFooter(ctx, data, inkPal, 90, 1228);
      return;
    }
    if (posisi === "kiri") {
      const after = titleAndAudience(ctx, data, inkPal, 90, 420, 560, 60, 34, 28);
      const priceY = Math.min(Math.max(after + 30, 760), 900);
      drawPriceCard(ctx, data, pal, 90, priceY, 560, 220, true);
      drawCTA(ctx, pal, 90, 1120, 520, null, data);
      drawFooter(ctx, data, inkPal, 90, 1250);
      return;
    }
    const after = titleAndAudience(ctx, data, inkPal, 90, 285, 900, 74, 40, 32);
    const priceY = Math.min(Math.max(after + 38, 780), 835);
    drawPriceCard(ctx, data, pal, 90, priceY, 900, 235, false);
    drawCTA(ctx, pal, 90, 1095, 560, null, data);
    drawFooter(ctx, data, inkPal, 90, 1228);
  }

  // Komposisi AI Visual khusus Story 9:16: latar AI penuh setinggi kanvas
  // (bukan versi Feed yang diperbesar), teks tetap digambar kanvas agar akurat.
  // Tiga posisi blok teks dipertahankan seperti versi Feed.
  function drawAiVisualStory(ctx, data, pal, posisi) {
    const SW = RATIOS.story.w;
    const SH = RATIOS.story.h;
    const SAFE_TOP = 150;
    const SAFE_BOTTOM = 420;
    const bg = data.aiBackgroundSource || data.photoSource;
    if (!(bg && drawPhotoCover(ctx, bg, 0, 0, SW, SH, null, 0.45))) {
      gradientBg(ctx, pal, false, SW, SH);
      decorCircles(ctx, pal, SW, SH);
    }
    const topScrim = ctx.createLinearGradient(0, 0, 0, 820);
    topScrim.addColorStop(0, posisi === "atas" ? "rgba(0,0,0,0.82)" : "rgba(0,0,0,0.6)");
    topScrim.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, SW, 820);
    const bottomScrim = ctx.createLinearGradient(0, 900, 0, SH);
    bottomScrim.addColorStop(0, "rgba(0,0,0,0)");
    bottomScrim.addColorStop(1, posisi === "bawah" ? "rgba(0,0,0,0.86)" : "rgba(0,0,0,0.62)");
    ctx.fillStyle = bottomScrim;
    ctx.fillRect(0, 900, SW, SH - 900);

    const inkPal = Object.assign({}, pal, { text: "#ffffff", sub: "#e5e7eb", muted: "#cbd5e1" });
    drawBadge(ctx, data, pal, 90, SAFE_TOP, 460);
    drawPlatformPill(ctx, data, pal, 760, SAFE_TOP, 230);
    const harga = String(data.harga || "").trim();
    const ctaY = SH - SAFE_BOTTOM - 110; // 1390: CTA tetap di atas safe area bawah

    if (posisi === "atas") {
      const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", 90, 300, 900, {
        size: 68, minSize: 38, weight: "800", color: inkPal.text, family: HEAD_FONT, lineHeight: 1.2, maxLines: 2
      });
      const after = drawTextBlock(ctx, `${audienceText(data)}`, 90, afterTitle + 28, 900, {
        size: 30, minSize: 21, weight: "500", color: inkPal.sub, family: BODY_FONT, lineHeight: 1.35, maxLines: 2
      });
      if (harga) drawPriceCardStory(ctx, data, pal, 90, Math.min(after + 30, 560), 900, 230, false);
      drawCTA(ctx, pal, 90, ctaY, 560, null, data);
      return;
    }
    if (posisi === "kiri") {
      const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", 90, 470, 620, {
        size: 60, minSize: 34, weight: "800", color: inkPal.text, family: HEAD_FONT, lineHeight: 1.2, maxLines: 3
      });
      const after = drawTextBlock(ctx, `${audienceText(data)}`, 90, afterTitle + 26, 620, {
        size: 28, minSize: 20, weight: "500", color: inkPal.sub, family: BODY_FONT, lineHeight: 1.35, maxLines: 3
      });
      if (harga) drawPriceCardStory(ctx, data, pal, 90, Math.min(Math.max(after + 28, 760), 980), 560, 230, true);
      drawCTA(ctx, pal, 90, ctaY, 520, null, data);
      return;
    }
    const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", 90, 860, 900, {
      size: 64, minSize: 36, weight: "800", color: inkPal.text, family: HEAD_FONT, lineHeight: 1.2, maxLines: 2
    });
    const after = drawTextBlock(ctx, `${audienceText(data)}`, 90, afterTitle + 28, 900, {
      size: 30, minSize: 21, weight: "500", color: inkPal.sub, family: BODY_FONT, lineHeight: 1.35, maxLines: 2
    });
    if (harga) drawPriceCardStory(ctx, data, pal, 90, Math.min(after + 26, 1140), 900, 210, false);
    drawCTA(ctx, pal, 90, ctaY, 560, null, data);
  }

  // AI Penuh versi Story: latar AI menutup seluruh 1080x1920 tanpa letterbox.
  function drawAiPenuhStory(ctx, data, pal) {
    const SW = RATIOS.story.w;
    const SH = RATIOS.story.h;
    const bg = data.aiBackgroundSource || data.photoSource;
    if (bg && drawPhotoCover(ctx, bg, 0, 0, SW, SH, null, 0.45)) return;
    gradientBg(ctx, pal, false, SW, SH);
    decorCircles(ctx, pal, SW, SH);
    drawBadge(ctx, data, pal, 90, 150, 460);
    drawPlatformPill(ctx, data, pal, 760, 150, 230);
    titleAndAudience(ctx, data, pal, 90, 320, 900, 74, 40, 32);
  }

  const LAYOUT_FNS = {
    hero(ctx, data, pal) {
      gradientBg(ctx, pal, false);
      decorCircles(ctx, pal);
      drawTopBadges(ctx, data, pal);
      ctx.fillStyle = accentGradient(ctx, 90, 232, 84, pal);
      ctx.fillRect(90, 232, 84, 9);
      const after = titleAndAudience(ctx, data, pal, 90, 285, 900, 78, 42, 32);
      let boxY = Math.max(640, after + 28);
      if (boxY > 720) boxY = 720;
      drawPriceCard(ctx, data, pal, 90, boxY, 900, 270, false);
      drawCTA(ctx, pal, 90, 1025, 520, null, data);
      drawFooter(ctx, data, pal, 90, 1225);
    },

    "harga-besar"(ctx, data, pal) {
      gradientBg(ctx, pal, false);
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(W / 2, 430, 340, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Teks raksasa ber-outline di latar (watermark kata kunci promo).
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2;
      setFont(ctx, "800", 168, HEAD_FONT);
      ctx.textAlign = "center";
      ctx.strokeText((data.brand || data.platform || "PROMO").toUpperCase(), W / 2, 1248);
      ctx.restore();
      drawTopBadges(ctx, data, pal);
      const harga = String(data.harga || "Hubungi Kami");
      const hs = fitFont(ctx, harga, 900, 98, 40, "800", HEAD_FONT);
      setFont(ctx, "800", hs, HEAD_FONT);
      ctx.fillStyle = accentGradient(ctx, 90, 452, 900, pal);
      ctx.textAlign = "center";
      ctx.fillText(harga, W / 2, 452);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(W / 2 - 90, 492, 180, 6);
      ctx.textAlign = "left";
      const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", W / 2, 600, 900, {
        size: 56, minSize: 34, weight: "800", color: pal.text, family: HEAD_FONT, lineHeight: 1.2, maxLines: 3, align: "center"
      });
      const afterAud = drawTextBlock(ctx, `${audienceText(data)}`, W / 2, afterTitle + 30, 820, {
        size: 30, minSize: 21, weight: "500", color: pal.sub, family: BODY_FONT, lineHeight: 1.35, maxLines: 2, align: "center"
      });
      setFont(ctx, "600", 27, BODY_FONT);
      ctx.fillStyle = pal.muted;
      ctx.textAlign = "center";
      ctx.fillText(`Berlaku: ${data.periode || "Periode Terbatas"}`, W / 2, Math.min(afterAud + 58, 1010));
      ctx.textAlign = "left";
      drawCTA(ctx, pal, (W - 560) / 2, 1065, 560, null, data);
      drawFooter(ctx, data, pal, W / 2, 1225, "center");
    },

    split(ctx, data, pal) {
      gradientBg(ctx, pal, false);
      const panelX = 625;
      if (data.photoSource && drawPhotoCover(ctx, data.photoSource, panelX, 0, W - panelX, H)) {
        ctx.fillStyle = pal.accent;
        ctx.fillRect(panelX - 6, 0, 6, H);
        // Chip kaca melayang di atas foto.
        fillRoundRect(ctx, 660, 1085, 380, 148, 24, "rgba(0, 0, 0, 0.48)");
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        roundRectPath(ctx, 660, 1085, 380, 148, 24);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = pal.accent;
        setFont(ctx, "bold", 22, BODY_FONT);
        ctx.textAlign = "left";
        ctx.fillText("HARGA", 700, 1132);
        const chipHarga = String(data.harga || "Hubungi Kami");
        const cs = fitFont(ctx, chipHarga, 300, 42, 22, "800", HEAD_FONT);
        setFont(ctx, "800", cs, HEAD_FONT);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(chipHarga, 700, 1188);
      } else {
        const grad = ctx.createLinearGradient(panelX, 0, W, H);
        grad.addColorStop(0, pal.accent);
        grad.addColorStop(1, pal.bgBottom);
        ctx.fillStyle = grad;
        ctx.fillRect(panelX, 0, W - panelX, H);
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = pal.onAccent;
        ctx.beginPath();
        ctx.arc(W - 90, 1160, 240, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawBadge(ctx, data, pal, 80, 100, 400);
      const after = titleAndAudience(ctx, data, pal, 80, 255, 480, 56, 32, 28);
      let boxY = after + 30;
      if (boxY > 790) boxY = 790;
      drawPriceCard(ctx, data, pal, 80, boxY, 480, 240, true);
      drawCTA(ctx, pal, 80, 1065, 430, null, data);
      drawFooter(ctx, data, pal, 80, 1225);
    },

    "foto-penuh"(ctx, data, pal) {
      if (!(data.photoSource && drawPhotoCover(ctx, data.photoSource, 0, 0, W, H))) {
        gradientBg(ctx, pal, false);
        decorCircles(ctx, pal);
      }
      const scrim = ctx.createLinearGradient(0, 430, 0, H);
      scrim.addColorStop(0, "rgba(0, 0, 0, 0)");
      scrim.addColorStop(1, "rgba(0, 0, 0, 0.86)");
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 430, W, H - 430);

      // Badge + pill dengan latar gelap agar terbaca di atas foto apa pun.
      fillRoundRect(ctx, 90, 100, 460, 56, 28, pal.badgeBg);
      const bl = badgeLabel(data, pal);
      const bs = fitFont(ctx, bl, 408, 24, 14, "bold", BODY_FONT);
      setFont(ctx, "bold", bs, BODY_FONT);
      ctx.fillStyle = pal.badgeText;
      ctx.textAlign = "left";
      ctx.fillText(bl, 122, 137);
      fillRoundRect(ctx, 760, 100, 230, 56, 28, "rgba(0, 0, 0, 0.5)");
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(String(data.platform || "INSTAGRAM").toUpperCase(), 875, 137);
      ctx.textAlign = "left";

      const white = "#ffffff";
      const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", 90, 845, 900, {
        size: 64, minSize: 36, weight: "800", color: white, family: HEAD_FONT, lineHeight: 1.18, maxLines: 2
      });
      const afterAud = drawTextBlock(ctx, `${audienceText(data)}`, 90, afterTitle + 26, 880, {
        size: 30, minSize: 21, weight: "500", color: "#e5e5e5", family: BODY_FONT, lineHeight: 1.32, maxLines: 2
      });
      const pillY = Math.min(afterAud + 34, 1120);
      const harga = String(data.harga || "Hubungi Kami");
      const hs = fitFont(ctx, harga, 620, 40, 24, "800", HEAD_FONT);
      const pillW = Math.min(760, ctx.measureText(harga).width + 72);
      // Pil kaca gelap di atas foto, tepi terang tipis.
      fillRoundRect(ctx, 90, pillY, pillW, 76, 38, "rgba(0, 0, 0, 0.48)");
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      roundRectPath(ctx, 90, pillY, pillW, 76, 38);
      ctx.stroke();
      ctx.restore();
      setFont(ctx, "800", hs, HEAD_FONT);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(harga, 126, pillY + 52);
      setFont(ctx, "600", 25, BODY_FONT);
      ctx.fillStyle = "#e5e5e5";
      ctx.fillText(`Berlaku: ${data.periode || "Periode Terbatas"}`, 90, pillY + 124);
      if (pillY < 1060) drawCTA(ctx, pal, 560, pillY + 16, 430, null, data);
    },

    "foto-atas"(ctx, data, pal) {
      ctx.fillStyle = pal.bgBottom;
      ctx.fillRect(0, 0, W, H);
      if (!(data.photoSource && drawPhotoCover(ctx, data.photoSource, 0, 0, W, 560, null, 0.35))) {
        gradientBg(ctx, pal, false);
        ctx.fillStyle = pal.bgBottom;
        ctx.fillRect(0, 560, W, H - 560);
        decorCircles(ctx, pal);
      }
      const gradFade = ctx.createLinearGradient(0, 380, 0, 560);
      gradFade.addColorStop(0, "rgba(0, 0, 0, 0)");
      gradFade.addColorStop(1, pal.bgBottom);
      ctx.fillStyle = gradFade;
      ctx.fillRect(0, 380, W, 180);
      // Chip kaca “berlaku” melayang di pertemuan foto dan teks.
      fillRoundRect(ctx, 618, 462, 372, 116, 24, "rgba(0, 0, 0, 0.48)");
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      roundRectPath(ctx, 618, 462, 372, 116, 24);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = pal.accent;
      setFont(ctx, "bold", 20, BODY_FONT);
      ctx.textAlign = "left";
      ctx.fillText("BERLAKU", 654, 505);
      const chipPeriode = String(data.periode || "Periode Terbatas");
      const cps = fitFont(ctx, chipPeriode, 300, 30, 18, "700", HEAD_FONT);
      setFont(ctx, "700", cps, HEAD_FONT);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(chipPeriode, 654, 548);
      drawPlatformPill(ctx, data, pal, 760, 100, 230);
      drawBadge(ctx, data, pal, 90, 505, 460);
      const after = titleAndAudience(ctx, data, pal, 90, 665, 900, 58, 34, 30);
      let boxY = after + 26;
      if (boxY > 915) boxY = 915;
      drawPriceCard(ctx, data, pal, 90, boxY, 900, 190, true);
      const ctaY = Math.min(boxY + 215, 1130);
      drawCTA(ctx, pal, 90, ctaY, 520, null, data);
      drawFooter(ctx, data, pal, 90, 1245);
    },

    editorial(ctx, data, pal) {
      gradientBg(ctx, pal, false);
      setFont(ctx, "bold", 26, BODY_FONT);
      ctx.fillStyle = pal.sub;
      ctx.textAlign = "left";
      ctx.fillText(badgeLabel(data, pal), 90, 140);
      ctx.textAlign = "right";
      ctx.fillStyle = pal.muted;
      ctx.fillText(String(data.platform || "INSTAGRAM").toUpperCase(), W - 90, 140);
      ctx.textAlign = "left";
      ctx.fillStyle = pal.accent;
      ctx.fillRect(90, 185, 120, 7);
      // Angka raksasa ber-outline di kanan bawah (di luar jalur teks).
      ctx.save();
      ctx.globalAlpha = 0.13;
      ctx.strokeStyle = pal.text;
      ctx.lineWidth = 2;
      setFont(ctx, "800", 185, HEAD_FONT);
      ctx.textAlign = "right";
      ctx.strokeText("01", W - 70, 1115);
      ctx.restore();
      ctx.textAlign = "left";
      const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", 90, 350, 900, {
        size: 74, minSize: 40, weight: "600", color: pal.text, family: HEAD_FONT, lineHeight: 1.12, maxLines: 3
      });
      const afterAud = drawTextBlock(ctx, `${audienceText(data)}`, 90, afterTitle + 36, 860, {
        size: 32, minSize: 22, weight: "400", color: pal.sub, family: BODY_FONT, lineHeight: 1.4, maxLines: 2
      });
      const harga = String(data.harga || "Hubungi Kami");
      const hs = fitFont(ctx, harga, 900, 92, 38, "800", HEAD_FONT);
      setFont(ctx, "800", hs, HEAD_FONT);
      const priceY = Math.min(afterAud + 110, 1030);
      ctx.fillStyle = accentGradient(ctx, 90, priceY, 700, pal);
      ctx.fillText(harga, 90, priceY);
      setFont(ctx, "500", 28, BODY_FONT);
      ctx.fillStyle = pal.muted;
      ctx.fillText(`Berlaku: ${data.periode || "Periode Terbatas"}`, 90, priceY + 52);
      setFont(ctx, "800", 30, BODY_FONT);
      ctx.fillStyle = pal.accent;
      ctx.fillText(ctaText(data), 90, 1180);
      drawFooter(ctx, data, pal, W - 90, 1180, "right");
    },

    kutipan(ctx, data, pal) {
      gradientBg(ctx, pal, false);
      decorCircles(ctx, pal);
      drawBadgeCentered(ctx, data, pal, W / 2, 120);
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = pal.accent;
      ctx.font = "800 300px 'Arial Black', 'Space Grotesk', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("“", W / 2, 470);
      ctx.restore();
      ctx.textAlign = "left";
      const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", W / 2, 560, 860, {
        size: 62, minSize: 36, weight: "800", color: pal.text, family: HEAD_FONT, lineHeight: 1.22, maxLines: 3, align: "center"
      });
      const afterAud = drawTextBlock(ctx, `${audienceText(data)}`, W / 2, afterTitle + 28, 800, {
        size: 30, minSize: 21, weight: "500", color: pal.sub, family: BODY_FONT, lineHeight: 1.35, maxLines: 2, align: "center"
      });
      ctx.fillStyle = pal.accent;
      ctx.fillRect(W / 2 - 60, afterAud + 26, 120, 5);
      const harga = String(data.harga || "Hubungi Kami");
      const hs = fitFont(ctx, harga, 860, 78, 36, "800", HEAD_FONT);
      setFont(ctx, "800", hs, HEAD_FONT);
      const hargaW = ctx.measureText(harga).width;
      ctx.fillStyle = accentGradient(ctx, W / 2 - hargaW / 2, afterAud + 140, hargaW, pal);
      ctx.textAlign = "center";
      ctx.fillText(harga, W / 2, afterAud + 140);
      setFont(ctx, "600", 26, BODY_FONT);
      ctx.fillStyle = pal.muted;
      ctx.fillText(`Berlaku: ${data.periode || "Periode Terbatas"}`, W / 2, afterAud + 190);
      ctx.textAlign = "left";
      drawCTA(ctx, pal, (W - 560) / 2, 1080, 560, null, data);
      drawFooter(ctx, data, pal, W / 2, 1235, "center");
    },

    "kartu-bawah"(ctx, data, pal) {
      gradientBg(ctx, pal, false);
      decorCircles(ctx, pal);
      drawTopBadges(ctx, data, pal);
      if (data.photoSource) {
        // Foto sebagai polaroid miring tipis di kanan atas.
        ctx.save();
        ctx.translate(880, 392);
        ctx.rotate(-0.05);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-118, -178, 236, 374);
        drawPhotoCover(ctx, data.photoSource, -108, -168, 216, 354);
        ctx.restore();
      }
      titleAndAudience(ctx, data, pal, 90, 285, data.photoSource ? 620 : 900, 64, 38, 32);
      // Kartu bawah besar berisi harga + CTA.
      fillRoundRect(ctx, 70, 760, 940, 430, 32, pal.cardBg);
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 4;
      roundRectPath(ctx, 70, 760, 940, 430, 32);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = pal.accent;
      setFont(ctx, "bold", 27, BODY_FONT);
      ctx.fillText("PENAWARAN TERBAIK", 125, 845);
      const harga = String(data.harga || "Hubungi Kami");
      const hs = fitFont(ctx, harga, 830, 84, 36, "800", HEAD_FONT);
      setFont(ctx, "800", hs, HEAD_FONT);
      ctx.fillStyle = accentGradient(ctx, 125, 955, 700, pal);
      ctx.fillText(harga, 125, 955);
      setFont(ctx, "600", 28, BODY_FONT);
      ctx.fillStyle = pal.muted;
      ctx.fillText(`Berlaku: ${data.periode || "Periode Terbatas"}`, 125, 1010);
      drawCTA(ctx, pal, 125, 1055, 520, null, data);
      drawFooter(ctx, data, pal, 90, 1245);
    },

    geometris(ctx, data, pal) {
      gradientBg(ctx, pal, true);
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(1010, 130, 330, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(430, 900);
      ctx.lineTo(760, H);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(975, 150, 215, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(975, 150, 150, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawTopBadges(ctx, data, pal);
      const after = titleAndAudience(ctx, data, pal, 90, 300, 830, 66, 38, 31);
      let boxY = after + 30;
      if (boxY > 730) boxY = 730;
      drawPriceCard(ctx, data, pal, 90, boxY, 780, 260, false);
      drawCTA(ctx, pal, 470, 1065, 520, null, data);
      drawFooter(ctx, data, pal, 90, 1235);
    },

    duotone(ctx, data, pal) {
      drawPhotoDuotone(ctx, data.photoSource, pal);
      const scrim = ctx.createLinearGradient(0, 480, 0, H);
      scrim.addColorStop(0, "rgba(0, 0, 0, 0)");
      scrim.addColorStop(1, "rgba(0, 0, 0, 0.88)");
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 480, W, H - 480);
      drawTopBadges(ctx, data, pal);
      const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", 90, 815, 900, {
        size: 68, minSize: 36, weight: "800", color: "#ffffff", family: HEAD_FONT, lineHeight: 1.14, maxLines: 2
      });
      const afterAud = drawTextBlock(ctx, `${audienceText(data)}`, 90, afterTitle + 24, 860, {
        size: 29, minSize: 21, weight: "500", color: "#e7e5e4", family: BODY_FONT, lineHeight: 1.3, maxLines: 2
      });
      const hargaY = afterAud + 66;
      // Titik aksen + harga besar.
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(108, hargaY - 14, 13, 0, Math.PI * 2);
      ctx.fill();
      const harga = String(data.harga || "Hubungi Kami");
      const hs = fitFont(ctx, harga, 780, 56, 28, "800", HEAD_FONT);
      setFont(ctx, "800", hs, HEAD_FONT);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(harga, 140, hargaY);
      setFont(ctx, "600", 25, BODY_FONT);
      ctx.fillStyle = "#d6d3d1";
      const periodeY = hargaY + 44;
      ctx.fillText(`Berlaku: ${data.periode || "Periode Terbatas"}`, 140, periodeY);
      if (periodeY < 1080) drawCTA(ctx, pal, 90, periodeY + 30, 520, null, data);
    },

    polaroid(ctx, data, pal) {
      gradientBg(ctx, pal, false);
      decorCircles(ctx, pal);
      drawTopBadges(ctx, data, pal);
      // Kartu foto putih sedikit miring di tengah atas, seperti foto cetak.
      ctx.save();
      ctx.translate(W / 2, 512);
      ctx.rotate(-0.035);
      ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
      ctx.shadowBlur = 48;
      ctx.shadowOffsetY = 20;
      ctx.fillStyle = "#fdfcf8";
      roundRectPath(ctx, -330, -320, 660, 640, 14);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      let drew = false;
      if (data.photoSource) {
        drew = drawPhotoCover(ctx, data.photoSource, -292, -282, 584, 500, null, 0.38);
      }
      if (!drew) {
        const g = ctx.createLinearGradient(-292, -282, 292, 218);
        g.addColorStop(0, pal.accent);
        g.addColorStop(1, pal.bgBottom);
        ctx.fillStyle = g;
        ctx.fillRect(-292, -282, 584, 500);
        ctx.fillStyle = pal.onAccent;
        setFont(ctx, "800", 34, HEAD_FONT);
        ctx.textAlign = "center";
        ctx.fillText("FOTO PRODUK", 0, -10);
        ctx.textAlign = "left";
      }
      ctx.fillStyle = "#292524";
      setFont(ctx, "700", 30, BODY_FONT);
      ctx.textAlign = "center";
      ctx.fillText(String(data.brand || data.produk || "").slice(0, 28), 0, 278);
      ctx.textAlign = "left";
      ctx.restore();

      const after = drawTextBlock(ctx, data.produk || "Nama Produk Promo", 90, 905, 900, {
        size: 52, minSize: 32, weight: "800", color: pal.text, family: HEAD_FONT, lineHeight: 1.16, maxLines: 2, align: "center"
      });
      const pillY = Math.min(after + 24, 1068);
      drawCTA(ctx, pal, (W - 560) / 2, pillY, 560, null, data);
      drawFooter(ctx, data, pal, W / 2, 1235, "center");
    },

    brutalis(ctx, data, pal) {
      // Neo-brutalism: kertas terang, tinta hitam, blok warna, bayangan keras.
      ctx.fillStyle = "#f6f1e7";
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#111111";
      for (let gx = 760; gx <= 1020; gx += 52) {
        for (let gy = 70; gy <= 230; gy += 52) {
          ctx.beginPath();
          ctx.arc(gx, gy, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      const ink = "#111111";
      const label = badgeLabel(data, pal);
      const ls = fitFont(ctx, label, 380, 25, 14, "800", BODY_FONT);
      const lw = Math.min(460, ctx.measureText(label).width + 56);
      ctx.fillStyle = ink;
      ctx.fillRect(70, 85, lw, 58);
      setFont(ctx, "800", ls, BODY_FONT);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(label, 98, 124);
      ctx.textAlign = "right";
      ctx.fillStyle = ink;
      const ps2 = fitFont(ctx, String(data.platform || "INSTAGRAM").toUpperCase(), 240, 24, 14, "800", BODY_FONT);
      setFont(ctx, "800", ps2, BODY_FONT);
      ctx.fillText(String(data.platform || "INSTAGRAM").toUpperCase(), W - 70, 124);
      ctx.textAlign = "left";

      const afterTitle = drawTextBlock(ctx, data.produk || "Nama Produk Promo", 70, 330, 940, {
        size: 78, minSize: 40, weight: "800", color: ink, family: HEAD_FONT, lineHeight: 1.06, maxLines: 3
      });
      const afterAud = drawTextBlock(ctx, `${audienceText(data)}`, 70, afterTitle + 32, 880, {
        size: 31, minSize: 21, weight: "500", color: "#44403c", family: BODY_FONT, lineHeight: 1.35, maxLines: 2
      });

      let blockY = afterAud + 44;
      if (blockY > 820) blockY = 820;
      const blockW = 640;
      const blockH = 210;
      ctx.fillStyle = ink;
      ctx.fillRect(70 + 14, blockY + 14, blockW, blockH);
      ctx.fillStyle = accentGradient(ctx, 70, blockY, blockW, pal);
      ctx.fillRect(70, blockY, blockW, blockH);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6;
      ctx.strokeRect(70, blockY, blockW, blockH);
      ctx.fillStyle = pal.onAccent;
      setFont(ctx, "800", 24, BODY_FONT);
      ctx.fillText("HARGA PROMO", 106, blockY + 52);
      const harga = String(data.harga || "Hubungi Kami");
      const hs = fitFont(ctx, harga, blockW - 72, 62, 30, "800", HEAD_FONT);
      setFont(ctx, "800", hs, HEAD_FONT);
      ctx.fillText(harga, 106, blockY + 126);
      setFont(ctx, "600", 25, BODY_FONT);
      ctx.fillText(`Berlaku: ${data.periode || "Periode Terbatas"}`, 106, blockY + 170);

      // Label miring di sisi blok harga.
      ctx.save();
      ctx.translate(860, blockY + 105);
      ctx.rotate(0.16);
      ctx.fillStyle = ink;
      ctx.fillRect(-160, -54, 320, 108);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      setFont(ctx, "800", 26, BODY_FONT);
      ctx.fillText("PROMO", 0, -8);
      setFont(ctx, "600", 21, BODY_FONT);
      ctx.fillText(String(data.periode || "Terbatas"), 0, 28);
      ctx.restore();
      ctx.textAlign = "left";

      ctx.fillStyle = ink;
      ctx.fillRect(84, 1093, 520, 78);
      ctx.fillStyle = accentGradient(ctx, 70, 1079, 520, pal);
      ctx.fillRect(70, 1079, 520, 78);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.strokeRect(70, 1079, 520, 78);
      const cta = ctaText(data);
      const cs = fitFont(ctx, cta, 460, 29, 19, "800", BODY_FONT);
      setFont(ctx, "800", cs, BODY_FONT);
      ctx.fillStyle = pal.onAccent;
      ctx.fillText(cta, 104, 1130);
      setFont(ctx, "500", 23, BODY_FONT);
      ctx.fillStyle = "#57534e";
      ctx.fillText(footerText(data), 70, 1245);
    },

    "paket-harga"(ctx, data, pal) {
      drawPaketBackdrop(ctx, data, pal);
      const margin = 48;
      const contentW = W - margin * 2;

      // Header: tema Indibiz menggambar logo Danantara/Indibiz/Telkom seperti
      // flyer acuan; mode generik menggambar brand pengguna sendiri.
      const temaIndibiz = isTemaIndibiz(data);
      const logoY = 30;
      const logoH = 66;
      if (temaIndibiz) {
        let drewLogo = drawStaticContain(ctx, getStaticAsset("danantara"), margin, logoY, 210, logoH);
        if (!drewLogo) {
          ctx.fillStyle = pal.text;
          ctx.textAlign = "left";
          setFont(ctx, "800", 27, HEAD_FONT);
          ctx.fillText("Danantara", margin, logoY + 30);
          setFont(ctx, "600", 19, BODY_FONT);
          ctx.fillText("Indonesia", margin, logoY + 56);
        }
        drewLogo = drawStaticContain(ctx, getStaticAsset("indibizLogo"), margin + 292, logoY - 4, 400, logoH + 8);
        if (!drewLogo) {
          ctx.fillStyle = pal.accent;
          ctx.textAlign = "center";
          setFont(ctx, "800", 46, HEAD_FONT);
          ctx.fillText("indibiz", W / 2, logoY + 48);
        }
        // Wordmark Telkom digambar ulang sebagai teks+ikon vektor agar tajam
        // di 1080px; crop logo lama dari sumber 564px terlihat pucat/kecil.
        const telkomX = W - margin - 200;
        ctx.textAlign = "left";
        ctx.fillStyle = "#111827";
        setFont(ctx, "800", 30, HEAD_FONT);
        ctx.fillText("Telkom", telkomX, logoY + 32);
        ctx.fillStyle = pal.text;
        setFont(ctx, "600", 17, BODY_FONT);
        ctx.fillText("Indonesia", telkomX + 1, logoY + 56);
        const flameX = telkomX + 160;
        const flameY = logoY + 46;
        const petalColors = ["#f7941d", "#f26522", "#ed1c24", "#f26522", "#f7941d"];
        [-52, -26, 0, 26, 52].forEach((deg, i) => {
          ctx.save();
          ctx.translate(flameX, flameY);
          ctx.rotate((deg * Math.PI) / 180);
          ctx.fillStyle = petalColors[i];
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(9, -17, 0, -34);
          ctx.quadraticCurveTo(-9, -17, 0, 0);
          ctx.fill();
          ctx.restore();
        });
        ctx.textAlign = "left";
      } else {
        const brandTeks = String(data.brand || "").trim();
        const inisial = brandTeks
          ? brandTeks.split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join("").toUpperCase()
          : "?";
        ctx.save();
        const mg = ctx.createLinearGradient(margin, logoY, margin + 56, logoY + 56);
        mg.addColorStop(0, pal.accent);
        mg.addColorStop(1, pal.accent2);
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(margin + 28, logoY + 28, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        setFont(ctx, "800", 25, HEAD_FONT);
        ctx.fillText(inisial, margin + 28, logoY + 37);
        ctx.restore();
        ctx.textAlign = "left";
        ctx.fillStyle = pal.text;
        const brandSize = fitFont(ctx, brandTeks || "Merek Anda", 540, 34, 20, "800", HEAD_FONT);
        setFont(ctx, "800", brandSize, HEAD_FONT);
        ctx.fillText(brandTeks || "Merek Anda", margin + 72, logoY + 37);
        const brandSub = [String(data.kota || "").trim(), String(data.periode || "").trim()].filter(Boolean).join(" · ");
        if (brandSub) {
          ctx.fillStyle = pal.muted;
          setFont(ctx, "600", 19, BODY_FONT);
          ctx.fillText(brandSub, margin + 72, logoY + 63);
        }
      }
      ctx.textAlign = "left";
      ctx.fillStyle = accentGradient(ctx, margin, 112, contentW, pal);
      ctx.fillRect(margin, 110, contentW, 4);

      // Tata letak grid dihitung lebih awal: penempatan visual dan lebar
      // headline bergantung pada apakah Ketentuan berada di samping grid.
      const listPaket = normalizePaket(data);
      const colsPaket = listPaket.length > 4 ? 4 : Math.max(1, listPaket.length || 4);
      const rowsPaket = Math.max(1, Math.ceil(listPaket.length / colsPaket));
      const lastRowCountPaket = listPaket.length ? ((listPaket.length - 1) % colsPaket) + 1 : colsPaket;
      const ketBesidePaket = listPaket.length > colsPaket && colsPaket - lastRowCountPaket >= 2;

      // Visual: tema Indibiz memakai aset 5G 3D; mode generik memakai foto
      // pengguna bila ada, selain itu monogram brand abstrak.
      function drawPaketVisual(box) {
        let drewVisual = false;
        if (temaIndibiz) {
          drewVisual = drawStaticContain(ctx, getStaticAsset("g5"), box.x, box.y, box.w, box.h);
        } else if (data.photoSource) {
          ctx.save();
          roundRectPath(ctx, box.x, box.y, box.w, box.h, 24);
          ctx.clip();
          drewVisual = drawPhotoCover(ctx, data.photoSource, box.x, box.y, box.w, box.h, null, 0.35);
          ctx.restore();
          if (drewVisual) {
            ctx.save();
            ctx.strokeStyle = accentGradient(ctx, box.x, box.y, box.w, pal);
            ctx.lineWidth = 4;
            roundRectPath(ctx, box.x, box.y, box.w, box.h, 24);
            ctx.stroke();
            ctx.restore();
          }
        }
        if (drewVisual) return;
        const ccx = box.x + box.w / 2;
        const ccy = box.y + box.h / 2;
        const R = Math.min(box.w, box.h);
        ctx.save();
        if (temaIndibiz) {
          const baseY = box.y + box.h - 42;
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 13;
          ctx.lineCap = "round";
          [38, 68, 98].forEach((r) => {
            ctx.beginPath();
            ctx.arc(ccx, baseY, r, Math.PI * 1.14, Math.PI * 1.86);
            ctx.stroke();
          });
          ctx.fillStyle = pal.accent2;
          ctx.beginPath();
          ctx.arc(ccx, baseY, 13, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const brandTeks = String(data.brand || "").trim();
          const inisial = brandTeks
            ? brandTeks.split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join("").toUpperCase()
            : "?";
          const glow = ctx.createRadialGradient(ccx, ccy, 10, ccx, ccy, R * 0.55);
          glow.addColorStop(0, pal.accent2);
          glow.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(ccx, ccy, R * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          const mg = ctx.createLinearGradient(ccx - R * 0.32, ccy - R * 0.32, ccx + R * 0.32, ccy + R * 0.32);
          mg.addColorStop(0, pal.accent);
          mg.addColorStop(1, pal.accent2);
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(ccx, ccy, R * 0.32, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          setFont(ctx, "800", Math.round(R * 0.22), HEAD_FONT);
          ctx.fillText(inisial, ccx, ccy + R * 0.08);
          ctx.fillStyle = pal.accent2;
          ctx.beginPath();
          ctx.arc(ccx - R * 0.46, ccy - R * 0.29, R * 0.045, 0, Math.PI * 2);
          ctx.arc(ccx + R * 0.49, ccy + R * 0.22, R * 0.06, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        ctx.textAlign = "left";
      }
      // Bila Ketentuan tidak di samping grid, visual tetap di kanan atas dan
      // digambar sebelum headline; bila di samping, visual digambar besar
      // di kiri bawah setelah posisi grid diketahui (lihat cabang bawah).
      if (!ketBesidePaket) drawPaketVisual({ x: 756, y: 118, w: 278, h: 214 });

      // Headline besar ber-outline putih, terpusat seperti flyer acuan dan
      // diupayakan maksimal 2 baris sebelum ukuran diperkecil.
      const headlineRaw = String(
        data.paketHeadline || data.produk || (temaIndibiz ? "Internet Cepat\nCuan Makin Dahsyat!" : "Daftar Paket Kami")
      ).trim();
      const hlMaxW = ketBesidePaket ? 920 : 700;
      let hlSize = 84;
      let hlLines = [];
      while (hlSize >= 40) {
        ctx.font = `italic 800 ${hlSize}px ${HEAD_FONT}`;
        hlLines = headlineRaw.indexOf("\n") >= 0 ? headlineRaw.split("\n").filter(Boolean) : wrapText(ctx, headlineRaw, hlMaxW);
        if (hlLines.length <= 2 && hlLines.every((l) => ctx.measureText(l).width <= hlMaxW)) break;
        hlSize -= 4;
      }
      let hy = 206;
      hlLines.slice(0, 3).forEach((line) => {
        ctx.save();
        ctx.font = `italic 800 ${hlSize}px ${HEAD_FONT}`;
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
        ctx.lineWidth = 15;
        ctx.textAlign = "center";
        ctx.strokeText(line, W / 2, hy);
        ctx.fillStyle = pal.text;
        ctx.fillText(line, W / 2, hy);
        ctx.restore();
        hy += Math.round(hlSize * 1.1);
      });
      ctx.textAlign = "left";

      const subRaw =
        String(data.paketSubheadline || data.audiens || "").trim() ||
        (temaIndibiz ? "Lancarkan Operasional Bisnis Anda dengan Solusi Internet Premium dari Indibiz!" : "");
      const afterSub = subRaw
        ? drawTextBlock(ctx, subRaw, W / 2, hy + 6, ketBesidePaket ? 880 : 720, {
            size: 31, minSize: 22, weight: "600", color: pal.sub, family: BODY_FONT, lineHeight: 1.35, maxLines: 2, align: "center"
          })
        : hy + 6;

      // Grid kartu paket. Bila baris terakhir menyisakan >= 2 kolom kosong
      // (mis. preset 6 paket: 4 + 2), Ketentuan mengisi kolom kosong itu
      // seperti acuan; selain itu Ketentuan tampil penuh di bawah grid.
      const list = listPaket;
      const gridTop = Math.max(458, afterSub + 20);
      const gap = 16;
      const cols = colsPaket;
      const cardW = (contentW - (cols - 1) * gap) / cols;
      const rows = rowsPaket;
      const lastRowCount = lastRowCountPaket;
      const emptyCols = cols - lastRowCount;
      const ketBeside = ketBesidePaket;
      // Tinggi kartu dihitung dari ruang yang benar-benar tersedia agar
      // grid + ketentuan + kotak kontak tidak saling menumpuk.
      const ketReserve = ketBeside ? 0 : normalizeKetentuan(data).length ? 185 : 0;
      const availGridH = H - margin - (138 + 22) - ketReserve - gridTop;
      const cardHMax = rows === 1 ? 280 : rows === 2 ? 268 : rows === 3 ? 216 : 188;
      const cardH = Math.max(150, Math.min(cardHMax, Math.floor((availGridH - (rows - 1) * 18) / rows)));
      let gridBottom;
      if (!list.length) {
        // Jangan cetak instruksi formulir di dalam poster; biarkan bersih.
        gridBottom = gridTop;
      } else {
        list.forEach((paket, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          drawPaketCard(ctx, paket, pal, margin + col * (cardW + gap), gridTop + row * (cardH + 18), cardW, cardH);
        });
        gridBottom = gridTop + rows * cardH + (rows - 1) * 18;
      }

      const kontakW = 484;
      const kontakX = W - margin - kontakW;
      const kontakH = 138;
      const kontakY = H - margin - kontakH;
      const drawBottomNote = (noteX, noteW, baseY) => {
        const brand = footerText(data);
        let ny = baseY;
        if (brand) {
          ctx.fillStyle = pal.text;
          setFont(ctx, "800", 27, HEAD_FONT);
          ctx.textAlign = "left";
          ny = drawTextBlock(ctx, brand, noteX, ny, noteW, {
            size: 27, minSize: 20, weight: "800", color: pal.text, family: HEAD_FONT, lineHeight: 1.25, maxLines: 1, align: "left"
          });
        }
        const periode = String(data.periode || "").trim();
        if (periode) {
          drawTextBlock(ctx, "Berlaku: " + periode, noteX, ny + 8, noteW, {
            size: 22, minSize: 17, weight: "600", color: pal.muted, family: BODY_FONT, lineHeight: 1.3, maxLines: 2, align: "left"
          });
        }
        ctx.textAlign = "left";
      };

      if (ketBeside) {
        const lastRowY = gridTop + (rows - 1) * (cardH + 18);
        const ketX = margin + lastRowCount * (cardW + gap);
        const ketW = emptyCols * cardW + (emptyCols - 1) * gap;
        drawKetentuanBlock(ctx, data, pal, ketX, lastRowY, ketW, cardH);
        // Ruang kiri-bawah yang sebelumnya kosong kini diisi visual besar
        // (5G untuk tema Indibiz, foto/monogram untuk brand generik).
        const visualBox = {
          x: margin,
          y: gridBottom + 22,
          w: ketX - margin - 18,
          h: H - margin - (gridBottom + 22)
        };
        if (visualBox.h > 70 && visualBox.w > 120) drawPaketVisual(visualBox);
        drawHubungiBox(ctx, data, pal, kontakX, kontakY, kontakW, kontakH);
      } else {
        const ketY = gridBottom + 20;
        const ketH = Math.max(110, kontakY - ketY - 18);
        drawKetentuanBlock(ctx, data, pal, margin, ketY, contentW, ketH);
        drawHubungiBox(ctx, data, pal, kontakX, kontakY, kontakW, kontakH);
        drawBottomNote(margin, kontakX - margin - 18, kontakY + 26);
      }
    },

    "ai-visual"(ctx, data, pal) {
      drawAiVisual(ctx, data, pal, "bawah");
    },

    "ai-visual-atas"(ctx, data, pal) {
      drawAiVisual(ctx, data, pal, "atas");
    },

    "ai-visual-kiri"(ctx, data, pal) {
      drawAiVisual(ctx, data, pal, "kiri");
    },

    "ai-penuh"(ctx, data, pal) {
      const bg = data.aiBackgroundSource || data.photoSource;
      if (!(bg && drawPhotoCover(ctx, bg, 0, 0, W, H))) {
        gradientBg(ctx, pal, false);
        decorCircles(ctx, pal);
        drawTopBadges(ctx, data, pal);
        titleAndAudience(ctx, data, pal, 90, 285, 900, 74, 40, 32);
      }
    }
  };

  // Paket Harga versi Story 9:16: kartu bertumpuk vertikal, harga dominan,
  // CTA + kontak di atas safe area bawah (UI Reels/TikTok). Ketentuan dan
  // kontak hanya digambar bila ada isinya; tidak ada instruksi formulir.
  function drawPaketHargaStory(ctx, data, pal) {
    const SW = RATIOS.story.w;
    const SH = RATIOS.story.h;
    const SAFE_TOP = 150;
    const SAFE_BOTTOM = 420;
    const margin = 84;
    const contentW = SW - margin * 2;
    const contentBottom = SH - SAFE_BOTTOM; // 1500

    drawPaketBackdrop(ctx, data, pal, SW, SH);

    // Header ringkas: logo tema Indibiz atau monogram brand pengguna.
    const temaIndibiz = isTemaIndibiz(data);
    const logoY = SAFE_TOP;
    const logoH = 64;
    if (temaIndibiz) {
      let drewLogo = drawStaticContain(ctx, getStaticAsset("danantara"), margin, logoY, 200, logoH);
      if (!drewLogo) {
        ctx.fillStyle = pal.text;
        ctx.textAlign = "left";
        setFont(ctx, "800", 26, HEAD_FONT);
        ctx.fillText("Danantara", margin, logoY + 30);
        setFont(ctx, "600", 18, BODY_FONT);
        ctx.fillText("Indonesia", margin, logoY + 54);
      }
      drewLogo = drawStaticContain(ctx, getStaticAsset("indibizLogo"), margin + 280, logoY - 4, 380, logoH + 8);
      if (!drewLogo) {
        ctx.fillStyle = pal.accent;
        ctx.textAlign = "center";
        setFont(ctx, "800", 44, HEAD_FONT);
        ctx.fillText("indibiz", SW / 2, logoY + 46);
      }
      const telkomX = SW - margin - 190;
      ctx.textAlign = "left";
      ctx.fillStyle = "#111827";
      setFont(ctx, "800", 28, HEAD_FONT);
      ctx.fillText("Telkom", telkomX, logoY + 30);
      ctx.fillStyle = pal.text;
      setFont(ctx, "600", 16, BODY_FONT);
      ctx.fillText("Indonesia", telkomX + 1, logoY + 53);
      const flameX = telkomX + 152;
      const flameY = logoY + 44;
      const petalColors = ["#f7941d", "#f26522", "#ed1c24", "#f26522", "#f7941d"];
      [-52, -26, 0, 26, 52].forEach((deg, i) => {
        ctx.save();
        ctx.translate(flameX, flameY);
        ctx.rotate((deg * Math.PI) / 180);
        ctx.fillStyle = petalColors[i];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(9, -17, 0, -34);
        ctx.quadraticCurveTo(-9, -17, 0, 0);
        ctx.fill();
        ctx.restore();
      });
    } else {
      const brandTeks = String(data.brand || "").trim();
      const inisial = brandTeks
        ? brandTeks.split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join("").toUpperCase()
        : "?";
      const mg = ctx.createLinearGradient(margin, logoY, margin + 60, logoY + 60);
      mg.addColorStop(0, pal.accent);
      mg.addColorStop(1, pal.accent2);
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(margin + 30, logoY + 30, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      setFont(ctx, "800", 26, HEAD_FONT);
      ctx.fillText(inisial, margin + 30, logoY + 40);
      ctx.textAlign = "left";
      ctx.fillStyle = pal.text;
      const brandSize = fitFont(ctx, brandTeks || "Merek Anda", 540, 36, 22, "800", HEAD_FONT);
      setFont(ctx, "800", brandSize, HEAD_FONT);
      ctx.fillText(brandTeks || "Merek Anda", margin + 76, logoY + 38);
      const brandSub = [String(data.kota || "").trim(), String(data.periode || "").trim()].filter(Boolean).join(" · ");
      if (brandSub) {
        ctx.fillStyle = pal.muted;
        setFont(ctx, "600", 19, BODY_FONT);
        ctx.fillText(brandSub, margin + 76, logoY + 64);
      }
    }
    ctx.textAlign = "left";
    ctx.fillStyle = accentGradient(ctx, margin, SAFE_TOP + 88, contentW, pal);
    ctx.fillRect(margin, SAFE_TOP + 88, contentW, 4);

    // Headline maksimal 2 baris, subheadline opsional.
    const headlineRaw = String(
      data.paketHeadline || data.produk || (temaIndibiz ? "Internet Cepat\nCuan Makin Dahsyat!" : "Daftar Paket Kami")
    ).trim();
    let hlSize = 76;
    let hlLines = [];
    while (hlSize >= 38) {
      ctx.font = `italic 800 ${hlSize}px ${HEAD_FONT}`;
      hlLines = headlineRaw.indexOf("\n") >= 0 ? headlineRaw.split("\n").filter(Boolean) : wrapText(ctx, headlineRaw, contentW);
      if (hlLines.length <= 2 && hlLines.every((l) => ctx.measureText(l).width <= contentW)) break;
      hlSize -= 4;
    }
    let hy = 342;
    hlLines.slice(0, 2).forEach((line) => {
      ctx.save();
      ctx.font = `italic 800 ${hlSize}px ${HEAD_FONT}`;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
      ctx.lineWidth = 14;
      ctx.textAlign = "center";
      ctx.strokeText(line, SW / 2, hy);
      ctx.fillStyle = pal.text;
      ctx.fillText(line, SW / 2, hy);
      ctx.restore();
      hy += Math.round(hlSize * 1.1);
    });
    ctx.textAlign = "left";

    const subRaw =
      String(data.paketSubheadline || data.audiens || "").trim() ||
      (temaIndibiz ? "Lancarkan Operasional Bisnis Anda dengan Solusi Internet Premium dari Indibiz!" : "");
    const afterSub = subRaw
      ? drawTextBlock(ctx, subRaw, SW / 2, hy + 8, 860, {
          size: 29, minSize: 21, weight: "600", color: pal.sub, family: BODY_FONT, lineHeight: 1.35, maxLines: 2, align: "center"
        })
      : hy + 8;

    const plan = storyPaketPlan(data);
    const kontak = String(data.kontak || (data.brandKit && data.brandKit.kontak) || "").trim();
    const ctaY = kontak ? 1358 : 1398;
    const bottomZoneTop = ctaY - 26;
    const gridTop = Math.max(560, afterSub + 22);
    const gap = 16;
    const extraReserve = plan.extra ? 30 : 0;
    const ketReserve = plan.ketentuan.length ? 132 : 0;
    const cardsAvail = Math.max(0, bottomZoneTop - gridTop - extraReserve - ketReserve - (ketReserve ? 18 : 0));
    const count = plan.shown.length;
    const cardH = count
      ? Math.max(132, Math.min(230, Math.floor((cardsAvail - (count - 1) * gap) / count)))
      : 0;

    plan.shown.forEach((paket, i) => {
      drawPaketCardStory(ctx, paket, pal, margin, gridTop + i * (cardH + gap), contentW, cardH);
    });
    let cursorY = count ? gridTop + count * cardH + (count - 1) * gap : gridTop;
    if (plan.extra) {
      drawTextBlock(ctx, `+${plan.extra} paket lainnya`, SW / 2, cursorY + 22, contentW, {
        size: 22, minSize: 18, weight: "600", color: pal.muted, family: BODY_FONT, lineHeight: 1.2, maxLines: 1, align: "center"
      });
      cursorY += 30;
    }
    if (plan.ketentuan.length) {
      const ketH = Math.min(132, bottomZoneTop - cursorY - 18);
      if (ketH >= 80) drawKetentuanBlock(ctx, data, pal, margin, cursorY + 18, contentW, ketH);
    }

    drawCTA(ctx, pal, (SW - 620) / 2, ctaY, 620, null, data);
    if (kontak) {
      drawTextBlock(ctx, "Hubungi Kami: " + kontak, SW / 2, contentBottom - 28, 900, {
        size: 25, minSize: 18, weight: "600", color: pal.text, family: BODY_FONT, lineHeight: 1.2, maxLines: 1, align: "center"
      });
    }
  }

  function layoutName(spec, data) {
    const layout = LAYOUTS.find((l) => l.id === spec.layoutId);
    if (!layout) return spec.layoutId;
    if (layout.aiOnly) return layout.name;
    if (layout.photo && !(data && (data.photoSource || data.aiBackgroundSource))) {
      return layout.name.replace("Foto", "Gradien");
    }
    return layout.name;
  }

  function defaultSpec(data) {
    return { layoutId: "hero", paletteId: preferredPaletteId(data || {}), ratio: ratioFor(null, data || {}).id };
  }

  function renderInner(data, spec, target) {
    target.width = W;
    target.height = H;
    const ctx = target.getContext("2d");
    const pal = getPalette((spec && spec.paletteId) || preferredPaletteId(data), data || {});
    const layoutId = (spec && spec.layoutId) || "hero";
    const fn = LAYOUT_FNS[layoutId] || LAYOUT_FNS.hero;
    fn(ctx, data || {}, pal);
    drawGrain(ctx);
    if (layoutId !== "foto-penuh" && layoutId !== "brutalis" && layoutId !== "ai-visual" && layoutId !== "ai-penuh" && layoutId !== "paket-harga") drawFrame(ctx, pal);
    return pal;
  }

  // Layout yang punya komposisi 9:16 native. Layout lain memakai fallback
  // Feed + latar blur seperti sebelumnya agar hasil lamanya tidak berubah.
  const STORY_LAYOUT_FNS = {
    "paket-harga": drawPaketHargaStory,
    "ai-visual": (ctx, data, pal) => drawAiVisualStory(ctx, data, pal, "bawah"),
    "ai-visual-atas": (ctx, data, pal) => drawAiVisualStory(ctx, data, pal, "atas"),
    "ai-visual-kiri": (ctx, data, pal) => drawAiVisualStory(ctx, data, pal, "kiri"),
    "ai-penuh": drawAiPenuhStory
  };

  // Gambar langsung di kanvas output 1080x1920 (tanpa letterbox/blur).
  // Mengembalikan palette, atau null bila layout belum punya versi Story.
  function renderStory(data, spec, target) {
    const layoutId = (spec && spec.layoutId) || "hero";
    const fn = STORY_LAYOUT_FNS[layoutId];
    if (!fn) return null;
    target.width = RATIOS.story.w;
    target.height = RATIOS.story.h;
    const ctx = target.getContext("2d");
    const pal = getPalette((spec && spec.paletteId) || preferredPaletteId(data), data || {});
    fn(ctx, data || {}, pal);
    drawGrain(ctx, RATIOS.story.w, RATIOS.story.h);
    return pal;
  }

  function renderSpec(data, spec, canvas) {
    const target = canvas || document.getElementById("posterCanvas");
    if (!target) return null;
    const ratio = ratioFor(spec, data || {});
    if (ratio.id === "story" && renderStory(data, spec, target)) {
      return target.toDataURL("image/png");
    }
    if (ratio.id !== "story") {
      renderInner(data, spec, target);
      return target.toDataURL("image/png");
    }
    // Fallback Story untuk layout yang belum punya komposisi 9:16 native:
    // desain 4:5 di tengah latar blur dari gambar yang sama.
    const inner = document.createElement("canvas");
    const pal = renderInner(data, spec, inner);
    target.width = ratio.w;
    target.height = ratio.h;
    const ctx = target.getContext("2d");
    const bg = ctx.createLinearGradient(0, 0, 0, ratio.h);
    bg.addColorStop(0, pal.bgTop);
    bg.addColorStop(1, pal.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, ratio.w, ratio.h);
    ctx.save();
    try {
      ctx.filter = "blur(46px) brightness(0.72) saturate(1.15)";
    } catch (_) {}
    const coverScale = Math.max(ratio.w / W, ratio.h / H);
    ctx.drawImage(inner, (ratio.w - W * coverScale) / 2, (ratio.h - H * coverScale) / 2, W * coverScale, H * coverScale);
    try {
      ctx.filter = "none";
    } catch (_) {}
    ctx.restore();
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.fillRect(0, 0, ratio.w, ratio.h);
    const y = Math.round((ratio.h - H) / 2);
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
    ctx.shadowBlur = 60;
    ctx.shadowOffsetY = 24;
    ctx.drawImage(inner, 0, y);
    ctx.restore();
    return target.toDataURL("image/png");
  }

  function loadRecentLayouts() {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((id) => LAYOUTS.some((l) => l.id === id)) : [];
    } catch (_) {
      return [];
    }
  }

  function saveRecentLayouts(ids) {
    try {
      const merged = loadRecentLayouts().concat(ids).slice(-10);
      localStorage.setItem(RECENT_KEY, JSON.stringify(merged));
    } catch (_) {}
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function generateVariants(data, count, directive) {
    const wanted = count || 6;
    const recent = loadRecentLayouts();
    const ratio = ratioFor(null, data || {});

    let chosen;
    if (window.ContentLayoutDirector && window.ContentLayoutDirector.chooseLayouts) {
      chosen = window.ContentLayoutDirector.chooseLayouts(data || {}, LAYOUTS, wanted, recent, directive || null);
    } else {
      chosen = shuffle(LAYOUTS.filter((l) => !l.aiOnly))
        .slice(0, wanted)
        .map((layout) => ({ layout, reason: "" }));
    }

    const preferred =
      directive && directive.paletteId && getPalette(directive.paletteId, data || {})
        ? directive.paletteId
        : preferredPaletteId(data || {});
    const otherPalettes = shuffle(PALETTES.filter((p) => p.id !== preferred));
    let otherIdx = 0;

    const variants = chosen.map((entry, i) => {
      const layout = entry.layout;
      // Template paket selalu memakai palet terangnya sendiri, tidak ikut rotasi palet gelap.
      const paletteId =
        layout.id === "paket-harga"
          ? isTemaIndibiz(data)
            ? "indibiz"
            : "paket-terang"
          : i === 0
            ? preferred
            : otherPalettes[otherIdx++ % otherPalettes.length].id;
      const spec = { layoutId: layout.id, paletteId: paletteId, ratio: ratio.id };
      const off = document.createElement("canvas");
      const dataUrl = renderSpec(data, spec, off);
      return {
        id: `VAR-${i + 1}-${layout.id}-${paletteId}`,
        spec: spec,
        layoutId: layout.id,
        paletteId: paletteId,
        ratio: ratio.id,
        reason: entry.reason || "",
        layoutName: layoutName(spec, data),
        paletteName: getPalette(paletteId, data).name,
        dataUrl: dataUrl
      };
    });

    saveRecentLayouts(chosen.map((c) => c.layout.id));
    return variants;
  }

  window.PosterEngine = {
    renderPoster(data, canvas, spec) {
      return renderSpec(data, spec || defaultSpec(data), canvas);
    },
    renderVariant(data, spec, canvas) {
      return renderSpec(data, spec, canvas);
    },
    generateVariants(data, count, directive) {
      return generateVariants(data, count, directive);
    },
    getRatios() {
      return RATIOS;
    },
    ratioFor(spec, data) {
      return ratioFor(spec, data);
    },
    defaultSpec(data) {
      return defaultSpec(data);
    },
    getLayouts() {
      return LAYOUTS.slice();
    },
    getPalettes() {
      return PALETTES.slice();
    },
    getPalette(id, data) {
      return getPalette(id, data);
    },
    ctaText(data) {
      return ctaText(data);
    },
    preferredPaletteId(data) {
      return preferredPaletteId(data);
    },
    isPaketMode(data) {
      return isPaketMode(data);
    },
    isTemaIndibiz(data) {
      return isTemaIndibiz(data);
    },
    normalizePaket(data) {
      return normalizePaket(data);
    },
    normalizeKetentuan(data) {
      return normalizeKetentuan(data);
    },
    storyPaketPlan(data) {
      return storyPaketPlan(data);
    },
    getStaticAsset(key) {
      return getStaticAsset(key);
    }
  };
})();
