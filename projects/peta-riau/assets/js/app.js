(function () {
  const cfg = window.PetaRiauConfig || {};
  const mapApi = window.PetaRiauMap;
  const dataApi = window.PetaRiauData;

  let state = {
    wilayah: "all",
    tanggal: "",
    isTodayMode: true,
    isPickingOnMap: false,
    clickAddFloodEnabled: false,
    hotspot: [],
    banjirSatelit: [],
    banjir: [],
    hujan: {},
    dataMeta: {},
    lastRingkasan: {
      hotspotCount: 0,
      banjirCount: 0,
      satelitCount: 0,
      hotspotList: [],
      satelitList: [],
      banjirList: []
    }
  };

  function getTodayWIB() {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
    return formatter.format(now);
  }

  const WARNA_TINGKAT = { ringan: "#38bdf8", sedang: "#f59e0b", berat: "#dc2626" };
  const LABEL_TINGKAT = { ringan: "Ringan", sedang: "Sedang", berat: "Berat" };

  function tingkatKejadian(props) {
    const p = props || {};
    const ada = String(p.tingkat || "").toLowerCase();
    if (LABEL_TINGKAT[ada]) return ada;
    if (typeof dataApi.klasifikasiKeparahanBanjir === "function") {
      return dataApi.klasifikasiKeparahanBanjir(p);
    }
    return "ringan";
  }

  function formatJudulKejadian(teks) {
    const bersih = String(teks || "Kejadian").trim().replace(/\s+/g, " ");
    if (!bersih) return "Kejadian";
    return bersih
      .split(" ")
      .map((kata) => {
        if (!kata) return "";
        if (kata === kata.toUpperCase() && kata.length <= 5) return kata;
        return kata.charAt(0).toUpperCase() + kata.slice(1);
      })
      .join(" ");
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3800);
  }

  function syncAdminUI() {
    const session = dataApi.getAdminSession();
    const isLoggedIn = Boolean(session.token);
    const badge = document.getElementById("adminBadge");
    const btn = document.getElementById("btnAdmin");

    if (badge) {
      badge.classList.toggle("active", isLoggedIn);
      badge.textContent = isLoggedIn && session.email ? `Admin: ${session.email}` : "Mode Admin Aktif";
    }
    if (btn) {
      btn.classList.toggle("logged-in", isLoggedIn);
      btn.textContent = isLoggedIn ? "Keluar Admin" : "Admin";
    }
  }

  function syncKlikPetaUI() {
    const btn = document.getElementById("btnToggleKlikPeta");
    const mapEl = document.getElementById("map");
    const aktif = Boolean(state.clickAddFloodEnabled || state.isPickingOnMap);

    if (btn) {
      btn.classList.toggle("active", Boolean(state.clickAddFloodEnabled));
      btn.setAttribute("aria-pressed", String(Boolean(state.clickAddFloodEnabled)));
      btn.textContent = state.clickAddFloodEnabled ? "Klik Peta: ON" : "Klik Peta: OFF";
    }
    if (mapEl) {
      mapEl.classList.toggle("picking-mode", aktif);
    }
  }

  window.__isKlikPetaAktif = function () {
    return Boolean(state.clickAddFloodEnabled || state.isPickingOnMap);
  };

  function getRingkasanCuacaTeks() {
    const entries = Object.entries(state.hujan || {});
    if (entries.length === 0) {
      return {
        nilai: "- mm/jam",
        sub: "Data cuaca belum tersedia",
        laporan: "Data curah hujan real-time belum tersedia pada saat laporan dibuat."
      };
    }

    if (state.wilayah && state.wilayah !== "all" && state.hujan[state.wilayah]) {
      const w = state.hujan[state.wilayah];
      const p = Number(w.precip ?? 0).toFixed(1);
      const suhuBagian = w.temp !== undefined ? ` • ${w.temp}°C` : "";
      return {
        nilai: `${p} mm/jam`,
        sub: `${state.wilayah}${suhuBagian}`,
        laporan: `Curah hujan di ${state.wilayah} tercatat ${p} mm/jam${w.temp !== undefined ? ` dengan suhu ${w.temp}°C` : ""}.`
      };
    }

    let maxWilayah = "";
    let maxPrecip = -1;
    entries.forEach(([nama, info]) => {
      const val = Number(info.precip ?? 0);
      if (val > maxPrecip) {
        maxPrecip = val;
        maxWilayah = nama;
      }
    });

    const nilaiFmt = `${Math.max(0, maxPrecip).toFixed(1)} mm/jam`;
    return {
      nilai: nilaiFmt,
      sub: maxWilayah ? `Tertinggi: ${maxWilayah}` : "Se-Provinsi Riau",
      laporan: maxWilayah
        ? `Curah hujan tertinggi se-Riau terpantau di ${maxWilayah} sebesar ${nilaiFmt}.`
        : `Curah hujan tertinggi se-Riau sebesar ${nilaiFmt}.`
    };
  }

  function updateRainCard() {
    const rainEl = document.getElementById("rainValue");
    const subEl = document.getElementById("rainSub");
    if (!rainEl || !subEl) return;

    const infoCuaca = getRingkasanCuacaTeks();
    rainEl.textContent = infoCuaca.nilai;
    subEl.textContent = infoCuaca.sub;
  }

  function updatePanelTitle() {
    const titleEl = document.getElementById("panelHeaderTitle");
    const btnHariIni = document.getElementById("btnHariIni");
    if (!titleEl) return;

    const today = getTodayWIB();
    const isToday = !state.tanggal || state.tanggal === today;
    state.isTodayMode = isToday;

    if (btnHariIni) {
      btnHariIni.style.display = isToday ? "none" : "inline-block";
    }

    const labelWilayah = state.wilayah && state.wilayah !== "all" ? ` • ${state.wilayah}` : "";
    if (isToday) {
      titleEl.textContent = `Daftar Kejadian (Hari Ini)${labelWilayah}`;
    } else {
      titleEl.textContent = `Arsip Kejadian (${state.tanggal})${labelWilayah}`;
    }
  }

  async function muatAntreanAdmin() {
    const box = document.getElementById("adminModerationBox");
    const listEl = document.getElementById("pendingList");
    const countEl = document.getElementById("pendingCount");
    const session = dataApi.getAdminSession();

    if (!box || !listEl || !countEl) return;

    if (!session.token) {
      box.style.display = "none";
      listEl.innerHTML = "";
      countEl.textContent = "0";
      return;
    }

    box.style.display = "block";
    try {
      const pendingRows = await dataApi.fetchSemuaLaporanAdminSupabase("pending");
      countEl.textContent = String(pendingRows.length);

      if (pendingRows.length === 0) {
        listEl.innerHTML = `<div style="font-size:0.74rem;color:#94a3b8;">Tidak ada laporan menunggu persetujuan.</div>`;
        return;
      }

      listEl.innerHTML = "";
      pendingRows.forEach((row) => {
        const item = document.createElement("div");
        item.style.cssText =
          "padding:0.45rem 0.5rem;border-radius:6px;background:#1e293b;border:1px solid #334155;font-size:0.74rem;";

        const title = document.createElement("div");
        title.style.cssText = "font-weight:700;color:#f8fafc;";
        title.textContent = formatJudulKejadian(row.judul || "Laporan Banjir");

        const meta = document.createElement("div");
        meta.style.cssText = "color:#94a3b8;font-size:0.68rem;margin-top:2px;";
        meta.textContent = `${row.wilayah || "-"} • (${Number(row.latitude).toFixed(4)}, ${Number(row.longitude).toFixed(4)})`;

        const ket = document.createElement("div");
        ket.style.cssText = "color:#cbd5e1;font-size:0.7rem;margin-top:2px;";
        ket.textContent = row.keterangan || "-";

        const actions = document.createElement("div");
        actions.style.cssText = "display:flex;gap:0.35rem;margin-top:0.4rem;";

        const btnSetujui = document.createElement("button");
        btnSetujui.type = "button";
        btnSetujui.textContent = "Setujui";
        btnSetujui.style.cssText =
          "padding:3px 8px;border:none;border-radius:4px;background:#10b981;color:#052e16;font-weight:700;font-size:0.68rem;cursor:pointer;";
        btnSetujui.onclick = async () => {
          try {
            await dataApi.updateStatusLaporanBanjirSupabase(row.id, "approved");
            showToast("Laporan disetujui dan kini tampil di peta.", "success");
            await muatAntreanAdmin();
            await muatLaporanBanjir();
            renderAll();
          } catch (err) {
            showToast(err.message || "Gagal menyetujui laporan.", "error");
          }
        };

        const btnTolak = document.createElement("button");
        btnTolak.type = "button";
        btnTolak.textContent = "Tolak";
        btnTolak.style.cssText =
          "padding:3px 8px;border:none;border-radius:4px;background:#ef4444;color:#fff;font-weight:700;font-size:0.68rem;cursor:pointer;";
        btnTolak.onclick = async () => {
          try {
            await dataApi.updateStatusLaporanBanjirSupabase(row.id, "rejected");
            showToast("Laporan ditolak.", "info");
            await muatAntreanAdmin();
          } catch (err) {
            showToast(err.message || "Gagal menolak laporan.", "error");
          }
        };

        actions.appendChild(btnSetujui);
        actions.appendChild(btnTolak);

        item.appendChild(title);
        item.appendChild(meta);
        item.appendChild(ket);
        item.appendChild(actions);
        listEl.appendChild(item);
      });
    } catch (err) {
      listEl.textContent = "";
      const pesan = document.createElement("div");
      pesan.style.cssText = "font-size:0.72rem;color:#fca5a5;";
      pesan.textContent = err.message || "Gagal memuat antrean moderasi.";
      listEl.appendChild(pesan);
      syncAdminUI();
      if (!dataApi.getAdminSession().token) {
        box.style.display = "none";
        countEl.textContent = "0";
      }
    }
  }

  window.muatAntreanAdmin = muatAntreanAdmin;

  function tanggalDariWaktu(waktu) {
    const cocok = String(waktu || "").match(/(\d{4}-\d{2}-\d{2})/);
    return cocok ? cocok[1] : "";
  }

  function saringHotspotMenurutTanggal(daftar, tanggal) {
    if (!tanggal) return daftar || [];
    return (daftar || []).filter((fitur) => {
      const p = (fitur && fitur.properties) || {};
      return tanggalDariWaktu(p.waktu) === tanggal;
    });
  }

  function gabungBanjirSatelit() {
    const hasil = [];
    const kunciAda = new Set();
    const tambah = (fitur) => {
      const c = (fitur && fitur.geometry && fitur.geometry.coordinates) || [];
      const kunci = `${Number(c[1]).toFixed(3)},${Number(c[0]).toFixed(3)}`;
      if (kunciAda.has(kunci)) return;
      kunciAda.add(kunci);
      hasil.push(fitur);
    };
    (state.banjirSatelit || []).forEach(tambah);
    return hasil;
  }

  function renderAll() {
    updatePanelTitle();
    updateRainCard();
    syncAdminUI();
    syncKlikPetaUI();
    muatAntreanAdmin();

    const session = dataApi.getAdminSession();
    const isAdmin = Boolean(session.token);

    const tanggalAktif = state.tanggal || getTodayWIB();
    const hotspotTampil = saringHotspotMenurutTanggal(state.hotspot, tanggalAktif);

    const ringkasan = mapApi.renderKejadian({
      fiturHotspot: hotspotTampil,
      fiturBanjir: state.banjir,
      fiturBanjirSatelit: gabungBanjirSatelit(),
      wilayahTerpilih: state.wilayah,
      isAdmin,
      onDeleteFlood: hapusLaporanBanjir
    });

    state.lastRingkasan = {
      hotspotCount: ringkasan.hotspotCount || 0,
      banjirCount: ringkasan.banjirCount || 0,
      satelitCount: (ringkasan.satelitList || []).length,
      hotspotList: ringkasan.hotspotList || [],
      satelitList: ringkasan.satelitList || [],
      banjirList: ringkasan.banjirList || []
    };

    mapApi.renderLayerHujan(state.hujan, state.wilayah);

    const hsEl = document.getElementById("countHotspot");
    const flEl = document.getElementById("countBanjir");
    if (hsEl) hsEl.textContent = `${ringkasan.hotspotCount} Titik`;
    if (flEl) flEl.textContent = `${ringkasan.banjirCount} Titik`;

    const listEl = document.getElementById("eventList");
    if (!listEl) return;

    const items = [
      ...ringkasan.banjirList.map((item) => ({ ...item, sumberLabel: "Laporan Banjir" })),
      ...ringkasan.satelitList.map((item) => ({ ...item, sumberLabel: "Satelit / Alert" })),
      ...ringkasan.hotspotList.map((item) => ({ ...item, sumberLabel: "Hotspot Satelit" }))
    ];

    if (items.length === 0) {
      listEl.innerHTML = `<div style="padding:0.6rem;color:#94a3b8;font-size:0.78rem;">Tidak ada kejadian pada filter ini.</div>`;
      return;
    }

    listEl.innerHTML = "";
    items.forEach((item) => {
      const div = document.createElement("div");
      div.className = `event-item ${item.type}`;
      div.onclick = () => mapApi.fokusKeMarker(item.key);

      const infoDiv = document.createElement("div");
      infoDiv.className = "event-item-info";

      const tag = document.createElement("span");
      tag.className = "tag-sumber";
      tag.textContent = item.sumberLabel;

      const strong = document.createElement("strong");
      strong.textContent = formatJudulKejadian(item.props.judul);

      const meta = document.createElement("span");
      meta.className = "event-item-meta";
      meta.textContent = `${item.props.wilayah || "Riau"} • ${item.props.waktu || "-"}`;

      infoDiv.appendChild(tag);
      infoDiv.appendChild(strong);
      const tingkat = item.type === "flood" || item.type === "sat" ? tingkatKejadian(item.props) : "";
      if (tingkat) {
        const badge = document.createElement("span");
        badge.className = "tag-tingkat";
        badge.style.cssText = `display:inline-block;margin:2px 0;padding:1px 6px;border-radius:999px;font-size:0.66rem;font-weight:700;color:#fff;background:${WARNA_TINGKAT[tingkat] || "#3b82f6"};`;
        badge.textContent = `Keparahan: ${LABEL_TINGKAT[tingkat] || tingkat}`;
        infoDiv.appendChild(badge);
      }
      infoDiv.appendChild(meta);
      div.appendChild(infoDiv);

      if (isAdmin && item.type === "flood" && item.props.id !== undefined) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn-del-card";
        delBtn.textContent = "Hapus";
        delBtn.onclick = (ev) => {
          ev.stopPropagation();
          hapusLaporanBanjir(item.props.id);
        };
        div.appendChild(delBtn);
      }

      listEl.appendChild(div);
    });
  }

  async function muatBatasDanGeoJSON() {
    const [batas, bencana] = await Promise.all([
      dataApi.fetchBatasWilayah(),
      dataApi.fetchDataBencanaGeoJSON()
    ]);
    if (batas) {
      mapApi.renderBatasWilayah(batas);
    }
    state.hotspot = bencana.hotspot || [];
    state.banjirSatelit = bencana.banjirSatelit || [];
    state.dataMeta = bencana.meta || {};
  }

  async function muatLaporanBanjir() {
    const tgl = state.tanggal || getTodayWIB();
    try {
      state.banjir = await dataApi.fetchLaporanBanjirSupabase(tgl);
    } catch (err) {
      console.error(err);
      showToast(err.message || "Gagal memuat data banjir dari Supabase", "error");
    }
  }

  async function muatCuaca() {
    try {
      state.hujan = await dataApi.fetchCurahHujanRiau();
    } catch (_) {}
  }

  async function muatDataBencanaSaja() {
    try {
      const bencana = await dataApi.fetchDataBencanaGeoJSON();
      state.hotspot = bencana.hotspot || [];
      state.banjirSatelit = bencana.banjirSatelit || [];
      state.dataMeta = bencana.meta || {};
    } catch (err) {
      console.error(err);
    }
  }

  function parseWaktuSatelit() {
    const meta = state.dataMeta || {};
    const iso = meta.hotspot_sync || meta.banjir_satelit_sync || "";
    let tanggal = iso ? new Date(iso) : null;
    if (!tanggal || Number.isNaN(tanggal.getTime())) {
      const contoh = (state.hotspot[0] || state.banjirSatelit[0] || {}).properties || {};
      const cocok = String(contoh.waktu || "").match(/Sinkron:\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2})/);
      if (cocok) {
        const [tgl, jam] = cocok[1].split(" ");
        tanggal = new Date(`${tgl}T${jam}:00+07:00`);
      }
    }
    return tanggal && !Number.isNaN(tanggal.getTime()) ? tanggal : null;
  }

  function perbaruiStatusSinkron() {
    const statusEl = document.getElementById("lastUpdate");
    if (!statusEl) return;
    const jam = new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" });
    const waktuSatelit = parseWaktuSatelit();
    if (!waktuSatelit) {
      statusEl.textContent = `● Siaran ${jam} WIB • Data satelit belum tersedia`;
      statusEl.classList.add("stale");
      return;
    }
    const label = waktuSatelit.toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
    const umurMenit = Math.max(0, Math.round((Date.now() - waktuSatelit.getTime()) / 60000));
    const terlambat = umurMenit > 60;
    statusEl.textContent = `● Siaran ${jam} WIB • Satelit ${label} WIB${terlambat ? ` • tertunda ${umurMenit} mnt` : ""}`;
    statusEl.classList.toggle("stale", terlambat);
  }

  async function muatSemuaData(initial = false) {
    const statusEl = document.getElementById("lastUpdate");
    if (statusEl) statusEl.textContent = "Menyinkronkan data...";

    if (initial) {
      await muatBatasDanGeoJSON();
      await Promise.all([muatLaporanBanjir(), muatCuaca()]);
    } else {
      await Promise.all([muatDataBencanaSaja(), muatLaporanBanjir(), muatCuaca()]);
    }

    renderAll();
    perbaruiStatusSinkron();
  }

  function prosesKoordinatPeta(latlng) {
    if (!latlng) return;
    const lat = Number(latlng.lat).toFixed(6);
    const lon = Number(latlng.lng).toFixed(6);

    const inpLat = document.getElementById("inpLat");
    const inpLon = document.getElementById("inpLon");
    if (inpLat) inpLat.value = lat;
    if (inpLon) inpLon.value = lon;

    const w = mapApi.deteksiWilayahDariKoordinat(Number(lat), Number(lon));
    const selWil = document.getElementById("inpWilayah");
    if (selWil && cfg.KOORDINAT_RIAU && cfg.KOORDINAT_RIAU[w]) {
      selWil.value = w;
    }
    const info = document.getElementById("autoWilayahInfo");
    if (info) info.textContent = `(Terdeteksi: ${w})`;

    state.isPickingOnMap = false;
    const banner = document.getElementById("pickBanner");
    if (banner) banner.classList.remove("active");
    syncKlikPetaUI();

    mapApi.map.closePopup();
    const modal = document.getElementById("modalLapor");
    if (modal) modal.classList.add("active");
    showToast(`Titik dipilih: ${lat}, ${lon}`, "success");
  }

  window.__pilihKoordinatBanjirDariLayer = prosesKoordinatPeta;

  window.pilihWilayah = function (wilayah) {
    state.wilayah = wilayah || "all";
    mapApi.fokusKeWilayah(state.wilayah);
    renderAll();
  };

  window.ubahTanggal = async function () {
    const inp = document.getElementById("filterTanggal");
    state.tanggal = inp ? inp.value : "";
    await muatLaporanBanjir();
    renderAll();
  };

  window.resetKeHariIni = async function () {
    const today = getTodayWIB();
    state.tanggal = today;
    const inp = document.getElementById("filterTanggal");
    if (inp) inp.value = today;
    await muatLaporanBanjir();
    renderAll();
  };

  window.cariLokasiSaya = function () {
    if (!navigator.geolocation) {
      showToast("Browser tidak mendukung fitur GPS.", "error");
      return;
    }
    showToast("Mendeteksi lokasi GPS Anda...", "info");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        mapApi.tampilkanMarkerGPS(latitude, longitude, accuracy);
        const w = mapApi.deteksiWilayahDariKoordinat(latitude, longitude);
        showToast(`Lokasi ditemukan di sekitar ${w}`, "success");
      },
      (err) => {
        showToast(`Gagal mengambil GPS: ${err.message}`, "error");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  window.toggleModeKlikPeta = function () {
    state.clickAddFloodEnabled = !state.clickAddFloodEnabled;
    if (!state.clickAddFloodEnabled) {
      state.isPickingOnMap = false;
      const banner = document.getElementById("pickBanner");
      if (banner) banner.classList.remove("active");
    }
    syncKlikPetaUI();
    showToast(
      state.clickAddFloodEnabled
        ? "Mode Klik Peta AKTIF: klik lokasi banjir di peta untuk mengisi koordinat."
        : "Mode Klik Peta DIMATIKAN.",
      "info"
    );
  };

  window.bukaModalLapor = function () {
    const modal = document.getElementById("modalLapor");
    if (modal) modal.classList.add("active");
  };

  window.tutupModalLapor = function () {
    const modal = document.getElementById("modalLapor");
    if (modal) modal.classList.remove("active");
    state.isPickingOnMap = false;
    const banner = document.getElementById("pickBanner");
    if (banner) banner.classList.remove("active");
    syncKlikPetaUI();
  };

  window.isiKoordinatOtomatis = function () {
    if (!navigator.geolocation) {
      showToast("GPS tidak tersedia di perangkat ini.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude).toFixed(6);
        const lon = Number(pos.coords.longitude).toFixed(6);
        document.getElementById("inpLat").value = lat;
        document.getElementById("inpLon").value = lon;
        const w = mapApi.deteksiWilayahDariKoordinat(Number(lat), Number(lon));
        const selWil = document.getElementById("inpWilayah");
        if (selWil && cfg.KOORDINAT_RIAU && cfg.KOORDINAT_RIAU[w]) {
          selWil.value = w;
        }
        const info = document.getElementById("autoWilayahInfo");
        if (info) info.textContent = `(Terdeteksi: ${w})`;
        showToast("Koordinat GPS berhasil diisikan.", "success");
      },
      (err) => {
        showToast(`Gagal ambil GPS: ${err.message}`, "error");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  window.mulaiPilihDiPeta = function () {
    state.isPickingOnMap = true;
    const modal = document.getElementById("modalLapor");
    if (modal) modal.classList.remove("active");
    const banner = document.getElementById("pickBanner");
    if (banner) banner.classList.add("active");
    syncKlikPetaUI();
  };

  window.batalPilihPeta = function () {
    state.isPickingOnMap = false;
    const banner = document.getElementById("pickBanner");
    if (banner) banner.classList.remove("active");
    syncKlikPetaUI();
  };

  mapApi.map.on("click", (e) => {
    if (!state.isPickingOnMap && !state.clickAddFloodEnabled) return;
    prosesKoordinatPeta(e.latlng);
  });

  window.kirimLaporanBanjir = async function (event) {
    event.preventDefault();
    const btn = document.getElementById("btnSubmitBanjir");
    const judul = document.getElementById("inpJudul").value.trim();
    const wilayah = document.getElementById("inpWilayah").value;
    const latRaw = document.getElementById("inpLat").value.trim().replace(",", ".");
    const lonRaw = document.getElementById("inpLon").value.trim().replace(",", ".");
    const radiusRaw = document.getElementById("inpRadius").value.trim().replace(",", ".");
    const keterangan = document.getElementById("inpKet").value.trim();

    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    const radius_km = Number(radiusRaw) > 0 ? Number(radiusRaw) : 0.8;

    if (!judul || judul.length < 3) {
      showToast("Judul laporan minimal 3 karakter.", "error");
      return;
    }
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      showToast("Koordinat latitude/longitude tidak valid.", "error");
      return;
    }
    if (lat < -2 || lat > 3 || lon < 99 || lon > 105) {
      showToast("Koordinat berada di luar wilayah Riau.", "error");
      return;
    }
    if (radius_km < 0.1 || radius_km > 5) {
      showToast("Radius terdampak harus antara 0,1 dan 5 km.", "error");
      return;
    }
    if (keterangan.length > 500) {
      showToast("Keterangan maksimal 500 karakter.", "error");
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Mengirim...";
    }

    try {
      await dataApi.kirimLaporanBanjirSupabase({
        judul,
        wilayah,
        latitude: lat,
        longitude: lon,
        radius_km,
        keterangan: keterangan || "Laporan banjir dari pengguna peta."
      });

      document.getElementById("formBanjir").reset();
      document.getElementById("inpRadius").value = "0.8";
      const info = document.getElementById("autoWilayahInfo");
      if (info) info.textContent = "";
      window.tutupModalLapor();

      await muatLaporanBanjir();
      renderAll();
      showToast(
        "Laporan terkirim! Menunggu persetujuan admin sebelum tampil di peta publik.",
        "info"
      );
    } catch (err) {
      showToast(err.message || "Gagal mengirim laporan.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Kirim Laporan ke Database";
      }
    }
  };

  async function hapusLaporanBanjir(id) {
    const konfirmasi = confirm("Hapus laporan banjir ini dari database?");
    if (!konfirmasi) return;

    try {
      await dataApi.hapusLaporanBanjirSupabase(id);
      await muatLaporanBanjir();
      await muatAntreanAdmin();
      renderAll();
      showToast("Laporan banjir berhasil dihapus.", "success");
    } catch (err) {
      showToast(err.message || "Gagal menghapus laporan.", "error");
    }
  }

  window.__hapusLaporanSupabase = hapusLaporanBanjir;

  window.klikTombolAdmin = function () {
    const session = dataApi.getAdminSession();
    if (session.token) {
      dataApi.logoutAdmin();
      syncAdminUI();
      renderAll();
      showToast("Anda telah keluar dari Mode Admin.", "info");
      return;
    }
    const modal = document.getElementById("modalAdmin");
    if (modal) modal.classList.add("active");
  };

  window.tutupModalAdmin = function () {
    const modal = document.getElementById("modalAdmin");
    if (modal) modal.classList.remove("active");
  };

  window.prosesLoginAdmin = async function (event) {
    event.preventDefault();
    const btn = document.getElementById("btnSubmitLogin");
    const email = document.getElementById("inpAdminEmail").value.trim();
    const password = document.getElementById("inpAdminPass").value;

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Memverifikasi...";
    }

    try {
      await dataApi.loginAdmin(email, password);
      document.getElementById("formLoginAdmin").reset();
      window.tutupModalAdmin();
      syncAdminUI();
      renderAll();
      showToast("Login Admin berhasil. Anda kini bisa memoderasi dan menghapus laporan.", "success");
    } catch (err) {
      showToast(err.message || "Login admin gagal.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Masuk sebagai Admin";
      }
    }
  };

  function susunBarisKejadianUntukLaporan() {
    const r = state.lastRingkasan || {};
    const semua = [
      ...(r.banjirList || []).map((x) => ({ ...x, kategori: "Laporan Banjir" })),
      ...(r.satelitList || []).map((x) => ({ ...x, kategori: "Satelit / Alert" })),
      ...(r.hotspotList || []).map((x) => ({ ...x, kategori: "Hotspot Satelit" }))
    ];

    return semua.map((item, idx) => {
      const p = item.props || {};
      const tingkat = item.type === "flood" || item.type === "sat" ? tingkatKejadian(p) : "";
      return {
        no: idx + 1,
        kategori: item.kategori,
        tingkat: tingkat ? LABEL_TINGKAT[tingkat] || tingkat : "",
        judul: formatJudulKejadian(p.judul || "Kejadian"),
        wilayah: p.wilayah || "Provinsi Riau",
        waktu: p.waktu || "-",
        keterangan: p.keterangan || "-"
      };
    });
  }

  function gambarHeaderDanFooterPDF(pdf, pageWidth, pageHeight, pageNum, totalPages, waktuCetak) {
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, pageWidth, 20, "F");
    pdf.setDrawColor(56, 189, 248);
    pdf.setLineWidth(0.6);
    pdf.line(0, 20, pageWidth, 20);

    pdf.setTextColor(248, 250, 252);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text("LAPORAN SITUASI SPASIAL KEBENCANAAN PROVINSI RIAU", 12, 9.5);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(148, 163, 184);
    pdf.text("Sistem Pemantauan Spasial Otomatis • Sumber: Supabase, NASA FIRMS, GDACS & Open-Meteo", 12, 15.2);

    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.3);
    pdf.line(12, pageHeight - 11, pageWidth - 12, pageHeight - 11);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Dicetak pada: ${waktuCetak} WIB`, 12, pageHeight - 6.2);
    pdf.text(`Halaman ${pageNum} dari ${totalPages}`, pageWidth - 12, pageHeight - 6.2, { align: "right" });
  }

  window.eksporPDF = async function () {
    const btn = document.getElementById("btnExport");
    const mapEl = document.getElementById("map");
    const sel = document.getElementById("filterWilayah");
    const labelWilayah =
      sel && sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : "Semua Wilayah Provinsi Riau";

    if (!mapEl || typeof html2canvas === "undefined" || !window.jspdf || !window.jspdf.jsPDF) {
      showToast("Library ekspor PDF belum siap.", "error");
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Menyusun Laporan...";
    }

    try {
      const canvas = await html2canvas(mapEl, { useCORS: true, scale: 1.5, logging: false });
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const marginX = 12;
      const contentWidth = pageWidth - marginX * 2;

      const tglAktif = state.tanggal || getTodayWIB();
      const waktuCetak = new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
      const ringkasan = state.lastRingkasan || {};
      const infoCuaca = getRingkasanCuacaTeks();
      const barisKejadian = susunBarisKejadianUntukLaporan();

      let y = 26;

      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(203, 213, 225);
      pdf.roundedRect(marginX, y, contentWidth, 18, 2, 2, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`Cakupan Wilayah : ${labelWilayah}`, marginX + 4, y + 6.5);
      pdf.text(`Tanggal Data    : ${tglAktif}`, marginX + 98, y + 6.5);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 65, 85);
      pdf.text(`Mode Tampilan   : ${state.isTodayMode ? "Pemantauan Hari Ini" : "Arsip Historis"}`, marginX + 4, y + 13);
      pdf.text(`Total Kejadian  : ${barisKejadian.length} Titik Terpantau`, marginX + 98, y + 13);

      y += 22;

      const gap = 3;
      const cardW = (contentWidth - gap * 3) / 4;
      const cardH = 16;
      const cards = [
        { label: "HOTSPOT SATELIT", val: `${ringkasan.hotspotCount || 0} Titik`, accent: [239, 68, 68] },
        { label: "LAPORAN BANJIR", val: `${ringkasan.banjirCount || 0} Titik`, accent: [59, 130, 246] },
        { label: "BANJIR SATELIT", val: `${ringkasan.satelitCount || 0} Alert`, accent: [6, 182, 212] },
        { label: "CURAH HUJAN", val: infoCuaca.nilai, accent: [14, 165, 233] }
      ];

      cards.forEach((c, i) => {
        const cx = marginX + i * (cardW + gap);
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(203, 213, 225);
        pdf.roundedRect(cx, y, cardW, cardH, 2, 2, "FD");

        pdf.setFillColor(c.accent[0], c.accent[1], c.accent[2]);
        pdf.rect(cx, y, 2.2, cardH, "F");

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.setTextColor(100, 116, 139);
        pdf.text(c.label, cx + 5, y + 5.5);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(15, 23, 42);
        pdf.text(c.val, cx + 5, y + 12.2);
      });

      y += 20;

      // Legenda warna pada laporan PDF
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text("Legenda:", marginX, y);
      const legendaItems = [
        { warna: [239, 68, 68], teks: "Hotspot Satelit" },
        { warna: [6, 182, 212], teks: "Banjir Satelit / Alert" },
        { warna: [56, 189, 248], teks: "Banjir Ringan" },
        { warna: [245, 158, 11], teks: "Banjir Sedang" },
        { warna: [220, 38, 38], teks: "Banjir Berat" },
        { warna: [14, 165, 233], teks: "Curah Hujan" }
      ];
      let lx = marginX + 18;
      legendaItems.forEach((item) => {
        pdf.setFillColor(item.warna[0], item.warna[1], item.warna[2]);
        pdf.circle(lx + 1.8, y - 1.2, 1.8, "F");
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.setTextColor(51, 65, 85);
        pdf.text(item.teks, lx + 5, y);
        lx += pdf.getTextWidth(item.teks) + 12;
        if (lx > pageWidth - marginX) {
          lx = marginX + 18;
          y += 5;
        }
      });
      y += 6;

      const narasiKejadian =
        barisKejadian.length > 0
          ? `Terdapat ${barisKejadian.length} kejadian terverifikasi untuk cakupan ${labelWilayah} pada tanggal ${tglAktif} (${ringkasan.banjirCount || 0} laporan banjir disetujui, ${ringkasan.satelitCount || 0} peringatan satelit banjir, dan ${ringkasan.hotspotCount || 0} titik panas/hotspot).`
          : `Tidak ada kejadian banjir maupun titik panas (hotspot) terverifikasi pada cakupan ${labelWilayah} untuk tanggal ${tglAktif}.`;

      const narasiUtama = `${narasiKejadian} ${infoCuaca.laporan}`;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(30, 41, 59);
      const wrappedNarasi = pdf.splitTextToSize(narasiUtama, contentWidth);
      pdf.text(wrappedNarasi, marginX, y + 3.5);

      y += wrappedNarasi.length * 4.3 + 5;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text("Peta Sebaran Spasial", marginX, y);
      y += 2.5;

      const maxMapH = pageHeight - y - 16;
      const ratio = canvas.height / canvas.width;
      let mapW = contentWidth;
      let mapH = mapW * ratio;
      if (mapH > maxMapH) {
        mapH = maxMapH;
        mapW = mapH / ratio;
      }
      const mapX = marginX + (contentWidth - mapW) / 2;

      pdf.setDrawColor(148, 163, 184);
      pdf.setLineWidth(0.4);
      pdf.rect(mapX - 0.5, y - 0.5, mapW + 1, mapH + 1);
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", mapX, y, mapW, mapH);

      pdf.addPage();
      let y2 = 26;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`Rekapitulasi Kejadian Terpantau — ${labelWilayah} (${tglAktif})`, marginX, y2);
      y2 += 6;

      if (barisKejadian.length === 0) {
        pdf.setFillColor(248, 250, 252);
        pdf.setDrawColor(203, 213, 225);
        pdf.roundedRect(marginX, y2, contentWidth, 16, 2, 2, "FD");
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(71, 85, 105);
        pdf.text(
          "Belum ada data kejadian yang masuk pada filter wilayah dan tanggal yang dipilih.",
          marginX + 5,
          y2 + 9.5
        );
      } else {
        const colWidths = [10, 30, 46, 32, 68];
        const headers = ["No", "Jenis", "Lokasi / Kejadian", "Wilayah", "Keterangan & Waktu"];

        const gambarHeaderTabel = (posY) => {
          pdf.setFillColor(30, 41, 59);
          pdf.rect(marginX, posY, contentWidth, 7.5, "F");
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(8);
          pdf.setTextColor(255, 255, 255);
          let curX = marginX + 2;
          headers.forEach((h, idx) => {
            pdf.text(h, curX, posY + 5);
            curX += colWidths[idx];
          });
          return posY + 7.5;
        };

        y2 = gambarHeaderTabel(y2);

        barisKejadian.forEach((row, idx) => {
          const ketGabung = `${row.keterangan} (${row.waktu})`;
          const teksKategori = row.tingkat ? `${row.kategori} (${row.tingkat})` : row.kategori;
          const linesKategori = pdf.splitTextToSize(teksKategori, colWidths[1] - 3);
          const linesJudul = pdf.splitTextToSize(row.judul, colWidths[2] - 3);
          const linesWil = pdf.splitTextToSize(row.wilayah, colWidths[3] - 3);
          const linesKet = pdf.splitTextToSize(ketGabung, colWidths[4] - 3);
          const maxLines = Math.max(
            linesKategori.length,
            linesJudul.length,
            linesWil.length,
            linesKet.length,
            1
          );
          const rowH = Math.max(8, maxLines * 4 + 3);

          if (y2 + rowH > pageHeight - 16) {
            pdf.addPage();
            y2 = gambarHeaderTabel(26);
          }

          if (idx % 2 === 1) {
            pdf.setFillColor(248, 250, 252);
            pdf.rect(marginX, y2, contentWidth, rowH, "F");
          }

          pdf.setDrawColor(226, 232, 240);
          pdf.setLineWidth(0.25);
          pdf.rect(marginX, y2, contentWidth, rowH, "S");

          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(7.8);
          pdf.setTextColor(15, 23, 42);

          let curX = marginX + 2;
          pdf.text(String(row.no), curX, y2 + 4.8);
          curX += colWidths[0];

          pdf.setFont("helvetica", "bold");
          pdf.text(linesKategori, curX, y2 + 4.8);
          curX += colWidths[1];

          pdf.setFont("helvetica", "bold");
          pdf.text(linesJudul, curX, y2 + 4.8);
          curX += colWidths[2];

          pdf.setFont("helvetica", "normal");
          pdf.text(linesWil, curX, y2 + 4.8);
          curX += colWidths[3];

          pdf.setTextColor(51, 65, 85);
          pdf.text(linesKet, curX, y2 + 4.8);

          y2 += rowH;
        });

        y2 += 6;
        if (y2 + 12 < pageHeight - 14) {
          pdf.setFont("helvetica", "italic");
          pdf.setFontSize(8);
          pdf.setTextColor(100, 116, 139);
          pdf.text(
            "Catatan: Laporan ini dihasilkan otomatis dari Sistem Pemantauan Spasial Kebencanaan Provinsi Riau.",
            marginX,
            y2
          );
        }
      }

      const totalPages = pdf.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        pdf.setPage(p);
        gambarHeaderDanFooterPDF(pdf, pageWidth, pageHeight, p, totalPages, waktuCetak);
      }

      const safeName = labelWilayah.replace(/[^a-zA-Z0-9]/g, "_");
      pdf.save(`Laporan_Bencana_Riau_${safeName}_${tglAktif}.pdf`);
      showToast("Laporan PDF berhasil dibuat dan diunduh.", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal mengekspor laporan PDF.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Ekspor PDF";
      }
    }
  };

  const todayStr = getTodayWIB();
  state.tanggal = todayStr;
  const dateFilterEl = document.getElementById("filterTanggal");
  if (dateFilterEl) {
    dateFilterEl.value = todayStr;
  }

  if (typeof dataApi.onAdminSessionChange === "function") {
    dataApi.onAdminSessionChange(() => {
      syncAdminUI();
      renderAll();
    });
  }

  muatSemuaData(true);
  setInterval(() => {
    muatSemuaData(false);
  }, 60000);
})();
