(function () {
  const cfg = window.PetaRiauConfig || {};
  const map = L.map("map", { preferCanvas: true }).setView([0.5071, 101.6500], 8);

  const osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap",
    crossOrigin: true
  }).addTo(map);

  const satelitLayer = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      attribution: "&copy; Esri",
      crossOrigin: true
    }
  );

  const layerBatas = L.layerGroup().addTo(map);
  const layerKebakaran = L.layerGroup().addTo(map);
  const layerBanjirSatelit = L.layerGroup().addTo(map);
  const layerBanjir = L.layerGroup().addTo(map);
  const layerHujan = L.layerGroup().addTo(map);
  const layerGPS = L.layerGroup().addTo(map);

  L.control
    .layers(
      { "Peta Jalan (OSM)": osmLayer, "Citra Satelit": satelitLayer },
      {
        "Batas Wilayah Kab/Kota": layerBatas,
        "Zona Kebakaran (Hotspot)": layerKebakaran,
        "Banjir Satelit / Alert": layerBanjirSatelit,
        "Laporan Banjir": layerBanjir,
        "Curah Hujan Se-Riau": layerHujan,
        "Lokasi GPS Saya": layerGPS
      }
    )
    .addTo(map);

  let batasGeoJSONLayer = null;
  let markerRegistry = {};
  let wilayahAktifHighlight = "all";

  function bersihkanKunciWilayah(teks = "") {
    return teks
      .toString()
      .toLowerCase()
      .replace(/\b(provinsi|prov\.?|kabupaten|kab\.?|kota|administrasi)\b/gi, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  }

  function bangunPetaNamaResmiWilayah() {
    const daftarResmi = Object.keys(cfg.KOORDINAT_RIAU || {}).filter((k) => k !== "all");
    const kamus = new Map();

    daftarResmi.forEach((resmi) => {
      const bersih = bersihkanKunciWilayah(resmi);
      if (bersih) kamus.set(bersih, resmi);
    });

    // Alias tambahan untuk variasi penulisan umum di GeoJSON Riau
    const aliasTambahan = {
      "kepulauan meranti": "Kab. Kepulauan Meranti",
      "kep meranti": "Kab. Kepulauan Meranti",
      "meranti": "Kab. Kepulauan Meranti",
      "kuantan singingi": "Kab. Kuantan Singingi",
      "kuansing": "Kab. Kuantan Singingi",
      "indragiri hulu": "Kab. Indragiri Hulu",
      "inhu": "Kab. Indragiri Hulu",
      "indragiri hilir": "Kab. Indragiri Hilir",
      "inhil": "Kab. Indragiri Hilir",
      "rokan hulu": "Kab. Rokan Hulu",
      "rohul": "Kab. Rokan Hulu",
      "rokan hilir": "Kab. Rokan Hilir",
      "rohil": "Kab. Rokan Hilir",
      "pekanbaru": "Kota Pekanbaru",
      "dumai": "Kota Dumai",
      "kampar": "Kab. Kampar",
      "pelalawan": "Kab. Pelalawan",
      "siak": "Kab. Siak",
      "bengkalis": "Kab. Bengkalis"
    };

    Object.entries(aliasTambahan).forEach(([kunci, resmi]) => {
      if (daftarResmi.includes(resmi) && !kamus.has(kunci)) {
        kamus.set(kunci, resmi);
      }
    });

    return { daftarResmi, kamus };
  }

  function normalisasiNamaWilayah(mentah) {
    if (!mentah || typeof mentah !== "string") return null;
    const trimmed = mentah.trim();
    if (!trimmed) return null;

    const { daftarResmi, kamus } = bangunPetaNamaResmiWilayah();
    if (daftarResmi.includes(trimmed)) return trimmed;

    const kunci = bersihkanKunciWilayah(trimmed);
    if (kamus.has(kunci)) return kamus.get(kunci);

    for (const [k, resmi] of kamus.entries()) {
      if (k && (kunci.includes(k) || k.includes(kunci))) {
        return resmi;
      }
    }

    return trimmed;
  }

  function ambilNamaWilayahDariProps(props = {}) {
    const kandidat = [
      props.wilayah,
      props.kabkot,
      props.KABKOT,
      props.kabupaten,
      props.KABUPATEN,
      props.WADMKK,
      props.wadmkk,
      props.NAMOBJ,
      props.namobj,
      props.name,
      props.NAME,
      props.nama,
      props.NAMA
    ];

    for (const val of kandidat) {
      if (typeof val === "string" && val.trim()) {
        const namaResmi = normalisasiNamaWilayah(val);
        if (namaResmi) return namaResmi;
      }
    }

    return "Wilayah Riau";
  }

  function isKlikPetaAktif() {
    if (typeof window.__isKlikPetaAktif === "function") {
      return Boolean(window.__isKlikPetaAktif());
    }
    const mapEl = document.getElementById("map");
    const bannerEl = document.getElementById("pickBanner");
    return Boolean(
      (mapEl && mapEl.classList.contains("picking-mode")) ||
        (bannerEl && bannerEl.classList.contains("active"))
    );
  }

  function tanganiKlikLayerSaatModeAktif(layer, e) {
    if (!isKlikPetaAktif()) return false;
    layer.closePopup();
    if (e && e.latlng) {
      L.DomEvent.stopPropagation(e);
      if (typeof window.__pilihKoordinatBanjirDariLayer === "function") {
        window.__pilihKoordinatBanjirDariLayer(e.latlng);
      }
    }
    return true;
  }

  function gayaDasarWilayah(namaWilayah) {
    const sedangDipilih =
      wilayahAktifHighlight && wilayahAktifHighlight !== "all" && namaWilayah === wilayahAktifHighlight;

    return {
      color: sedangDipilih ? "#fbbf24" : "#38bdf8",
      weight: sedangDipilih ? 2.5 : 1.5,
      opacity: sedangDipilih ? 0.95 : 0.75,
      fillColor: sedangDipilih ? "#f59e0b" : "#0ea5e9",
      fillOpacity: sedangDipilih ? 0.16 : 0.04,
      dashArray: sedangDipilih ? null : "4 4"
    };
  }

  function perbaruiHighlightWilayah(wilayah = "all") {
    wilayahAktifHighlight = wilayah || "all";
    if (!batasGeoJSONLayer) return;
    batasGeoJSONLayer.eachLayer((layer) => {
      const nama = ambilNamaWilayahDariProps(layer.feature && layer.feature.properties);
      layer.setStyle(gayaDasarWilayah(nama));
    });
  }

  function renderBatasWilayah(geojson) {
    layerBatas.clearLayers();
    batasGeoJSONLayer = null;
    if (!geojson || !geojson.features || geojson.features.length === 0) return;

    batasGeoJSONLayer = L.geoJSON(geojson, {
      style: (feature) => {
        const nama = ambilNamaWilayahDariProps(feature.properties);
        return gayaDasarWilayah(nama);
      },
      onEachFeature: (feature, layer) => {
        const props = feature.properties || {};
        const nama = ambilNamaWilayahDariProps(props);

        layer.bindTooltip(escapeHtml(nama), {
          sticky: true,
          className: "wilayah-tooltip"
        });

        layer.on("mouseover", () => {
          if (isKlikPetaAktif()) return;
          layer.setStyle({
            color: "#38bdf8",
            weight: 2.6,
            fillColor: "#38bdf8",
            fillOpacity: 0.24,
            dashArray: null
          });
          if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
            layer.bringToFront();
          }
        });

        layer.on("mouseout", () => {
          layer.setStyle(gayaDasarWilayah(nama));
        });
      }
    }).addTo(layerBatas);

    perbaruiHighlightWilayah(wilayahAktifHighlight);
  }

  function deteksiWilayahDariKoordinat(lat, lon) {
    if (typeof turf !== "undefined" && batasGeoJSONLayer) {
      const pt = turf.point([lon, lat]);
      let ditemukan = null;
      batasGeoJSONLayer.eachLayer((layer) => {
        if (ditemukan || !layer.feature) return;
        try {
          if (turf.booleanPointInPolygon(pt, layer.feature)) {
            const nama = ambilNamaWilayahDariProps(layer.feature.properties);
            if (nama && nama !== "Wilayah Riau") {
              ditemukan = nama;
            }
          }
        } catch (_) {}
      });
      if (ditemukan && cfg.KOORDINAT_RIAU && cfg.KOORDINAT_RIAU[ditemukan]) {
        return ditemukan;
      }
    }

    const entries = Object.entries(cfg.KOORDINAT_RIAU || {}).filter(([k]) => k !== "all");
    let terbaik = "Kota Pekanbaru";
    let jarakMin = Infinity;
    entries.forEach(([nama, info]) => {
      const [wLat, wLon] = info.center;
      const d = (lat - wLat) ** 2 + (lon - wLon) ** 2;
      if (d < jarakMin) {
        jarakMin = d;
        terbaik = nama;
      }
    });
    return terbaik;
  }

  function cocokWilayah(props, lat, lon, wilayahTerpilih) {
    if (!wilayahTerpilih || wilayahTerpilih === "all") return true;
    const wilayahProps = normalisasiNamaWilayah(props.wilayah);
    if (wilayahProps === wilayahTerpilih) return true;
    const terdeteksi = deteksiWilayahDariKoordinat(lat, lon);
    return terdeteksi === wilayahTerpilih;
  }

  function escapeHtml(nilai) {
    return String(nilai ?? "").replace(/[&<>"']/g, (ch) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  const WARNA_TINGKAT = { ringan: "#38bdf8", sedang: "#f59e0b", berat: "#dc2626" };
  const LABEL_TINGKAT = { ringan: "Ringan", sedang: "Sedang", berat: "Berat" };

  function tingkatDariProps(p) {
    if (!p || (p.jenis !== "banjir" && p.jenis !== "banjir_satelit")) return "";
    const ada = String(p.tingkat || "").toLowerCase();
    if (LABEL_TINGKAT[ada]) return ada;
    if (window.PetaRiauData && typeof window.PetaRiauData.klasifikasiKeparahanBanjir === "function") {
      return window.PetaRiauData.klasifikasiKeparahanBanjir(p);
    }
    return "ringan";
  }

  function buatKontenPopup(p, warna, isAdmin) {
    const tingkat = tingkatDariProps(p);
    const badgeTingkat = tingkat
      ? `<span style="display:inline-block;margin:2px 0 4px;padding:1px 6px;border-radius:999px;font-size:0.68rem;font-weight:700;color:#fff;background:${WARNA_TINGKAT[tingkat] || "#3b82f6"};">Keparahan: ${LABEL_TINGKAT[tingkat] || tingkat}</span><br/>`
      : "";
    const idLaporan = Number(p.id);
    const idValid = isAdmin && p.jenis === "banjir" && Number.isInteger(idLaporan) && idLaporan > 0;
    const judulAman = escapeHtml(p.judul || "Kejadian");
    const wilayahAman = escapeHtml(p.wilayah || "Provinsi Riau");
    const keteranganAman = escapeHtml(p.keterangan || "-");
    const waktuAman = escapeHtml(p.waktu || "-");

    const hapusBtn = idValid
      ? `<button type="button" data-hapus-laporan="${idLaporan}" class="btn-hapus-popup" style="margin-top:8px;padding:4px 8px;background:#dc2626;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:0.75rem;font-weight:600;">Hapus Laporan Ini</button>`
      : "";

    return `<div style="color:#0f172a;min-width:190px;">
      <strong style="color:${warna};">${judulAman}</strong><br/>
      ${badgeTingkat}
      <small>Wilayah: <b>${wilayahAman}</b></small>
      <p style="margin:5px 0;font-size:0.82rem;">${keteranganAman}</p>
      <small style="color:#64748b;">${waktuAman}</small>
      ${hapusBtn}
    </div>`;
  }

  function renderKejadian({
    fiturHotspot = [],
    fiturBanjir = [],
    fiturBanjirSatelit = [],
    wilayahTerpilih = "all",
    isAdmin = false
  }) {
    layerKebakaran.clearLayers();
    layerBanjirSatelit.clearLayers();
    layerBanjir.clearLayers();
    markerRegistry = {};

    let hotspotCount = 0;
    let banjirCount = 0;
    const hotspotList = [];
    const satelitList = [];
    const banjirList = [];

    fiturHotspot.forEach((fitur, idx) => {
      const coords = (fitur.geometry && fitur.geometry.coordinates) || [];
      const [lng, lat] = coords;
      if (typeof lat !== "number" || typeof lng !== "number") return;
      const p = fitur.properties || {};
      if (!cocokWilayah(p, lat, lng, wilayahTerpilih)) return;

      hotspotCount++;
      const warna = "#ef4444";
      const popup = buatKontenPopup(p, warna, false);
      const key = `fire-${idx}`;

      if (typeof turf !== "undefined") {
        const buf = L.geoJSON(turf.buffer(fitur, Number(p.radius_km) || 1.5, { units: "kilometers" }), {
          style: { color: warna, weight: 2, fillColor: warna, fillOpacity: 0.25 }
        })
          .bindPopup(popup)
          .addTo(layerKebakaran);
        buf.on("click", (e) => tanganiKlikLayerSaatModeAktif(buf, e));
      }

      const marker = L.circleMarker([lat, lng], {
        radius: 6,
        color: "#fff",
        weight: 1.5,
        fillColor: warna,
        fillOpacity: 1
      })
        .bindPopup(popup)
        .addTo(layerKebakaran);
      marker.on("click", (e) => tanganiKlikLayerSaatModeAktif(marker, e));

      markerRegistry[key] = { lat, lng, marker };
      hotspotList.push({ key, type: "fire", props: p });
    });

    fiturBanjirSatelit.forEach((fitur, idx) => {
      const coords = (fitur.geometry && fitur.geometry.coordinates) || [];
      const [lng, lat] = coords;
      if (typeof lat !== "number" || typeof lng !== "number") return;
      const p = fitur.properties || {};
      if (!cocokWilayah(p, lat, lng, wilayahTerpilih)) return;

      const tingkat = tingkatDariProps(p);
      const warna = WARNA_TINGKAT[tingkat] || "#06b6d4";
      const popup = buatKontenPopup(p, warna, false);
      const key = `sat-${idx}`;

      if (typeof turf !== "undefined") {
        const buf = L.geoJSON(turf.buffer(fitur, Number(p.radius_km) || 2.5, { units: "kilometers" }), {
          style: { color: warna, weight: 2, fillColor: warna, fillOpacity: 0.22, dashArray: "5 4" }
        })
          .bindPopup(popup)
          .addTo(layerBanjirSatelit);
        buf.on("click", (e) => tanganiKlikLayerSaatModeAktif(buf, e));
      }

      const marker = L.circleMarker([lat, lng], {
        radius: 7,
        color: "#ffffff",
        weight: 1.5,
        fillColor: warna,
        fillOpacity: 0.95
      })
        .bindPopup(popup)
        .addTo(layerBanjirSatelit);
      marker.on("click", (e) => tanganiKlikLayerSaatModeAktif(marker, e));

      markerRegistry[key] = { lat, lng, marker };
      satelitList.push({ key, type: "sat", props: { ...p, tingkat } });
    });

    fiturBanjir.forEach((fitur, idx) => {
      const coords = (fitur.geometry && fitur.geometry.coordinates) || [];
      const [lng, lat] = coords;
      if (typeof lat !== "number" || typeof lng !== "number") return;
      const p = fitur.properties || {};
      if (!cocokWilayah(p, lat, lng, wilayahTerpilih)) return;

      banjirCount++;
      const tingkat = tingkatDariProps(p);
      const warna = WARNA_TINGKAT[tingkat] || "#3b82f6";
      const popup = buatKontenPopup(p, warna, isAdmin);
      const key = `flood-${p.id ?? idx}`;

      if (typeof turf !== "undefined") {
        const buf = L.geoJSON(turf.buffer(fitur, Number(p.radius_km) || 0.8, { units: "kilometers" }), {
          style: { color: warna, weight: 2, fillColor: warna, fillOpacity: 0.28 }
        })
          .bindPopup(popup)
          .addTo(layerBanjir);
        buf.on("click", (e) => tanganiKlikLayerSaatModeAktif(buf, e));
      }

      const marker = L.circleMarker([lat, lng], {
        radius: 6,
        color: "#fff",
        weight: 1.5,
        fillColor: warna,
        fillOpacity: 1
      })
        .bindPopup(popup)
        .addTo(layerBanjir);
      marker.on("click", (e) => tanganiKlikLayerSaatModeAktif(marker, e));

      markerRegistry[key] = { lat, lng, marker };
      banjirList.push({ key, type: "flood", props: { ...p, tingkat } });
    });

    return {
      hotspotCount,
      banjirCount,
      hotspotList,
      satelitList,
      banjirList
    };
  }

  function renderLayerHujan(hujanMap = {}, wilayahTerpilih = "all") {
    layerHujan.clearLayers();
    const coordsMap = cfg.KOORDINAT_RIAU || {};

    Object.entries(hujanMap).forEach(([wilayah, info]) => {
      const namaResmi = normalisasiNamaWilayah(wilayah);
      if (wilayahTerpilih && wilayahTerpilih !== "all" && namaResmi !== wilayahTerpilih) return;
      const meta = coordsMap[namaResmi] || coordsMap[wilayah];
      if (!meta || !meta.center) return;

      const [lat, lon] = meta.center;
      const precip = Number(info.precip ?? 0);
      const temp = info.temp !== undefined && info.temp !== null ? Number(info.temp) : null;

      let warna = "#38bdf8";
      let statusHujan = "Berawan / Ringan";
      if (precip >= 5) {
        warna = "#1d4ed8";
        statusHujan = "Hujan Lebat";
      } else if (precip > 0.2) {
        warna = "#0ea5e9";
        statusHujan = "Hujan Ringan - Sedang";
      }

      const circle = L.circle([lat, lon], {
        radius: 9000,
        color: warna,
        weight: 1.5,
        fillColor: warna,
        fillOpacity: precip > 0.2 ? 0.25 : 0.1
      });

      const namaAman = escapeHtml(namaResmi);
      const statusAman = escapeHtml(statusHujan);
      circle.bindPopup(
        `<div style="color:#0f172a;min-width:165px;">
          <strong style="color:${warna};">Curah Hujan: ${namaAman}</strong><br/>
          <small>Status: <b>${statusAman}</b></small><br/>
          <small>Intensitas: <b>${precip.toFixed(1)} mm/jam</b></small>
          ${temp !== null ? `<br/><small>Suhu: <b>${temp.toFixed(1)}°C</b></small>` : ""}
        </div>`
      );

      circle.on("click", (e) => {
        tanganiKlikLayerSaatModeAktif(circle, e);
      });

      circle.addTo(layerHujan);
    });
  }

  function fokusKeWilayah(wilayah) {
    const namaResmi = normalisasiNamaWilayah(wilayah) || "all";
    perbaruiHighlightWilayah(namaResmi);
    const coordsMap = cfg.KOORDINAT_RIAU || {};
    const target = coordsMap[namaResmi] || coordsMap.all || { center: [0.5071, 101.6500], zoom: 8 };
    map.flyTo(target.center, target.zoom, { duration: 1.1 });
  }

  function fokusKeMarker(key) {
    const item = markerRegistry[key];
    if (!item) return;
    map.flyTo([item.lat, item.lng], Math.max(map.getZoom(), 13), { duration: 0.9 });
    if (item.marker && typeof item.marker.openPopup === "function") {
      setTimeout(() => item.marker.openPopup(), 350);
    }
  }

  function tampilkanMarkerGPS(lat, lon, accuracy) {
    layerGPS.clearLayers();
    L.circleMarker([lat, lon], {
      radius: 8,
      color: "#ffffff",
      weight: 2,
      fillColor: "#10b981",
      fillOpacity: 1
    })
      .bindPopup(
        `<div style="color:#0f172a;">
          <strong>Lokasi GPS Anda</strong><br/>
          <small>Lat: ${Number(lat).toFixed(6)}, Lon: ${Number(lon).toFixed(6)}</small><br/>
          <small>Akurasi: ±${Math.round(Number(accuracy) || 0)} m</small>
        </div>`
      )
      .addTo(layerGPS)
      .openPopup();

    if (accuracy && accuracy > 0) {
      L.circle([lat, lon], {
        radius: Math.min(accuracy, 2000),
        color: "#10b981",
        weight: 1,
        fillColor: "#10b981",
        fillOpacity: 0.12
      }).addTo(layerGPS);
    }

    map.flyTo([lat, lon], 14, { duration: 1.0 });
  }

  map.on("popupopen", (e) => {
    const popupEl = e.popup && e.popup.getElement ? e.popup.getElement() : null;
    const tombol = popupEl ? popupEl.querySelector("[data-hapus-laporan]") : null;
    if (!tombol) return;
    tombol.addEventListener("click", () => {
      const id = Number(tombol.getAttribute("data-hapus-laporan"));
      if (Number.isInteger(id) && id > 0 && typeof window.__hapusLaporanSupabase === "function") {
        window.__hapusLaporanSupabase(id);
      }
    });
  });

  window.PetaRiauMap = {
    map,
    renderBatasWilayah,
    deteksiWilayahDariKoordinat,
    renderKejadian,
    renderLayerHujan,
    fokusKeWilayah,
    fokusKeMarker,
    tampilkanMarkerGPS
  };
})();
