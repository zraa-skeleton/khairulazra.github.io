(function () {
  const cfg = window.PetaRiauConfig || {};

  function getReporterKey() {
    const storageKey = "peta_riau_reporter_key_v1";
    try {
      let existing = localStorage.getItem(storageKey);
      if (!existing) {
        const rand =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
        existing = `rep_${rand}`;
        localStorage.setItem(storageKey, existing);
      }
      return existing;
    } catch (_) {
      const raw = [
        navigator.userAgent || "",
        navigator.language || "",
        screen?.width || 0,
        screen?.height || 0
      ].join("|");
      let hash = 0;
      for (let i = 0; i < raw.length; i++) {
        hash = (hash << 5) - hash + raw.charCodeAt(i);
        hash |= 0;
      }
      return `fb_${Math.abs(hash)}`;
    }
  }

  const ADMIN_SESSION_KEY = "peta_riau_admin_session";
  const ADMIN_REFRESH_MARGIN_SEC = 60;
  let adminRefreshPromise = null;
  let adminRefreshTimer = null;
  const adminSessionListeners = new Set();

  function onAdminSessionChange(cb) {
    if (typeof cb !== "function") return () => {};
    adminSessionListeners.add(cb);
    return () => adminSessionListeners.delete(cb);
  }

  function notifyAdminSessionChange() {
    const session = getAdminSession();
    adminSessionListeners.forEach((cb) => {
      try {
        cb(session);
      } catch (_) {}
    });
  }

  function jadwalkanRefreshOtomatis() {
    if (adminRefreshTimer) {
      clearTimeout(adminRefreshTimer);
      adminRefreshTimer = null;
    }
    const session = getAdminSession();
    if (!session.token || !session.refresh_token || !session.expires_at) return;
    const detik =
      Number(session.expires_at) - Math.floor(Date.now() / 1000) - ADMIN_REFRESH_MARGIN_SEC;
    const delayMs = Math.max(5, Math.min(detik, 2147483)) * 1000;
    adminRefreshTimer = setTimeout(async () => {
      try {
        await ensureAdminSession(true);
      } catch (_) {
        // Sesi sudah dibersihkan di refreshAdminSession bila token tidak valid.
      }
    }, delayMs);
  }

  function getAdminSession() {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function setAdminSession(sessionObj) {
    try {
      if (!sessionObj) {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
      } else {
        sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(sessionObj));
      }
    } catch (_) {}
    notifyAdminSessionChange();
  }

  function logoutAdmin() {
    if (adminRefreshTimer) {
      clearTimeout(adminRefreshTimer);
      adminRefreshTimer = null;
    }
    setAdminSession(null);
  }

  function isTokenExpired(session) {
    if (!session || !session.token) return true;
    if (!session.expires_at) return false;
    return Number(session.expires_at) <= Math.floor(Date.now() / 1000) + ADMIN_REFRESH_MARGIN_SEC;
  }

  async function refreshAdminSession(session) {
    if (!session || !session.refresh_token) {
      logoutAdmin();
      throw new Error("Sesi admin kedaluwarsa. Silakan login ulang.");
    }
    let res;
    try {
      res = await fetch(`${cfg.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: {
          apikey: cfg.SUPABASE_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
    } catch (_) {
      throw new Error("Tidak dapat terhubung ke server sesi admin. Coba lagi.");
    }
    let data = {};
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok || !data.access_token) {
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        logoutAdmin();
        throw new Error("Sesi admin kedaluwarsa. Silakan login ulang.");
      }
      throw new Error("Gagal memperbarui sesi admin. Coba lagi.");
    }
    const sessionBaru = {
      token: data.access_token,
      refresh_token: data.refresh_token || session.refresh_token,
      email: data.user?.email || session.email || "",
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600)
    };
    setAdminSession(sessionBaru);
    return sessionBaru;
  }

  async function ensureAdminSession(forceRefresh = false) {
    const session = getAdminSession();
    if (!session.token) {
      throw new Error("Silakan login sebagai admin terlebih dahulu.");
    }
    const perluSegar = forceRefresh || isTokenExpired(session);
    if (!perluSegar) {
      jadwalkanRefreshOtomatis();
      return session;
    }
    if (!session.refresh_token) {
      logoutAdmin();
      throw new Error("Sesi admin kedaluwarsa. Silakan login ulang.");
    }
    if (!adminRefreshPromise) {
      adminRefreshPromise = refreshAdminSession(session).finally(() => {
        adminRefreshPromise = null;
      });
    }
    const sesiBaru = await adminRefreshPromise;
    jadwalkanRefreshOtomatis();
    return sesiBaru;
  }

  async function adminFetch(url, options = {}, bolehRetry = true) {
    const session = await ensureAdminSession();
    const res = await fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        apikey: cfg.SUPABASE_KEY,
        Authorization: `Bearer ${session.token}`
      }
    });
    if (res.status !== 401) return res;

    if (!bolehRetry) {
      logoutAdmin();
      throw new Error("Sesi admin tidak valid. Silakan login ulang.");
    }

    const terkini = getAdminSession();
    let sesiBaru = terkini;
    if (!terkini.token || terkini.token === session.token) {
      sesiBaru = await ensureAdminSession(true);
    }
    const resBaru = await fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        apikey: cfg.SUPABASE_KEY,
        Authorization: `Bearer ${sesiBaru.token}`
      }
    });
    if (resBaru.status === 401) {
      logoutAdmin();
      throw new Error("Sesi admin tidak valid. Silakan login ulang.");
    }
    return resBaru;
  }

  async function loginAdmin(email, password) {
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_KEY) {
      throw new Error("Konfigurasi Supabase belum lengkap.");
    }
    const res = await fetch(`${cfg.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: cfg.SUPABASE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(data.error_description || data.msg || "Email atau password admin salah.");
    }
    const session = {
      token: data.access_token,
      refresh_token: data.refresh_token || "",
      email: data.user?.email || email,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600)
    };
    setAdminSession(session);
    jadwalkanRefreshOtomatis();
    return session;
  }

  async function fetchBatasWilayah() {
    const jalur = ["assets/data/riau_kabkota.geojson", "riau.geojson"];
    for (const path of jalur) {
      try {
        const res = await fetch(`${path}?t=${Date.now()}`);
        if (res.ok) return await res.json();
      } catch (_) {}
    }
    return null;
  }

  const GDACS_FLOOD_URL =
    "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=FL";
  const BBOX_RIAU = { latMin: -1.1, latMax: 2.9, lonMin: 100.0, lonMax: 103.8 };

  function cariWilayahTerdekat(lat, lon) {
    const entries = Object.entries(cfg.KOORDINAT_RIAU || {}).filter(([k]) => k !== "all");
    if (entries.length === 0) return "Provinsi Riau";
    let terbaik = entries[0][0];
    let jarakMin = Infinity;
    entries.forEach(([nama, info]) => {
      const [wLat, wLon] = info.center || [];
      if (typeof wLat !== "number" || typeof wLon !== "number") return;
      const d = (lat - wLat) ** 2 + (lon - wLon) ** 2;
      if (d < jarakMin) {
        jarakMin = d;
        terbaik = nama;
      }
    });
    return terbaik;
  }

  async function fetchBanjirSatelitGDACS() {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;
    try {
      const res = await fetch(GDACS_FLOOD_URL, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: controller ? controller.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) return { features: [], ok: false };
      const json = await res.json();
      const features = [];
      const sudahAda = new Set();
      const sinkron = formatWaktuWIB(new Date().toISOString());

      (json.features || []).forEach((f) => {
        const koordinat = f && f.geometry && f.geometry.coordinates;
        if (!Array.isArray(koordinat) || koordinat.length < 2) return;
        const [lon, lat] = koordinat.map(Number);
        if (Number.isNaN(lat) || Number.isNaN(lon)) return;
        if (
          lat < BBOX_RIAU.latMin ||
          lat > BBOX_RIAU.latMax ||
          lon < BBOX_RIAU.lonMin ||
          lon > BBOX_RIAU.lonMax
        ) {
          return;
        }
        const p = f.properties || {};
        const title = String(p.eventname || p.name || "Peringatan Banjir").trim();
        const kunci = `${lat.toFixed(3)},${lon.toFixed(3)}`;
        if (sudahAda.has(kunci)) return;
        sudahAda.add(kunci);

        const severity = p.severitytext ? `Tingkat: ${p.severitytext}. ` : "";
        features.push({
          type: "Feature",
          properties: {
            jenis: "banjir_satelit",
            sumber: "GDACS_BANJIR",
            judul: `[Satelit/Alert Banjir] ${title}`,
            wilayah: cariWilayahTerdekat(lat, lon),
            keterangan: `${severity}Terdeteksi sistem peringatan banjir global/satelit (GDACS). Sinkron: ${sinkron}`,
            radius_km: 2.5,
            waktu: formatWaktuWIB(p.fromdate || new Date().toISOString())
          },
          geometry: { type: "Point", coordinates: [lon, lat] }
        });
      });

      return { features, ok: true };
    } catch (_) {
      if (timer) clearTimeout(timer);
      return { features: [], ok: false };
    }
  }

  async function fetchDataBencanaGeoJSON() {
    const jalur = ["assets/data/data_bencana.geojson", "data_bencana.geojson"];
    let hotspot = [];
    let banjirSatelit = [];
    let meta = {};
    for (const path of jalur) {
      try {
        const res = await fetch(`${path}?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) continue;
        const json = await res.json();
        const features = json.features || [];
        hotspot = features.filter((f) => f.properties && f.properties.jenis === "kebakaran");
        banjirSatelit = features.filter(
          (f) => f.properties && f.properties.jenis === "banjir_satelit"
        );
        meta = json.meta && typeof json.meta === "object" ? json.meta : {};
        break;
      } catch (_) {}
    }

    return { hotspot, banjirSatelit, meta };
  }

  function formatWaktuWIB(isoStr) {
    if (!isoStr) return "-";
    try {
      return (
        new Date(isoStr).toLocaleString("id-ID", {
          timeZone: "Asia/Jakarta",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        }) + " WIB"
      );
    } catch (_) {
      return isoStr;
    }
  }

  function mapRowToFeature(row) {
    return {
      type: "Feature",
      properties: {
        id: row.id,
        jenis: "banjir",
        status: row.status || "approved",
        judul: row.judul || "Laporan Banjir",
        wilayah: row.wilayah || "Kota Pekanbaru",
        keterangan: row.keterangan || "Laporan banjir dari pengguna peta.",
        radius_km: Number(row.radius_km) || 0.8,
        waktu: formatWaktuWIB(row.created_at),
        created_at: row.created_at
      },
      geometry: {
        type: "Point",
        coordinates: [Number(row.longitude), Number(row.latitude)]
      }
    };
  }

  async function fetchLaporanBanjirSupabase(tanggalFilter = "") {
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_KEY) return [];

    let url = `${cfg.SUPABASE_URL}/rest/v1/laporan_banjir?select=*&status=eq.approved&order=created_at.desc`;
    if (tanggalFilter) {
      const startIso = `${tanggalFilter}T00:00:00+07:00`;
      const endIso = `${tanggalFilter}T23:59:59.999+07:00`;
      url += `&created_at=gte.${encodeURIComponent(startIso)}&created_at=lte.${encodeURIComponent(endIso)}`;
    }

    const res = await fetch(url, {
      headers: {
        apikey: cfg.SUPABASE_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_KEY}`
      }
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gagal memuat laporan banjir (${res.status}): ${errText}`);
    }

    const rows = await res.json();
    return (rows || []).map(mapRowToFeature);
  }

  async function fetchSemuaLaporanAdminSupabase(statusFilter = "pending") {
    let url = `${cfg.SUPABASE_URL}/rest/v1/laporan_banjir?select=*&order=created_at.desc`;
    if (statusFilter && statusFilter !== "all") {
      url += `&status=eq.${encodeURIComponent(statusFilter)}`;
    }

    const res = await adminFetch(url);

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gagal memuat antrean moderasi (${res.status}): ${errText}`);
    }

    return await res.json();
  }

  async function updateStatusLaporanBanjirSupabase(id, statusBaru) {
    const res = await adminFetch(`${cfg.SUPABASE_URL}/rest/v1/laporan_banjir?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        status: statusBaru,
        reviewed_at: new Date().toISOString()
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gagal memperbarui status laporan (${res.status}): ${errText}`);
    }

    return await res.json();
  }

  async function kirimLaporanBanjirSupabase(payload) {
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_KEY) {
      throw new Error("Konfigurasi Supabase belum diatur.");
    }

    const reporterKey = getReporterKey();
    const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/rpc/kirim_laporan_banjir_aman`, {
      method: "POST",
      headers: {
        apikey: cfg.SUPABASE_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        p_judul: payload.judul,
        p_wilayah: payload.wilayah,
        p_latitude: payload.latitude,
        p_longitude: payload.longitude,
        p_radius_km: payload.radius_km,
        p_keterangan: payload.keterangan,
        p_reporter_key: reporterKey
      })
    });

    const data = await res.json();
    if (!res.ok) {
      const msg = data?.message || "Gagal mengirim laporan ke database.";
      if (msg.toLowerCase().includes("batas tercapai")) {
        throw new Error(
          "Anda sudah memiliki 2 laporan yang menunggu persetujuan admin. Tunggu hingga disetujui atau ditinjau admin sebelum mengirim lagi."
        );
      }
      throw new Error(msg);
    }

    return data;
  }

  async function hapusLaporanBanjirSupabase(id) {
    const res = await adminFetch(`${cfg.SUPABASE_URL}/rest/v1/laporan_banjir?id=eq.${encodeURIComponent(id)}`, {
      method: "DELETE"
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gagal menghapus laporan (${res.status}): ${errText}`);
    }
  }

  async function fetchCurahHujanRiau() {
    const coordsMap = cfg.KOORDINAT_RIAU || {};
    const entries = Object.entries(coordsMap).filter(([k]) => k !== "all" && k !== "Provinsi Riau");
    const hasil = {};

    await Promise.all(
      entries.map(async ([wilayah, meta]) => {
        if (!meta || !meta.center) return;
        const [lat, lon] = meta.center;
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation&timezone=Asia%2FJakarta`;
          const res = await fetch(url, {
            cache: "no-store",
            signal: controller ? controller.signal : undefined
          });
          if (timer) clearTimeout(timer);
          if (!res.ok) return;
          const json = await res.json();
          const curr = json.current || {};
          hasil[wilayah] = {
            precip: Number(curr.precipitation ?? 0),
            temp: curr.temperature_2m
          };
        } catch (_) {
          if (timer) clearTimeout(timer);
        }
      })
    );

    return hasil;
  }

  window.PetaRiauData = {
    getReporterKey,
    getAdminSession,
    onAdminSessionChange,
    loginAdmin,
    logoutAdmin,
    fetchBatasWilayah,
    fetchDataBencanaGeoJSON,
    fetchBanjirSatelitGDACS,
    fetchLaporanBanjirSupabase,
    fetchSemuaLaporanAdminSupabase,
    updateStatusLaporanBanjirSupabase,
    kirimLaporanBanjirSupabase,
    hapusLaporanBanjirSupabase,
    fetchCurahHujanRiau
  };
})();
