(function () {
  const cfg = window.ContentAutomatorConfig || {};
  const dates = window.ContentAutomatorDates || {};
  let schedules = [];
  let selectedDateFilter = "";
  let filterTeks = "";

  // Bulan yang sedang ditampilkan kalender. Kosong = bulan ini.
  let viewYear = null;
  let viewMonth = null;

  function todayStr() {
    if (dates.today) return dates.today();
    const now = new Date();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${m}-${d}`;
  }

  function loadSchedules() {
    try {
      const raw = localStorage.getItem(cfg.STORAGE_SCHEDULE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed)) {
        schedules = parsed;
      } else {
        // Tidak ada lagi jadwal contoh: kalender mulai kosong sampai
        // pengguna membuat jadwal sendiri atau memuatnya dari akun.
        schedules = [];
        saveSchedules();
      }
    } catch (_) {
      schedules = [];
    }
    bersihkanDemoLama();
    return schedules;
  }

  // Sekali per perangkat: buang salinan jadwal demo bawaan versi lama yang
  // belum pernah diubah pengguna. Salinan yang sudah diedit tidak disentuh.
  function bersihkanDemoLama() {
    const KUNCI = "ca_demo_schedule_cleanup_v1";
    try {
      if (localStorage.getItem(KUNCI) === "1") return;
      const merge = window.ContentSyncMerge;
      if (merge && merge.adalahJadwalDemoLama) {
        const sisa = schedules.filter((s) => !merge.adalahJadwalDemoLama(s));
        if (sisa.length !== schedules.length) {
          schedules = sisa;
          saveSchedules();
        }
      }
      localStorage.setItem(KUNCI, "1");
    } catch (_) {}
  }

  function shiftMonth(delta) {
    const base = viewYear === null ? new Date() : new Date(viewYear, viewMonth, 1);
    base.setMonth(base.getMonth() + delta);
    viewYear = base.getFullYear();
    viewMonth = base.getMonth();
    // Navigasi bulan membatalkan filter tanggal agar antrean tidak kosong diam-diam.
    selectedDateFilter = "";
    renderCalendar();
    renderQueueList();
  }

  function prevMonth() {
    shiftMonth(-1);
  }

  function nextMonth() {
    shiftMonth(1);
  }

  function goToday() {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    selectedDateFilter = "";
    renderCalendar();
    renderQueueList();
  }

  function saveSchedules() {
    try {
      localStorage.setItem(cfg.STORAGE_SCHEDULE_KEY, JSON.stringify(schedules));
    } catch (_) {}
  }

  function beritahuPerubahan() {
    try {
      window.dispatchEvent(new CustomEvent("ca-schedule-changed"));
    } catch (_) {}
  }

  function addOrUpdateSchedule(item) {
    const idx = schedules.findIndex((s) => s.id === item.id);
    const sekarang = new Date().toISOString();
    if (idx >= 0) {
      schedules[idx] = { ...schedules[idx], ...item, updatedAt: sekarang };
    } else {
      schedules.unshift({ ...item, updatedAt: sekarang });
    }
    schedules.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    saveSchedules();
    renderAllScheduler();
    beritahuPerubahan();
  }

  function updateCaptionForSchedule(id, newCaption) {
    updateScheduleFields(id, { caption: newCaption });
  }

  function updateScheduleFields(id, patch) {
    const target = schedules.find((s) => s.id === id);
    if (!target || !patch || typeof patch !== "object") return;
    Object.assign(target, patch, { updatedAt: new Date().toISOString() });
    saveSchedules();
    renderAllScheduler();
    beritahuPerubahan();
  }

  function toggleStatus(id) {
    const target = schedules.find((s) => s.id === id);
    if (!target) return;
    target.status = target.status === "published" ? "scheduled" : "published";
    target.updatedAt = new Date().toISOString();
    saveSchedules();
    renderAllScheduler();
    beritahuPerubahan();
  }

  function deleteSchedule(id, opsi) {
    const idx = schedules.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const item = schedules[idx];
    if (!(opsi && opsi.lewatiKonfirmasi)) {
      const label = `[${item.platform || "Konten"}] ${item.produk || "Jadwal"}`;
      const tgl = item.tanggal ? ` tanggal ${item.tanggal}` : "";
      if (!window.confirm(`Hapus jadwal ${label}${tgl}?\n\nJadwal juga dihapus dari akun setelah sinkronisasi.`)) return;
    }
    if (window.catatJadwalDihapus) window.catatJadwalDihapus(id);
    schedules.splice(idx, 1);
    saveSchedules();
    renderAllScheduler();
    beritahuPerubahan();
    if (selectedDateFilter && !schedules.some((s) => s.tanggal === selectedDateFilter)) {
      selectedDateFilter = "";
      renderAllScheduler();
    }
    // Urungkan mengembalikan jadwal dan membatalkan tombstone agar sync
    // berikutnya tidak menghapusnya lagi dari akun.
    if (window.showToastUrungkan) {
      window.showToastUrungkan("Jadwal dihapus.", "Urungkan", () => {
        schedules.splice(Math.min(idx, schedules.length), 0, item);
        saveSchedules();
        renderAllScheduler();
        beritahuPerubahan();
        if (window.hapusJadwalDihapus) window.hapusJadwalDihapus(id);
        if (window.showAppToast) window.showAppToast("Jadwal dipulihkan.");
      });
    }
  }

  function renderCalendar(referenceDateStr) {
    const grid = document.getElementById("calendarGrid");
    const titleEl = document.getElementById("calMonthTitle");
    if (!grid) return;

    // Tanggal referensi (mis. tanggal jadwal baru) memindah tampilan ke
    // bulan tersebut. Tanpa referensi, pertahankan bulan yang sedang dilihat
    // pengguna — atau bulan ini bila belum pernah dinavigasi.
    if (referenceDateStr) {
      const refDate = new Date(referenceDateStr + "T00:00:00");
      if (!isNaN(refDate.getTime())) {
        viewYear = refDate.getFullYear();
        viewMonth = refDate.getMonth();
      }
    }
    if (viewYear === null || viewMonth === null) {
      const now = new Date();
      viewYear = now.getFullYear();
      viewMonth = now.getMonth();
    }
    const year = viewYear;
    const month = viewMonth;
    const hariIni = todayStr();

    const namaBulan = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    if (titleEl) {
      titleEl.textContent = `${namaBulan[month]} ${year}`;
    }

    const firstDay = new Date(year, month, 1).getDay();
    const startOffset = firstDay === 0 ? 6 : firstDay - 1;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    grid.innerHTML = "";

    for (let i = 0; i < startOffset; i++) {
      const emptyCell = document.createElement("div");
      emptyCell.className = "cal-day empty";
      grid.appendChild(emptyCell);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      const dateStr = `${year}-${mm}-${dd}`;

      const itemsOnDay = schedules.filter((s) => s.tanggal === dateStr);
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className =
        `cal-day${itemsOnDay.length > 0 ? " has-post" : ""}` +
        `${dateStr === hariIni ? " today" : ""}` +
        `${selectedDateFilter === dateStr ? " selected" : ""}`;
      cell.setAttribute(
        "aria-label",
        `${d} ${namaBulan[month]}${itemsOnDay.length ? `, ${itemsOnDay.length} konten terjadwal` : ""}`
      );

      const numSpan = document.createElement("span");
      numSpan.textContent = String(d);
      cell.appendChild(numSpan);

      if (itemsOnDay.length > 0) {
        const badgeWrap = document.createElement("div");
        badgeWrap.className = "cal-badges";
        itemsOnDay.slice(0, 2).forEach((it) => {
          const dot = document.createElement("span");
          dot.className = "plat-dot";
          dot.textContent = it.platform.slice(0, 2).toUpperCase();
          badgeWrap.appendChild(dot);
        });
        cell.appendChild(badgeWrap);
      }

      cell.onclick = () => {
        selectedDateFilter = selectedDateFilter === dateStr ? "" : dateStr;
        renderCalendar(dateStr);
        renderQueueList();
      };

      grid.appendChild(cell);
    }
  }

  function renderQueueList() {
    const listEl = document.getElementById("scheduleQueueList");
    const titleEl = document.getElementById("queueTitle");
    const statTerjadwal = document.getElementById("statTerjadwal");
    const statTayang = document.getElementById("statTayang");
    if (!listEl) return;

    const totalScheduled = schedules.filter((s) => s.status === "scheduled").length;
    const totalPublished = schedules.filter((s) => s.status === "published").length;
    if (statTerjadwal) statTerjadwal.textContent = `${totalScheduled} Terjadwal`;
    if (statTayang) statTayang.textContent = `${totalPublished} Tayang`;

    const filtered = schedules.filter((item) => {
      if (selectedDateFilter && item.tanggal !== selectedDateFilter) return false;
      if (!filterTeks) return true;
      return [item.produk, item.platform, item.caption, item.brand, item.pic]
        .join(" ")
        .toLowerCase()
        .indexOf(filterTeks) >= 0;
    });

    if (titleEl) {
      titleEl.textContent = selectedDateFilter
        ? `Antrean Publikasi (${selectedDateFilter}) — Klik tanggal lagi untuk semua`
        : "Daftar Antrean Publikasi Konten";
    }

    if (filtered.length === 0) {
      listEl.innerHTML =
        schedules.length === 0
          ? `<div class="queue-empty">Belum ada jadwal konten. <a href="#studio">Buat konten pertama Anda &rarr;</a></div>`
          : filterTeks
            ? `<div class="queue-empty">Tidak ada jadwal yang cocok dengan pencarian.</div>`
            : `<div class="queue-empty">Tidak ada jadwal pada tanggal ini.</div>`;
      return;
    }

    listEl.innerHTML = "";
    filtered.forEach((item) => {
      const row = document.createElement("div");
      row.className = "queue-item";

      const info = document.createElement("div");
      info.className = "queue-info";
      info.style.flex = "1";

      const title = document.createElement("strong");
      title.textContent = `[${item.platform}] ${item.produk} (${item.harga})`;

      const meta = document.createElement("div");
      meta.className = "queue-meta";
      const extra = [
        item.brand ? `Brand: ${item.brand}` : "",
        item.varianLayout ? `Desain: ${item.varianLayout}` : ""
      ].filter(Boolean);
      meta.textContent = `Jadwal: ${item.tanggal} • PIC: ${item.pic || "Tim OJT"} • ID: ${item.id}${
        extra.length ? " • " + extra.join(" • ") : ""
      }`;

      const snippet = document.createElement("div");
      snippet.className = "queue-snippet";
      const capShort = String(item.caption || "").replace(/\s+/g, " ").slice(0, 115);
      snippet.textContent = `Caption: "${capShort}${item.caption && item.caption.length > 115 ? "..." : ""}"`;

      info.appendChild(title);
      info.appendChild(meta);
      info.appendChild(snippet);

      const actions = document.createElement("div");
      actions.className = "queue-actions";

      const statusBadge = document.createElement("span");
      statusBadge.className = `status-tag ${item.status}`;
      statusBadge.textContent = item.status === "published" ? "Sudah Tayang" : "Terjadwal";

      const btnToggle = document.createElement("button");
      btnToggle.type = "button";
      btnToggle.className = "btn-mini";
      btnToggle.textContent = item.status === "published" ? "Batal Tayang" : "Tandai Tayang";
      btnToggle.onclick = () => toggleStatus(item.id);

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn-mini";
      btnDel.style.color = "#fca5a5";
      btnDel.textContent = "Hapus";
      btnDel.onclick = () => deleteSchedule(item.id);

      actions.appendChild(statusBadge);
      actions.appendChild(btnToggle);
      actions.appendChild(btnDel);

      row.appendChild(info);
      row.appendChild(actions);
      listEl.appendChild(row);
    });
  }

  function renderAllScheduler(refDate) {
    renderCalendar(refDate);
    renderQueueList();
  }

  function replaceSchedules(list, opsi) {
    if (!Array.isArray(list)) return;
    schedules = list.slice().sort((a, b) => String(a.tanggal || "").localeCompare(String(b.tanggal || "")));
    // Sinkronisasi latar tidak boleh mereset filter tanggal yang sedang
    // dipakai pengguna; pemuatan manual tetap boleh membersihkannya.
    if (!(opsi && opsi.pertahankanFilter)) selectedDateFilter = "";
    saveSchedules();
    // Tanpa tanggal referensi: pertahankan bulan yang sedang dilihat pengguna
    // agar sinkronisasi latar tidak melompatkan kalender ke bulan ini.
    renderAllScheduler();
  }

  function getSchedules() {
    return schedules;
  }

  function setFilterTeks(teks) {
    filterTeks = String(teks || "").toLowerCase().trim();
    renderQueueList();
  }

  window.ContentScheduler = {
    loadSchedules,
    replaceSchedules,
    addOrUpdateSchedule,
    updateCaptionForSchedule,
    updateScheduleFields,
    renderAllScheduler,
    getSchedules,
    setFilterTeks,
    prevMonth,
    nextMonth,
    goToday
  };
})();
