(function () {
  // Fase C — akun database Supabase (opsional).
  // Halaman publik ini statis (GitHub Pages), jadi modul ini berbicara langsung
  // ke Supabase Auth + PostgREST dari browser memakai anon key publik dari
  // config.js. Anon key aman terekspos di frontend karena Row Level Security
  // (lihat supabase/schema.sql) membatasi setiap baris hanya untuk pemiliknya.
  // AI sistem: kunci provider AI hanya ada di secret Edge Function ai-proxy
  // (tidak pernah di repo, database, atau browser). Modul ini hanya mengirim
  // access token user yang sedang login ke fungsi tersebut.
  const cfg = window.ContentAutomatorConfig || {};
  const SESSION_KEY = cfg.STORAGE_SUPABASE_SESSION_KEY || "ca_supabase_session_v1";

  function isConfigured() {
    return !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  }

  function baseUrl() {
    return String(cfg.SUPABASE_URL || "").replace(/\/+$/, "");
  }

  function el(id) {
    try {
      return document.getElementById(id);
    } catch (_) {
      return null;
    }
  }

  function nilai(id) {
    const node = el(id);
    return node ? String(node.value || "").trim() : "";
  }

  function toast(msg) {
    if (window.showAppToast) window.showAppToast(msg);
  }

  function makeError(message) {
    const err = new Error(message);
    err.userMessage = message;
    return err;
  }

  function friendlyMessage(err, fallback) {
    if (err && err.userMessage) return err.userMessage;
    if (err && err.message && err.message.indexOf("Failed to fetch") === -1) return err.message;
    return fallback || "Tidak dapat menghubungi server akun. Periksa koneksi internet Anda.";
  }

  // --- Sesi -----------------------------------------------------------------
  let session = loadSession();

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && parsed.access_token && parsed.user && parsed.user.id) return parsed;
    } catch (_) {}
    return null;
  }

  function saveSession() {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function setSessionFromAuth(resp) {
    if (!resp || !resp.access_token) return null;
    session = {
      access_token: resp.access_token,
      refresh_token: resp.refresh_token || "",
      expires_at_ms: resp.expires_in ? Date.now() + Number(resp.expires_in) * 1000 : 0,
      user: resp.user
        ? { id: resp.user.id, email: resp.user.email || "" }
        : session && session.user
          ? session.user
          : null
    };
    saveSession();
    updateUI();
    notifyChange();
    return session;
  }

  function clearSession() {
    session = null;
    saveSession();
    clearProjectList();
    updateUI();
    notifyChange();
  }

  function notifyChange() {
    try {
      if (typeof CustomEvent !== "undefined" && window.dispatchEvent) {
        window.dispatchEvent(new CustomEvent("content-account-changed", { detail: { signedIn: isSignedIn() } }));
      }
    } catch (_) {}
  }

  function getUser() {
    return session && session.user ? session.user : null;
  }

  function isSignedIn() {
    return !!getUser();
  }

  // --- HTTP -----------------------------------------------------------------
  async function request(path, options) {
    const opts = options || {};
    const headers = {
      apikey: cfg.SUPABASE_ANON_KEY || "",
      "Content-Type": "application/json"
    };
    if (opts.auth && session && session.access_token) {
      headers.Authorization = "Bearer " + session.access_token;
    }
    if (opts.prefer) headers.Prefer = opts.prefer;
    let resp;
    try {
      resp = await fetch(baseUrl() + path, {
        method: opts.method || "GET",
        headers,
        body: opts.body != null ? JSON.stringify(opts.body) : undefined
      });
    } catch (_) {
      throw makeError("Tidak dapat menghubungi server akun. Periksa koneksi internet Anda, lalu coba lagi.");
    }
    let data = null;
    try {
      const text = await resp.text();
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = null;
    }
    if (!resp.ok) {
      const msg = (data && (data.msg || data.message || data.error_description || data.error)) || "";
      if (resp.status === 400 && /Invalid login credentials/i.test(String(msg))) {
        throw makeError("Email atau kata sandi salah. Hanya akun yang sudah dibuat pemilik di database yang dapat masuk ke halaman ini.");
      }
      if (resp.status === 401) {
        throw makeError("Sesi akun kedaluwarsa. Silakan masuk lagi.");
      }
      if (resp.status === 404 && (/PGRST205/.test(String(msg)) || /Could not find the table/i.test(String(msg)))) {
        if (typeof console !== "undefined" && console.error) console.error("[ContentAutomator] Tabel database belum tersedia:", msg);
        throw makeError("Database akun belum siap di server. Coba lagi nanti; data Anda tetap tersimpan lokal di perangkat ini.");
      }
      if (resp.status === 404 && (/PGRST202/.test(String(msg)) || /Could not find the function/i.test(String(msg)))) {
        if (typeof console !== "undefined" && console.error) console.error("[ContentAutomator] Fungsi database belum tersedia:", msg);
        throw makeError("Menu hapus akun belum tersedia. Hubungi pemilik situs untuk menghapus akun Anda.");
      }
      throw makeError(msg ? "Server akun menolak permintaan: " + String(msg).slice(0, 160) : "Server akun mengembalikan kesalahan " + resp.status + ".");
    }
    return data;
  }

  async function refreshSessionIfNeeded(force) {
    if (!session) return null;
    const hampirKedaluwarsa = session.expires_at_ms && session.expires_at_ms - Date.now() < 60000;
    if (!force && !hampirKedaluwarsa) return session;
    if (!session.refresh_token) return session;
    try {
      const resp = await request("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        body: { refresh_token: session.refresh_token }
      });
      setSessionFromAuth(resp);
    } catch (_) {
      // Token lama tetap dipakai apa adanya; kegagalan refresh akan terlihat
      // sebagai error 401 yang jelas pada panggilan berikutnya.
    }
    return session;
  }

  function requireReady() {
    if (!isConfigured()) {
      throw makeError("Akun cloud belum dikonfigurasi pemilik situs. Data Anda tetap tersimpan lokal di perangkat ini.");
    }
    if (!isSignedIn()) {
      throw makeError("Masuk dulu untuk memakai penyimpanan akun. Tanpa masuk, semua fitur tetap berjalan dengan data lokal.");
    }
  }

  async function db(path, method, body, prefer) {
    requireReady();
    await refreshSessionIfNeeded();
    try {
      return await request("/rest/v1/" + path, { method: method || "GET", body, auth: true, prefer });
    } catch (err) {
      // Token bisa kedaluwarsa di tengah sesi (mis. refresh terjadwal gagal
      // sekali). Paksa satu refresh lalu coba ulang tepat satu kali sebelum
      // menyerah dengan pesan sesi kedaluwarsa yang jelas.
      const pesan = String((err && err.userMessage) || (err && err.message) || "");
      if (/kedaluwarsa/i.test(pesan) && session && session.refresh_token) {
        await refreshSessionIfNeeded(true);
        return request("/rest/v1/" + path, { method: method || "GET", body, auth: true, prefer });
      }
      throw err;
    }
  }

  // --- Auth -----------------------------------------------------------------
  async function signIn(email, password) {
    if (!isConfigured()) throw makeError("Akun cloud belum dikonfigurasi pemilik situs.");
    const resp = await request("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email, password }
    });
    setSessionFromAuth(resp);
    clearProjectList();
    return getUser();
  }

  // Pendaftaran pengguna baru sengaja tidak tersedia di UI: hanya akun yang
  // sudah dibuat pemilik di Supabase Auth yang dapat masuk (signIn di atas).
  async function signOut() {
    try {
      if (session && isConfigured()) {
        await request("/auth/v1/logout", { method: "POST", auth: true, body: {} });
      }
    } catch (_) {
      // Keluar lokal tetap dilakukan walau server tidak menjawab.
    }
    clearSession();
  }

  // --- Sinkronisasi data ------------------------------------------------------
  function scheduleToRow(item, userId) {
    return {
      user_id: userId,
      schedule_id: String(item.id || ""),
      tanggal: item.tanggal || null,
      platform: item.platform || "",
      produk: item.produk || "",
      harga: item.harga || "",
      brand: item.brand || "",
      pic: item.pic || "",
      caption: item.caption || "",
      status: item.status || "scheduled",
      metadata: {
        kategori: item.kategori || "",
        varianLayout: item.varianLayout || "",
        varianPalet: item.varianPalet || "",
        sumberCaption: item.sumberCaption || "",
        sumberPoster: item.sumberPoster || "",
        providerAi: item.providerAi || "",
        modelTeks: item.modelTeks || "",
        providerGambar: item.providerGambar || "",
        modelGambar: item.modelGambar || "",
        aiMood: item.aiMood || "",
        aiRationale: item.aiRationale || ""
      }
    };
  }

  function rowToSchedule(row) {
    const meta = row && row.metadata && typeof row.metadata === "object" ? row.metadata : {};
    return Object.assign({}, meta, {
      id: row.schedule_id,
      tanggal: row.tanggal || "",
      platform: row.platform || "",
      produk: row.produk || "",
      harga: row.harga || "",
      brand: row.brand || "",
      pic: row.pic || "",
      caption: row.caption || "",
      status: row.status || "scheduled",
      updatedAt: row.updated_at || ""
    });
  }

  async function saveBrandKit(data) {
    requireReady();
    const uid = getUser().id;
    const nama = data.brand || data.kategori || "Brand Kit";
    // Perbarui Brand Kit terbaru agar tidak menumpuk baris baru setiap simpan.
    const existing = await db(
      "brand_kits?user_id=eq." + encodeURIComponent(uid) + "&select=id&order=created_at.desc&limit=1",
      "GET"
    );
    if (existing && existing[0]) {
      const rows = await db(
        "brand_kits?id=eq." + encodeURIComponent(existing[0].id),
        "PATCH",
        { name: nama, data },
        "return=representation"
      );
      return rows && rows[0] ? rows[0] : null;
    }
    const rows = await db("brand_kits", "POST", { user_id: uid, name: nama, data });
    return rows && rows[0] ? rows[0] : null;
  }

  async function listBrandKits() {
    requireReady();
    return db(
      "brand_kits?user_id=eq." +
        encodeURIComponent(getUser().id) +
        "&select=id,name,data,created_at&order=created_at.desc",
      "GET"
    );
  }

  async function deleteBrandKit(id) {
    requireReady();
    if (!id) throw makeError("ID Brand Kit kosong.");
    await db(
      "brand_kits?id=eq." +
        encodeURIComponent(id) +
        "&user_id=eq." +
        encodeURIComponent(getUser().id),
      "DELETE",
      null,
      "return=minimal"
    );
  }

  async function loadLatestBrandKit() {
    requireReady();
    const rows = await db("brand_kits?user_id=eq." + encodeURIComponent(getUser().id) + "&order=created_at.desc&limit=1", "GET");
    return rows && rows[0] ? rows[0] : null;
  }

  async function syncSchedules(list) {
    requireReady();
    const uid = getUser().id;
    const rows = (list || []).filter((s) => s && s.id).map((s) => scheduleToRow(s, uid));
    if (!rows.length) return [];
    return db("schedules?on_conflict=user_id,schedule_id", "POST", rows, "resolution=merge-duplicates,return=representation");
  }

  async function loadSchedulesCloud() {
    requireReady();
    const rows = await db("schedules?user_id=eq." + encodeURIComponent(getUser().id) + "&order=tanggal.asc", "GET");
    return (rows || []).filter((r) => r && r.schedule_id).map(rowToSchedule);
  }

  // --- Sinkronisasi otomatis (Sync v1) ---------------------------------------
  // Saat masuk (atau sesi dipulihkan), data akun ditarik lalu digabung dengan
  // data perangkat. Tidak ada penghapusan otomatis dari akun; konflik jadwal
  // dipertahankan di perangkat dan dilaporkan ke pengguna.
  const statusSinkron = { jadwal: 0, proyek: 0, brand: 0, waktu: "" };
  let sedangSinkron = false;
  let brandKitAkunTerakhir = null;
  let timerSyncOtomatis = null;

  // Penanda jadwal yang dihapus pengguna. Disimpan per akun sampai DELETE ke
  // Supabase berhasil, agar auto-sync tidak memunculkan kembali jadwal itu.
  const KUNCI_TOMBSTONE = "ca_schedule_tombstones_v1";

  function bacaTombstone() {
    try {
      const raw = localStorage.getItem(KUNCI_TOMBSTONE);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function simpanTombstone(map) {
    try {
      localStorage.setItem(KUNCI_TOMBSTONE, JSON.stringify(map || {}));
    } catch (_) {}
  }

  function daftarTombstone() {
    if (!isSignedIn()) return {};
    const map = bacaTombstone();
    const uid = getUser().id;
    return map[uid] && typeof map[uid] === "object" ? map[uid] : {};
  }

  function catatTombstone(id) {
    if (!id || !isSignedIn()) return;
    const map = bacaTombstone();
    const uid = getUser().id;
    map[uid] = map[uid] && typeof map[uid] === "object" ? map[uid] : {};
    map[uid][String(id)] = Date.now();
    simpanTombstone(map);
  }

  function hapusTombstone(id) {
    if (!id || !isSignedIn()) return;
    const map = bacaTombstone();
    const uid = getUser().id;
    if (map[uid] && map[uid][String(id)]) {
      delete map[uid][String(id)];
      if (!Object.keys(map[uid]).length) delete map[uid];
      simpanTombstone(map);
    }
  }

  function bersihkanTombstone() {
    if (!isSignedIn()) return;
    const map = bacaTombstone();
    delete map[getUser().id];
    simpanTombstone(map);
  }

  window.catatJadwalDihapus = catatTombstone;
  window.hapusJadwalDihapus = hapusTombstone;

  // Sync v2-lite: jangan menunggu pengguna menekan tombol. Setiap perubahan
  // jadwal, tab kembali aktif, atau koneksi pulih dijadwalkan sekali dengan
  // jeda singkat. Aturan gabung tetap sama (tidak menghapus data akun).
  function jadwalkanSyncOtomatis(delayMs) {
    if (!isConfigured() || !isSignedIn()) {
      perbaruiStatusJadwal("Lokal");
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      perbaruiStatusJadwal("Offline · di perangkat", "error");
      return;
    }
    perbaruiStatusJadwal("Menyimpan…", "busy");
    clearTimeout(timerSyncOtomatis);
    timerSyncOtomatis = setTimeout(async () => {
      timerSyncOtomatis = null;
      if (sedangSinkron) {
        jadwalkanSyncOtomatis(800);
        return;
      }
      const hasil = await sinkronisasiAkun({ diam: true }).catch(() => null);
      if (hasil && !hasil.error) perbaruiStatusJadwal("Tersimpan " + jamSingkat(), "ok");
      else if (hasil && hasil.error) perbaruiStatusJadwal("Gagal sinkron", "error");
    }, typeof delayMs === "number" ? delayMs : 600);
  }

  function jamSingkat(nilai) {
    try {
      const d = nilai ? new Date(nilai) : new Date();
      if (isNaN(d.getTime())) return "";
      return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    } catch (_) {
      return "";
    }
  }

  // Status ringkas di halaman Jadwal: lokal, menyimpan, tersimpan, offline.
  function perbaruiStatusJadwal(teks, jenis) {
    const node = el("jadwalSyncStatus");
    if (!node) return;
    node.textContent = teks;
    node.classList.remove("stat-ok", "is-busy", "is-error");
    if (jenis === "ok") node.classList.add("stat-ok");
    else if (jenis === "busy") node.classList.add("is-busy");
    else if (jenis === "error") node.classList.add("is-error");
  }

  function perbaruiStatusSinkron(pesan, jenis) {
    const target = [el("akunSyncStatus")].filter(Boolean);
    if (!target.length) return;
    target.forEach((n) => n.classList.remove("is-busy", "is-error", "is-ok"));
    let teks = "";
    let kelas = "";
    if (!isSignedIn()) {
      teks = "Masuk untuk menyinkronkan data akun.";
    } else if (!pesan && typeof navigator !== "undefined" && navigator.onLine === false) {
      teks = "Offline — perubahan tetap tersimpan di perangkat ini.";
      kelas = "is-error";
    } else if (pesan) {
      teks = pesan;
      kelas = jenis ? "is-" + jenis : "";
    } else {
      let jam = "";
      if (statusSinkron.waktu) {
        const d = new Date(statusSinkron.waktu);
        if (!isNaN(d.getTime())) {
          jam = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
        }
      }
      teks =
        "Akun: " +
        statusSinkron.jadwal +
        " jadwal · " +
        statusSinkron.proyek +
        " proyek · " +
        statusSinkron.brand +
        " Brand Kit" +
        (jam ? " · tersinkron " + jam : "");
      kelas = "is-ok";
    }
    target.forEach((n) => {
      n.textContent = teks;
      if (kelas) n.classList.add(kelas);
    });
  }

  function tampilkanKonflikBrand(lokal, akun) {
    brandKitAkunTerakhir = akun;
    const box = el("akunBrandKonflik");
    const text = el("akunBrandKonflikText");
    const merge = window.ContentSyncMerge || {};
    if (text) {
      const ringkasAkun = merge.ringkasBrandKit ? merge.ringkasBrandKit(akun && akun.data) : (akun && akun.name) || "Brand Kit akun";
      const ringkasLokal = merge.ringkasBrandKit ? merge.ringkasBrandKit(lokal) : "formulir ini";
      text.textContent =
        "Brand Kit di akun berbeda dari formulir ini. Akun: " + ringkasAkun + ". Lokal: " + ringkasLokal + ".";
    }
    if (box) box.hidden = false;
  }

  function sembunyikanKonflikBrand() {
    brandKitAkunTerakhir = null;
    const box = el("akunBrandKonflik");
    if (box) box.hidden = true;
  }

  window.pakaiBrandKitAkun = function () {
    if (!brandKitAkunTerakhir || !brandKitAkunTerakhir.data) return;
    terapkanBrandKit(brandKitAkunTerakhir.data);
    sembunyikanKonflikBrand();
    toast("Brand Kit dari akun dipakai di formulir.");
  };

  window.pertahankanBrandKitLokal = function () {
    sembunyikanKonflikBrand();
    toast("Formulir dipertahankan. Simpan Brand Kit ke akun bila ingin menggantinya di sana.");
  };

  async function sinkronisasiAkun(opts) {
    const diam = !!(opts && opts.diam);
    if (!isConfigured() || !isSignedIn() || sedangSinkron) return null;
    sedangSinkron = true;
    perbaruiStatusSinkron("Menyinkronkan data akun…", "busy");
    const ringkas = { jadwal: 0, proyek: 0, brand: 0, ditarik: 0, konflik: 0, demoDiabaikan: 0, error: "" };
    try {
      const merge = window.ContentSyncMerge || {};

      // 1) Jadwal: tarik dari akun, gabung per ID, lalu dorong hasil gabungan.
      const lokal = window.ContentScheduler ? window.ContentScheduler.getSchedules() : [];
      const tombstones = daftarTombstone();
      const awan = await loadSchedulesCloud();
      const awanBersih = merge.saringTombstone
        ? merge.saringTombstone(awan, tombstones)
        : awan.filter((s) => !tombstones[String((s && s.id) || "")]);
      if (merge.gabungJadwal && window.ContentScheduler) {
        const hasil = merge.gabungJadwal(lokal, awanBersih);
        window.ContentScheduler.replaceSchedules(hasil.daftar, { pertahankanFilter: true });
        if (hasil.daftar.length) await syncSchedules(hasil.daftar);
        // Penghapusan lokal ikut diselesaikan di akun; tombstone baru dilepas
        // setelah DELETE berhasil agar tidak muncul lagi saat sync berikutnya.
        for (const id of Object.keys(tombstones)) {
          try {
            await db(
              "schedules?user_id=eq." +
                encodeURIComponent(getUser().id) +
                "&schedule_id=eq." +
                encodeURIComponent(id),
              "DELETE",
              null,
              "return=minimal"
            );
            hapusTombstone(id);
          } catch (_) {}
        }
        ringkas.ditarik = hasil.ditarik;
        ringkas.konflik = hasil.konflik;
        ringkas.demoDiabaikan = hasil.demoDiabaikan;
        ringkas.jadwal = hasil.daftar.length;
      } else {
        ringkas.jadwal = awan.length;
      }

      // 2) Brand Kit: muat otomatis bila formulir masih kosong. Bila keduanya
      // berisi dan berbeda, tampilkan pilihan — jangan menimpa diam-diam.
      const uid = encodeURIComponent(getUser().id);
      const brandRows = await db(
        "brand_kits?user_id=eq." + uid + "&select=id,name,data,created_at&order=created_at.desc",
        "GET"
      );
      ringkas.brand = Array.isArray(brandRows) ? brandRows.length : 0;
      renderBrandKitList(brandRows);
      const brandAkun = brandRows && brandRows[0];
      if (brandAkun && brandAkun.data) {
        const brandLokal = bacaBrandDariForm();
        if (merge.brandLokalKosong && merge.brandLokalKosong(brandLokal)) {
          terapkanBrandKit(brandAkun.data);
          sembunyikanKonflikBrand();
        } else if (merge.samaBrandKit && !merge.samaBrandKit(brandLokal, brandAkun.data)) {
          tampilkanKonflikBrand(brandLokal, brandAkun);
        } else {
          sembunyikanKonflikBrand();
        }
      }

      // 3) Riwayat proyek: langsung dimuat agar panel tidak kosong setelah masuk.
      const proyek = await loadProjects();
      renderProjectList(proyek);
      ringkas.proyek = proyek.length;

      statusSinkron.jadwal = ringkas.jadwal;
      statusSinkron.proyek = ringkas.proyek;
      statusSinkron.brand = ringkas.brand;
      statusSinkron.waktu = new Date().toISOString();
    } catch (err) {
      ringkas.error = friendlyMessage(err, "Gagal menyinkronkan data akun.");
      perbaruiStatusSinkron("Sinkron gagal: " + String(ringkas.error).slice(0, 120), "error");
      perbaruiStatusJadwal("Gagal sinkron", "error");
      if (!diam) toast(ringkas.error);
    } finally {
      sedangSinkron = false;
    }
    if (!ringkas.error) {
      perbaruiStatusSinkron();
      perbaruiStatusJadwal("Tersimpan " + jamSingkat(statusSinkron.waktu), "ok");
      if (!diam) {
        toast(
          "Sinkron selesai: " +
            ringkas.jadwal +
            " jadwal, " +
            ringkas.proyek +
            " proyek, " +
            ringkas.brand +
            " Brand Kit." +
            (ringkas.konflik
              ? " " + ringkas.konflik + " jadwal berbeda dipertahankan versi perangkat ini."
              : "")
        );
      }
    }
    return ringkas;
  }

  // Dipakai saat login dan saat sesi lama dipulihkan (app.js memanggil setelah
  // jadwal lokal siap).
  window.sinkronisasiAkunAwal = sinkronisasiAkun;
  window.sinkronkanJadwalSekarang = function () {
    return sinkronisasiAkun();
  };

  async function saveProject(project) {
    requireReady();
    const scheduleId = project && project.scheduleId ? String(project.scheduleId) : "";
    const payload = {
      user_id: getUser().id,
      title: project.produk || "Proyek tanpa judul",
      data: project
    };
    if (!scheduleId) {
      const rows = await db("projects", "POST", payload);
      return rows && rows[0] ? rows[0] : null;
    }
    // Anti-duplikat: satu baris proyek per jadwal. Generate ulang atas
    // jadwal yang sama memperbarui barisnya (kolom schedule_id + unique
    // (user_id, schedule_id) di schema.sql).
    const payloadUpsert = Object.assign({}, payload, { schedule_id: scheduleId });
    try {
      const rows = await db(
        "projects?on_conflict=user_id,schedule_id",
        "POST",
        payloadUpsert,
        "resolution=merge-duplicates,return=representation"
      );
      return rows && rows[0] ? rows[0] : null;
    } catch (err) {
      const pesan = String((err && err.userMessage) || (err && err.message) || "");
      if (!/schedule_id|ON CONFLICT|unique|PGRST204/i.test(pesan)) throw err;
      // Fallback berlapis untuk database live yang migrasinya (kolom/index)
      // belum dijalankan di SQL Editor: cari baris yang ada lalu PATCH,
      // atau INSERT biasa. Bila kolomnya sendiri belum ada, simpan tanpa
      // schedule_id — isi data JSON tetap memuat scheduleId untuk dirujuk.
      try {
        const uid = getUser().id;
        const existing = await db(
          "projects?user_id=eq." +
            encodeURIComponent(uid) +
            "&schedule_id=eq." +
            encodeURIComponent(scheduleId) +
            "&select=id&limit=1",
          "GET"
        );
        if (existing && existing[0]) {
          const rows = await db(
            "projects?id=eq." + encodeURIComponent(existing[0].id),
            "PATCH",
            { title: payload.title, data: payload.data },
            "return=representation"
          );
          return rows && rows[0] ? rows[0] : null;
        }
        const rows = await db("projects", "POST", payloadUpsert, "return=representation");
        return rows && rows[0] ? rows[0] : null;
      } catch (err2) {
        const pesan2 = String((err2 && err2.userMessage) || (err2 && err2.message) || "");
        if (!/schedule_id/i.test(pesan2)) throw err2;
        const rows = await db("projects", "POST", payload, "return=representation");
        return rows && rows[0] ? rows[0] : null;
      }
    }
  }

  // Perbarui data satu proyek milik pemanggil (setelah regenerate/ganti
  // varian/caption). RLS + filter user_id menjaga kepemilikan baris.
  async function updateProject(id, data) {
    requireReady();
    if (!id) throw makeError("ID proyek kosong.");
    const rows = await db(
      "projects?id=eq." + encodeURIComponent(id) + "&user_id=eq." + encodeURIComponent(getUser().id),
      "PATCH",
      { data: data || {} },
      "return=representation"
    );
    return rows && rows[0] ? rows[0] : null;
  }

  async function loadProjects(limit) {
    requireReady();
    const uid = encodeURIComponent(getUser().id);
    const rows = await db(
      "projects?user_id=eq." + uid + "&order=created_at.desc&limit=" + encodeURIComponent(limit || 50),
      "GET"
    );
    return rows || [];
  }

  async function deleteProject(id) {
    requireReady();
    if (!id) throw makeError("ID proyek kosong.");
    await db(
      "projects?id=eq." + encodeURIComponent(id) + "&user_id=eq." + encodeURIComponent(getUser().id),
      "DELETE",
      null,
      "return=minimal"
    );
  }

  // Seluruh data cloud milik pengguna (bukan API key, bukan token sesi).
  async function fetchAllAccountData() {
    requireReady();
    const uid = encodeURIComponent(getUser().id);
    const [brandKits, projects, schedules] = await Promise.all([
      db("brand_kits?user_id=eq." + uid + "&order=created_at.desc", "GET"),
      db("projects?user_id=eq." + uid + "&order=created_at.desc", "GET"),
      db("schedules?user_id=eq." + uid + "&order=tanggal.asc", "GET")
    ]);
    return {
      aplikasi: "Content Automator",
      versi: cfg.APP_VERSION || "",
      dieksporPada: new Date().toISOString(),
      akun: { id: getUser().id, email: getUser().email || "" },
      catatan: "Ekspor ini tidak memuat API key, kata sandi, atau token sesi.",
      brand_kits: brandKits || [],
      projects: projects || [],
      schedules: schedules || []
    };
  }

  async function deleteAllCloudData() {
    requireReady();
    const uid = encodeURIComponent(getUser().id);
    await db("schedules?user_id=eq." + uid, "DELETE", null, "return=minimal");
    await db("projects?user_id=eq." + uid, "DELETE", null, "return=minimal");
    await db("brand_kits?user_id=eq." + uid, "DELETE", null, "return=minimal");
    bersihkanTombstone();
  }

  async function deleteAccount() {
    requireReady();
    // RPC security definer di schema.sql; hanya menghapus akun pemanggil.
    await request("/rest/v1/rpc/delete_own_account", { method: "POST", body: {}, auth: true });
    bersihkanTombstone();
    clearSession();
  }

  // --- AI sistem (managed AI) ------------------------------------------------
  // Katalog provider dapat dibaca publik (hanya metadata, tanpa kunci).
  async function listAiProviders() {
    if (!isConfigured()) throw makeError("Akun cloud belum dikonfigurasi pemilik situs.");
    const rows = await request(
      "/rest/v1/ai_providers?enabled=eq.true&order=sort_order.asc&select=id,kind,label,model,notes"
    );
    return Array.isArray(rows) ? rows : [];
  }

  // Mengembalikan status izin akun untuk memakai AI sistem.
  async function checkAiAccess() {
    if (!isConfigured()) return { allowed: false, reason: "not-configured" };
    const usr = getUser();
    if (!usr || !usr.email) return { allowed: false, reason: "signed-out" };
    try {
      await refreshSessionIfNeeded();
      const rows = await request(
        "/rest/v1/app_access?select=email&email=eq." + encodeURIComponent(usr.email.toLowerCase()),
        { auth: true }
      );
      return Array.isArray(rows) && rows.length
        ? { allowed: true, reason: "allowed" }
        : { allowed: false, reason: "not-listed" };
    } catch (err) {
      return {
        allowed: false,
        reason: "error",
        message: friendlyMessage(err, "Tidak dapat memeriksa izin akun.")
      };
    }
  }

  // Satu-satunya jalur panggilan AI eksternal. Kunci provider tetap di server.
  async function callAiProxy(payload) {
    requireReady();
    await refreshSessionIfNeeded();
    if (!session || !session.access_token) throw makeError("Sesi akun tidak tersedia. Masuk lagi.");
    const fn = cfg.AI_PROXY_FUNCTION || "ai-proxy";
    let resp;
    try {
      resp = await fetch(baseUrl() + "/functions/v1/" + fn, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.SUPABASE_ANON_KEY || "",
          Authorization: "Bearer " + session.access_token
        },
        body: JSON.stringify(payload || {})
      });
    } catch (err) {
      // fetch hanya throw bila browser tidak mendapat respons HTTP yang bisa
      // dibaca sama sekali. Penyebab tersering BUKAN internet pengguna:
      // Edge Function belum di-deploy, di-deploy dengan verify_jwt sehingga
      // preflight CORS (OPTIONS) ditolak, atau origin belum diizinkan.
      const detail = [err && err.name, err && err.message].filter(Boolean).join(": ");
      if (typeof console !== "undefined" && console.error) {
        console.error("[ContentAutomator] Gagal menghubungi Edge Function " + fn, detail || err);
      }
      if (err && err.name === "AbortError") {
        throw makeError(
          "Layanan AI terlalu lama merespons dan dibatalkan. Coba lagi sebentar lagi." +
            (detail ? " (" + detail + ")" : "")
        );
      }
      throw makeError(
        "Layanan AI di server situs tidak terjangkau dari browser. Penyebab umumnya ada di sisi server " +
          "(layanan AI belum aktif atau pengaturannya menolak browser), bukan koneksi internet Anda. " +
          "Pemilik situs dapat memeriksanya di dashboard Supabase; detail teknis ada di console browser (Network > " + fn + ")." +
          (detail ? " Detail: " + detail : "")
      );
    }
    let data = null;
    try {
      const text = await resp.text();
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = null;
    }
    if (!resp.ok) {
      let msg = (data && (data.error || data.message)) || "";
      if (!msg && resp.status === 404) {
        msg =
          "Fungsi AI (" + fn + ") belum ditemukan di server situs (HTTP 404). " +
          "Pemilik situs perlu mengaktifkannya di dashboard Supabase, lalu coba lagi.";
      } else if (!msg && (resp.status === 401 || resp.status === 403)) {
        msg =
          "Sesi atau izin akun ditolak fungsi AI (HTTP " + resp.status + "). " +
          "Masuk ulang dan pastikan akun Anda termasuk daftar yang diizinkan memakai AI sistem.";
      } else if (!msg) {
        msg = "Layanan AI mengembalikan kesalahan " + resp.status + ".";
      } else if (resp.status === 404) {
        msg += " Fungsi AI belum ditemukan di server situs (HTTP 404) — pemilik situs perlu mengaktifkannya di dashboard Supabase.";
      }
      throw makeError(String(msg).slice(0, 420));
    }
    return data;
  }

  // --- UI ---------------------------------------------------------------------
  function setDisabled(id, disabled) {
    const node = el(id);
    if (node) node.disabled = !!disabled;
  }

  function updateUI() {
    const conf = isConfigured();
    const usr = getUser();
    const statusEl = el("akunStatusText");
    if (statusEl) {
      statusEl.textContent = !conf
        ? "Akun cloud belum dikonfigurasi pemilik situs. Semua data tetap tersimpan lokal di perangkat ini; fitur akun akan aktif setelah pemilik menyelesaikannya."
        : usr
          ? "Masuk sebagai " + (usr.email || usr.id) + ". Brand Kit, jadwal, dan proyek hasil generate dapat disimpan ke akun ini. AI sistem memakai kunci provider milik pemilik di server dan hanya untuk akun yang diizinkan."
          : "Belum masuk. Login bersifat opsional untuk menyimpan data dan wajib untuk AI Text/Image sistem. Mode DEMO dan WebLLM tetap berjalan tanpa akun.";
    }
    const sidebarEl = el("sidebarAkunStatus");
    if (sidebarEl) {
      sidebarEl.textContent = !conf ? "Akun cloud belum aktif" : usr ? usr.email || "Masuk" : "Belum masuk";
    }
    setDisabled("inpAkunEmail", !conf);
    setDisabled("inpAkunPassword", !conf);
    setDisabled("btnMasukAkun", !conf);
    const cloudReady = conf && !!usr;
    setDisabled("btnSimpanBrandCloud", !cloudReady);
    setDisabled("btnMuatBrandCloud", !cloudReady);
    setDisabled("btnSyncJadwalCloud", !cloudReady);
    setDisabled("btnMuatJadwalCloud", !cloudReady);
    setDisabled("btnMuatProyekCloud", !cloudReady);
    setDisabled("btnMuatBrandKitList", !cloudReady);
    setDisabled("btnEksporDataCloud", !cloudReady);
    setDisabled("btnHapusSemuaDataCloud", !cloudReady);
    setDisabled("btnHapusAkunCloud", !cloudReady);
    const proyekStatus = el("akunProyekStatus");
    if (proyekStatus && !usr) {
      proyekStatus.textContent = conf
        ? "Masuk untuk melihat riwayat proyek dan mengelola data akun."
        : "Akun cloud belum dikonfigurasi pemilik situs.";
    }
    const keluarBtn = el("btnKeluarAkun");
    if (keluarBtn) keluarBtn.style.display = usr ? "" : "none";
    const keluarBtn2 = el("btnKeluarAkunLainnya");
    if (keluarBtn2) keluarBtn2.style.display = usr ? "" : "none";
    const emailLain = el("lainnyaAkunEmail");
    if (emailLain) emailLain.textContent = usr ? usr.email || usr.id : "Belum masuk";
    const subLain = el("lainnyaAkunSub");
    if (subLain) subLain.textContent = usr ? "Ketuk untuk kelola akun" : "Masuk untuk menyimpan data";
    const avatarLain = el("lainnyaAvatar");
    if (avatarLain) avatarLain.textContent = usr ? String(usr.email || "A").slice(0, 2).toUpperCase() : "?";
    if (!usr) {
      sembunyikanKonflikBrand();
      perbaruiStatusSinkron();
      brandKitCache = [];
      const brandWrap = el("daftarBrandKitAkun");
      if (brandWrap) brandWrap.innerHTML = "";
      const brandStatus = el("statusBrandKitAkun");
      if (brandStatus) brandStatus.textContent = "Masuk ke akun untuk melihat Brand Kit tersimpan.";
    } else if (!statusSinkron.waktu) {
      perbaruiStatusSinkron("Sesi aktif. Menyiapkan sinkronisasi…");
    } else {
      perbaruiStatusSinkron();
    }
    if (!conf || !usr) perbaruiStatusJadwal("Lokal");
    else if (!statusSinkron.waktu) perbaruiStatusJadwal("Siap sinkron");
    else perbaruiStatusJadwal("Tersimpan " + jamSingkat(statusSinkron.waktu), "ok");
  }

  async function withBusy(id, busyText, fn) {
    const btn = el(id);
    let teksLama = "";
    if (btn) {
      teksLama = btn.textContent;
      btn.disabled = true;
      btn.textContent = busyText;
    }
    try {
      return await fn();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = teksLama || btn.textContent;
      }
      updateUI();
    }
  }

  window.masukAkun = async function (event) {
    if (event) event.preventDefault();
    const email = nilai("inpAkunEmail");
    const password = nilai("inpAkunPassword");
    if (!email || !password) {
      toast("Isi email dan kata sandi terlebih dahulu.");
      return;
    }
    try {
      await withBusy("btnMasukAkun", "Masuk…", () => signIn(email, password));
      toast("Berhasil masuk sebagai " + email + ".");
      // Sync v1: tarik + gabung data akun otomatis setelah login.
      await sinkronisasiAkun();
    } catch (err) {
      toast(friendlyMessage(err, "Gagal masuk."));
    }
  };

  window.keluarAkun = async function () {
    await signOut();
    statusSinkron.jadwal = 0;
    statusSinkron.proyek = 0;
    statusSinkron.brand = 0;
    statusSinkron.waktu = "";
    perbaruiStatusSinkron();
    toast("Anda sudah keluar. Data lokal tetap ada di perangkat ini.");
  };

  function bacaBrandDariForm() {
    const pakaiWarna = el("inpPakaiWarnaBrand");
    const preset = window.ContentPaketPreset || {};
    return {
      brand: nilai("inpBrand"),
      kota: nilai("inpKota"),
      kategori: nilai("inpKategori"),
      cta: nilai("inpCta"),
      kontak: nilai("inpKontak"),
      warnaUtama: nilai("inpWarnaUtama") || "#7f1d1d",
      warnaAksen: nilai("inpWarnaAksen") || "#f87171",
      useBrandColors: !!(pakaiWarna && pakaiWarna.checked),
      contohGaya: nilai("inpContohGaya"),
      larangan: nilai("inpLarangan"),
      // Preset template Paket Harga ikut tersimpan di kolom JSONB brand_kits,
      // agar akun yang sama mendapat paket+ketentuan yang sama di perangkat lain.
      // Sumber utama adalah baris panel (bila sudah dibangun), bukan textarea.
      paketHarga:
        preset.bacaBarisPaket && preset.bacaBarisPaket().length
          ? preset.bacaBarisPaket()
          : preset.parsePaketDariTeks
            ? preset.parsePaketDariTeks(nilai("inpPaketHarga"))
            : [],
      ketentuan:
        preset.bacaBarisKetentuan && preset.bacaBarisKetentuan().length
          ? preset.bacaBarisKetentuan()
          : preset.parseKetentuanDariTeks
            ? preset.parseKetentuanDariTeks(nilai("inpKetentuan"))
            : [],
      templatePoster: nilai("inpTemplatePoster") || "",
      paketTema: nilai("inpPaketTema") || ""
    };
  }

  function terapkanBrandKit(data) {
    if (!data) return;
    const set = (id, v) => {
      const node = el(id);
      if (node && v != null) node.value = v;
    };
    set("inpBrand", data.brand);
    set("inpKota", data.kota);
    set("inpKategori", data.kategori);
    set("inpCta", data.cta);
    set("inpKontak", data.kontak);
    set("inpWarnaUtama", data.warnaUtama);
    set("inpWarnaAksen", data.warnaAksen);
    set("inpContohGaya", data.contohGaya);
    set("inpLarangan", data.larangan);
    const preset = window.ContentPaketPreset || {};
    if (Array.isArray(data.paketHarga) && data.paketHarga.length && preset.teksDariPaket) {
      set("inpPaketHarga", preset.teksDariPaket(data.paketHarga));
    }
    if (Array.isArray(data.ketentuan) && data.ketentuan.length) {
      set("inpKetentuan", preset.teksDariKetentuan ? preset.teksDariKetentuan(data.ketentuan) : data.ketentuan.join("\n"));
    }
    set("inpTemplatePoster", data.templatePoster || "");
    set("inpPaketTema", data.paketTema || "");
    // Baris panel dibangun dari textarea yang baru diisi agar UI khusus
    // Paket Harga mencerminkan Brand Kit yang dimuat.
    if (window.sinkronTeksKeBaris) window.sinkronTeksKeBaris();
    if (window.perbaruiValidasiTemplatePaket) window.perbaruiValidasiTemplatePaket();
    const pakaiWarna = el("inpPakaiWarnaBrand");
    if (pakaiWarna) pakaiWarna.checked = !!data.useBrandColors;
    if (window.perbaruiPratinjauBrand) window.perbaruiPratinjauBrand();
    if (window.renderVarianDariForm) window.renderVarianDariForm();
    if (window.tandaiBrandDirty) window.tandaiBrandDirty(false);
  }

  window.simpanBrandKitCloud = async function () {
    try {
      await withBusy("btnSimpanBrandCloud", "Menyimpan…", () => saveBrandKit(bacaBrandDariForm()));
      if (window.tandaiBrandDirty) window.tandaiBrandDirty(false);
      await window.muatDaftarBrandKit({ silent: true });
      statusSinkron.brand += 1;
      statusSinkron.waktu = new Date().toISOString();
      perbaruiStatusSinkron();
      sembunyikanKonflikBrand();
      toast("Brand Kit tersimpan ke akun Anda.");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal menyimpan Brand Kit."));
    }
  };

  window.muatBrandKitCloud = async function () {
    try {
      const row = await withBusy("btnMuatBrandCloud", "Memuat…", () => loadLatestBrandKit());
      if (!row || !row.data) {
        toast("Belum ada Brand Kit tersimpan di akun ini.");
        return;
      }
      terapkanBrandKit(row.data);
      toast("Brand Kit terakhir dari akun dimuat ke formulir.");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal memuat Brand Kit."));
    }
  };

  window.muatJadwalCloud = async function () {
    try {
      const merge = window.ContentSyncMerge || {};
      const tombstones = daftarTombstone();
      const semua = await withBusy("btnMuatJadwalCloud", "Memuat…", () => loadSchedulesCloud());
      const bersih = merge.saringTombstone
        ? merge.saringTombstone(semua || [], tombstones)
        : (semua || []).filter((s) => !tombstones[String((s && s.id) || "")]);
      const list = bersih.filter((s) => !(merge.adalahJadwalDemoLama && merge.adalahJadwalDemoLama(s)));
      if (!list.length) {
        toast("Belum ada jadwal tersimpan di akun ini.");
        return;
      }
      const yakin = window.confirm("Ganti jadwal lokal di perangkat ini dengan " + list.length + " jadwal dari akun Anda?");
      if (!yakin) return;
      if (window.ContentScheduler && window.ContentScheduler.replaceSchedules) {
        window.ContentScheduler.replaceSchedules(list);
      }
      statusSinkron.jadwal = list.length;
      statusSinkron.waktu = new Date().toISOString();
      perbaruiStatusSinkron();
      toast("Jadwal dari akun dimuat: " + list.length + " item.");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal memuat jadwal."));
    }
  };

  // --- Riwayat proyek & pengelolaan data akun (Fase E/F-05) -----------------
  let projectCache = [];

  function clearProjectList() {
    projectCache = [];
    const wrap = el("akunProjectList");
    if (wrap) wrap.innerHTML = "";
    const status = el("akunProyekStatus");
    if (status) status.textContent = "Riwayat proyek akun akan tampil di sini setelah dimuat.";
  }

  function formatTanggalAkun(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  }

  // Hanya data URL gambar yang dikenal yang boleh dipakai sebagai src.
  function thumbnailAman(src) {
    const v = String(src || "");
    return /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : "";
  }

  let filterProyekAktif = "";

  function renderProjectList(rows) {
    projectCache = Array.isArray(rows) ? rows : [];
    gambarDaftarProyek();
  }

  function gambarDaftarProyek() {
    const wrap = el("akunProjectList");
    const status = el("akunProyekStatus");
    if (!wrap) return;
    wrap.innerHTML = "";
    const tampil = projectCache.filter((row) => {
      if (!filterProyekAktif) return true;
      const data = row && row.data && typeof row.data === "object" ? row.data : {};
      const teks = [row.title, data.produk, data.caption, data.harga, data.platform].join(" ").toLowerCase();
      return teks.indexOf(filterProyekAktif) >= 0;
    });
    if (status) {
      status.textContent = projectCache.length
        ? filterProyekAktif
          ? tampil.length + " dari " + projectCache.length + " proyek cocok dengan pencarian."
          : projectCache.length + " proyek tersimpan di akun ini. Muat kembali ke Studio atau hapus per proyek."
        : "Belum ada proyek tersimpan di akun ini.";
    }
    tampil.forEach((row) => {
      const data = row && row.data && typeof row.data === "object" ? row.data : {};
      const card = document.createElement("article");
      card.className = "akun-project-card";

      const thumbSrc = thumbnailAman(data.thumbnail);
      if (thumbSrc) {
        const img = document.createElement("img");
        img.className = "akun-project-thumb";
        img.src = thumbSrc;
        img.alt = "Thumbnail poster proyek " + (row.title || "tanpa judul");
        img.loading = "lazy";
        card.appendChild(img);
      }

      const info = document.createElement("div");
      info.className = "akun-project-info";
      const title = document.createElement("strong");
      title.textContent = row.title || data.produk || "Proyek tanpa judul";
      const meta = document.createElement("span");
      meta.className = "akun-project-meta";
      meta.textContent = [formatTanggalAkun(row.created_at), data.platform || "", data.harga || ""].filter(Boolean).join(" • ");
      const snippet = document.createElement("span");
      snippet.className = "akun-project-snippet";
      const cap = String(data.caption || "").replace(/\s+/g, " ").trim();
      snippet.textContent = cap ? cap.slice(0, 160) + (cap.length > 160 ? "…" : "") : "Tanpa caption tersimpan.";
      info.appendChild(title);
      info.appendChild(meta);
      info.appendChild(snippet);
      card.appendChild(info);

      const actions = document.createElement("div");
      actions.className = "akun-project-actions";

      const btnMuat = document.createElement("button");
      btnMuat.type = "button";
      btnMuat.className = "btn-mini btn-accent";
      btnMuat.textContent = "Muat ke Studio";
      btnMuat.onclick = () => {
        if (window.muatProyekKeStudio) window.muatProyekKeStudio(row);
      };

      const btnHapus = document.createElement("button");
      btnHapus.type = "button";
      btnHapus.className = "btn-mini btn-reset";
      btnHapus.textContent = "Hapus";
      btnHapus.onclick = async () => {
        const yakin = window.confirm('Hapus proyek "' + (row.title || "tanpa judul") + '" dari akun? Tindakan ini tidak dapat dibatalkan.');
        if (!yakin) return;
        btnHapus.disabled = true;
        try {
          await deleteProject(row.id);
          toast("Proyek dihapus dari akun.");
          renderProjectList(projectCache.filter((r) => r.id !== row.id));
        } catch (err) {
          toast(friendlyMessage(err, "Gagal menghapus proyek."));
          btnHapus.disabled = false;
        }
      };

      actions.appendChild(btnMuat);
      actions.appendChild(btnHapus);
      card.appendChild(actions);
      wrap.appendChild(card);
    });
  }

  window.filterProyek = function () {
    const inp = el("inpCariProyek");
    filterProyekAktif = String(inp ? inp.value : "").toLowerCase().trim();
    gambarDaftarProyek();
  };

  // --- Daftar Brand Kit tersimpan (halaman Identitas Usaha) -----------------
  let brandKitCache = [];

  function renderBrandKitList(rows) {
    brandKitCache = Array.isArray(rows) ? rows : [];
    const wrap = el("daftarBrandKitAkun");
    const status = el("statusBrandKitAkun");
    if (!wrap) return;
    wrap.innerHTML = "";
    if (status) {
      status.textContent = brandKitCache.length
        ? brandKitCache.length + " Brand Kit tersimpan di akun ini. Yang terbaru dipakai otomatis saat formulir kosong."
        : "Belum ada Brand Kit tersimpan di akun ini.";
    }
    brandKitCache.forEach((row, i) => {
      const data = row && row.data && typeof row.data === "object" ? row.data : {};
      const card = document.createElement("article");
      card.className = "akun-project-card";
      const info = document.createElement("div");
      info.className = "akun-project-info";
      const title = document.createElement("strong");
      title.textContent = row.name || data.brand || "Brand Kit";
      if (i === 0) {
        const badge = document.createElement("span");
        badge.className = "status-tag";
        badge.textContent = "Terbaru";
        title.appendChild(document.createTextNode(" "));
        title.appendChild(badge);
      }
      const meta = document.createElement("span");
      meta.className = "akun-project-meta";
      const merge = window.ContentSyncMerge || {};
      const ringkas = merge.ringkasBrandKit ? merge.ringkasBrandKit(data) : data.brand || "";
      meta.textContent = [formatTanggalAkun(row.created_at), ringkas].filter(Boolean).join(" • ");
      info.appendChild(title);
      info.appendChild(meta);
      card.appendChild(info);

      const actions = document.createElement("div");
      actions.className = "akun-project-actions";
      const btnMuat = document.createElement("button");
      btnMuat.type = "button";
      btnMuat.className = "btn-mini btn-accent";
      btnMuat.textContent = "Muat";
      btnMuat.onclick = () => window.muatBrandKitKeForm(row.id);
      const btnHapus = document.createElement("button");
      btnHapus.type = "button";
      btnHapus.className = "btn-mini btn-reset";
      btnHapus.textContent = "Hapus";
      btnHapus.onclick = () => window.hapusBrandKitAkun(row.id, row.name);
      actions.appendChild(btnMuat);
      actions.appendChild(btnHapus);
      card.appendChild(actions);
      wrap.appendChild(card);
    });
  }

  window.muatDaftarBrandKit = async function (opts) {
    const silent = !!(opts && opts.silent);
    if (!isSignedIn()) {
      renderBrandKitList([]);
      const st = el("statusBrandKitAkun");
      if (st) st.textContent = "Masuk ke akun untuk melihat Brand Kit tersimpan.";
      return;
    }
    try {
      const rows = await listBrandKits();
      renderBrandKitList(rows);
      if (!silent) toast(rows.length ? rows.length + " Brand Kit dimuat." : "Belum ada Brand Kit tersimpan di akun ini.");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal memuat daftar Brand Kit."));
    }
  };

  window.muatBrandKitKeForm = function (id) {
    const row = brandKitCache.find((r) => r.id === id);
    if (!row || !row.data) return;
    terapkanBrandKit(row.data);
    toast("Brand Kit \u201c" + (row.name || "Brand Kit") + "\u201d dimuat ke formulir.");
  };

  window.hapusBrandKitAkun = async function (id, nama) {
    if (!id) return;
    const yakin = window.confirm(
      "Hapus Brand Kit \u201c" + (nama || "Brand Kit") + "\u201d dari akun? Tindakan ini tidak dapat dibatalkan."
    );
    if (!yakin) return;
    try {
      await deleteBrandKit(id);
      const rows = await listBrandKits();
      renderBrandKitList(rows);
      statusSinkron.brand = rows.length;
      perbaruiStatusSinkron();
      toast("Brand Kit dihapus dari akun.");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal menghapus Brand Kit."));
    }
  };

  window.muatRiwayatProyekCloud = async function (opts) {
    const silent = !!(opts && opts.silent);
    try {
      const rows = await withBusy("btnMuatProyekCloud", "Memuat…", () => loadProjects());
      renderProjectList(rows);
      if (!silent) toast(rows.length ? rows.length + " proyek dimuat dari akun." : "Belum ada proyek tersimpan di akun ini.");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal memuat riwayat proyek."));
    }
  };

  window.eksporDataAkunCloud = async function () {
    try {
      const data = await withBusy("btnEksporDataCloud", "Menyiapkan…", () => fetchAllAccountData());
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "content-automator-akun-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast("Data akun diunduh sebagai JSON (tanpa API key atau token).");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal mengekspor data akun."));
    }
  };

  window.hapusSemuaDataCloud = async function () {
    const usr = getUser();
    if (!usr) return;
    const yakin = window.confirm(
      "Hapus SEMUA data cloud akun " +
        (usr.email || usr.id) +
        " (Brand Kit, proyek, jadwal)? Akun tetap ada. Tindakan ini tidak dapat dibatalkan."
    );
    if (!yakin) return;
    try {
      await withBusy("btnHapusSemuaDataCloud", "Menghapus…", () => deleteAllCloudData());
      clearProjectList();
      statusSinkron.jadwal = 0;
      statusSinkron.proyek = 0;
      statusSinkron.brand = 0;
      statusSinkron.waktu = new Date().toISOString();
      perbaruiStatusSinkron();
      const st = el("akunProyekStatus");
      if (st) st.textContent = "Semua data cloud sudah dihapus. Akun tetap aktif.";
      toast("Semua data cloud dihapus. Akun Anda tetap aktif.");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal menghapus data cloud."));
    }
  };

  window.hapusAkunCloud = async function () {
    const usr = getUser();
    if (!usr) return;
    const email = usr.email || usr.id;
    const ketik = window.prompt(
      "Hapus akun " +
        email +
        " PERMANEN beserta seluruh data cloud? Akun Supabase akan dihapus dan tidak dapat dipulihkan.\n\nKetik HAPUS untuk melanjutkan."
    );
    if (ketik !== "HAPUS") {
      toast("Penghapusan akun dibatalkan.");
      return;
    }
    const yakin = window.confirm("Konfirmasi terakhir: hapus akun " + email + " sekarang?");
    if (!yakin) return;
    try {
      await withBusy("btnHapusAkunCloud", "Menghapus akun…", () => deleteAccount());
      toast("Akun berhasil dihapus. Anda telah keluar dari perangkat ini.");
    } catch (err) {
      toast(friendlyMessage(err, "Gagal menghapus akun."));
    }
  };

  window.ContentAccount = {
    isConfigured,
    isSignedIn,
    getUser,
    signIn,
    signOut,
    saveBrandKit,
    listBrandKits,
    deleteBrandKit,
    loadLatestBrandKit,
    syncSchedules,
    loadSchedulesCloud,
    saveProject,
    updateProject,
    loadProjects,
    deleteProject,
    fetchAllAccountData,
    deleteAllCloudData,
    deleteAccount,
    listAiProviders,
    checkAiAccess,
    callAiProxy,
    updateUI
  };

  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("online", () => {
      perbaruiStatusSinkron();
      jadwalkanSyncOtomatis(500);
    });
    window.addEventListener("offline", () => {
      perbaruiStatusSinkron();
      perbaruiStatusJadwal("Offline · di perangkat", "error");
    });
    window.addEventListener("ca-schedule-changed", () => jadwalkanSyncOtomatis(600));
    window.addEventListener("focus", () => jadwalkanSyncOtomatis(1200));
    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) jadwalkanSyncOtomatis(1200);
      });
    }
    // Near-realtime antar-perangkat tanpa dependency baru: tarik perubahan
    // akun secara berkala saat tab terlihat. Perubahan lokal tetap menang
    // lewat aturan gabung per ID + updatedAt.
    if (typeof setInterval === "function") {
      setInterval(() => {
        if (document.hidden || !isConfigured() || !isSignedIn() || sedangSinkron) return;
        if (timerSyncOtomatis) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        sinkronisasiAkun({ diam: true }).catch(() => {});
      }, 12000);
    }
  }

  updateUI();
  if (isConfigured() && session) {
    refreshSessionIfNeeded().catch(() => {});
  }
})();
