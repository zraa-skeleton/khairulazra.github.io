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
  }

  function logoutAdmin() {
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
    const res = await fetch(`${cfg.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: {
        apikey: cfg.SUPABASE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    let data = {};
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok || !data.access_token) {
      logoutAdmin();
      throw new Error("Sesi admin kedaluwarsa. Silakan login ulang.");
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
    if (!perluSegar) return session;
    if (!session.refresh_token) {
      logoutAdmin();
      throw new Error("Sesi admin kedaluwarsa. Silakan login ulang.");
    }
    if (!adminRefreshPromise) {
      adminRefreshPromise = refreshAdminSession(session).finally(() => {
        adminRefreshPromise = null;
      });
    }
    return await adminRefreshPromise;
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
    for (const path of jalur) {
      try {
        const res = await fetch(`${path}?t=${Date.now()}`);
        if (!res.ok) continue;
        const json = await res.json();
        const features = json.features || [];
        return {
          hotspot: features.filter((f) => f.properties && f.properties.jenis === "kebakaran"),
          banjirSatelit: features.filter((f) => f.properties && f.properties.jenis === "banjir_satelit")
        };
      } catch (_) {}
    }
    return { hotspot: [], banjirSatelit: [] };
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
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation&timezone=Asia%2FJakarta`;
          const res = await fetch(url);
          if (!res.ok) return;
          const json = await res.json();
          const curr = json.current || {};
          hasil[wilayah] = {
            precip: Number(curr.precipitation ?? 0),
            temp: curr.temperature_2m
          };
        } catch (_) {}
      })
    );

    return hasil;
  }

  window.PetaRiauData = {
    getReporterKey,
    getAdminSession,
    loginAdmin,
    logoutAdmin,
    fetchBatasWilayah,
    fetchDataBencanaGeoJSON,
    fetchLaporanBanjirSupabase,
    fetchSemuaLaporanAdminSupabase,
    updateStatusLaporanBanjirSupabase,
    kirimLaporanBanjirSupabase,
    hapusLaporanBanjirSupabase,
    fetchCurahHujanRiau
  };
})();
