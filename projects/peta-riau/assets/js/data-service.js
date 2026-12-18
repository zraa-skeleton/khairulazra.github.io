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

  const TINGKAT_BANJIR = ["ringan", "sedang", "berat"];

  function klasifikasiKeparahanBanjir(props) {
    const p = props || {};
    const tingkatAda = String(p.tingkat || "").toLowerCase();
    if (TINGKAT_BANJIR.includes(tingkatAda)) return tingkatAda;

    const keterangan = String(p.keterangan || "").toLowerCase();
    const radius = Number(p.radius_km) || 0;

    let tinggiCm = 0;
    const cocokCm = keterangan.match(/(\d+(?:[.,]\d+)?)\s*cm\b/g) || [];
    cocokCm.forEach((t) => {
      const n = Number(t.replace(/[^\d.,]/g, "").replace(",", "."));
      if (!Number.isNaN(n)) tinggiCm = Math.max(tinggiCm, n);
    });
    const cocokM = keterangan.match(/(\d+(?:[.,]\d+)?)\s*(?:m\b|meter\b)/g) || [];
    cocokM.forEach((t) => {
      const n = Number(t.replace(/[^\d.,]/g, "").replace(",", "."));
      if (!Number.isNaN(n)) tinggiCm = Math.max(tinggiCm, n * 100);
    });

    let skor = 1;
    if (tinggiCm >= 100) skor = 3;
    else if (tinggiCm >= 50) skor = Math.max(skor, 2);
    else if (tinggiCm > 0) skor = Math.max(skor, 1);

    if (radius >= 2) skor = Math.max(skor, 3);
    else if (radius >= 1) skor = Math.max(skor, 2);

    if (/banjir bandang|arus kencang|sangat parah|deras/.test(keterangan)) skor = 3;
    else if (/parah|dalam|terendam/.test(keterangan)) skor = Math.max(skor, 2);

    return skor >= 3 ? "berat" : skor === 2 ? "sedang" : "ringan";
  }

  function mapRowToFeature(row) {
    const keterangan = row.keterangan || "Laporan banjir dari pengguna peta.";
    const radius_km = Number(row.radius_km) || 0.8;
    return {
      type: "Feature",
      properties: {
        id: row.id,
        jenis: "banjir",
        status: row.status || "approved",
        judul: row.judul || "Laporan Banjir",
        wilayah: row.wilayah || "Kota Pekanbaru",
        keterangan,
        radius_km,
        tingkat: klasifikasiKeparahanBanjir({ keterangan, radius_km }),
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

  const CUACA_CACHE_KEY = "peta_riau_cuaca_v1";
  const CUACA_TTL_MS = 10 * 60 * 1000;

  function bacaCacheCuaca() {
    try {
      const raw = localStorage.getItem(CUACA_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !parsed.data) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function simpanCacheCuaca(data) {
    try {
      localStorage.setItem(CUACA_CACHE_KEY, JSON.stringify({ waktu: Date.now(), data }));
    } catch (_) {}
  }

  async function fetchCurahHujanRiau() {
    const coordsMap = cfg.KOORDINAT_RIAU || {};
    const entries = Object.entries(coordsMap).filter(
      ([k, meta]) => k !== "all" && k !== "Provinsi Riau" && meta && meta.center
    );
    const cache = bacaCacheCuaca();
    if (cache && Date.now() - Number(cache.waktu || 0) < CUACA_TTL_MS) {
      return cache.data;
    }
    if (entries.length === 0) return cache ? cache.data : {};

    const lats = entries.map(([, meta]) => meta.center[0]).join(",");
    const lons = entries.map(([, meta]) => meta.center[1]).join(",");
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,precipitation&timezone=Asia%2FJakarta`;
      const res = await fetch(url, {
        cache: "no-store",
        signal: controller ? controller.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) return cache ? cache.data : {};
      const json = await res.json();
      const daftar = Array.isArray(json) ? json : [json];
      const hasil = {};
      entries.forEach(([wilayah], idx) => {
        const curr = daftar[idx] && daftar[idx].current;
        if (!curr) return;
        hasil[wilayah] = {
          precip: Number(curr.precipitation ?? 0),
          temp: curr.temperature_2m
        };
      });
      if (Object.keys(hasil).length > 0) {
        simpanCacheCuaca(hasil);
        return hasil;
      }
      return cache ? cache.data : {};
    } catch (_) {
      if (timer) clearTimeout(timer);
      return cache ? cache.data : {};
    }
  }

  window.PetaRiauData = {
    getReporterKey,
    getAdminSession,
    onAdminSessionChange,
    loginAdmin,
    logoutAdmin,
    fetchBatasWilayah,
    fetchDataBencanaGeoJSON,
    klasifikasiKeparahanBanjir,
    fetchLaporanBanjirSupabase,
    fetchSemuaLaporanAdminSupabase,
    updateStatusLaporanBanjirSupabase,
    kirimLaporanBanjirSupabase,
    hapusLaporanBanjirSupabase,
    fetchCurahHujanRiau
  };
})();
