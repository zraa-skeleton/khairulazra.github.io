/**
 * Uji otomatis aturan sinkronisasi (sync-merge.js) tanpa browser.
 *
 * Jalankan dari folder project ini:  node tests/sync.test.js
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("node:assert/strict");

const root = path.join(__dirname, "..");
let passed = 0;
function cek(nama, fn) {
  fn();
  passed += 1;
  console.log("OK  " + nama);
}

const source = fs.readFileSync(path.join(root, "assets/js/sync-merge.js"), "utf8");
const sandbox = { console };
sandbox.window = sandbox;
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: "sync-merge.js" });
const Sync = sandbox.window.ContentSyncMerge;
assert.ok(Sync && typeof Sync.gabungJadwal === "function", "ContentSyncMerge tidak tersedia");

function jadwal(id, patch) {
  return Object.assign(
    {
      id,
      tanggal: "2026-12-13",
      platform: "Instagram",
      produk: "Produk " + id,
      harga: "Rp10.000",
      pic: "Tim",
      caption: "Caption " + id,
      status: "scheduled"
    },
    patch || {}
  );
}

// --- Gabung jadwal ---------------------------------------------------------

cek("jadwal hanya ada di akun ditarik ke perangkat", () => {
  const hasil = Sync.gabungJadwal([], [{ ...jadwal("A1"), updatedAt: "2026-12-13T10:00:00Z" }]);
  assert.equal(hasil.daftar.length, 1);
  assert.equal(hasil.daftar[0].id, "A1");
  assert.equal(hasil.ditarik, 1);
});

cek("versi akun lebih baru menggantikan versi lokal", () => {
  const lokal = [jadwal("A1", { caption: "lama", updatedAt: "2026-12-13T09:00:00Z" })];
  const awan = [jadwal("A1", { caption: "baru", updatedAt: "2026-12-13T10:00:00Z" })];
  const hasil = Sync.gabungJadwal(lokal, awan);
  assert.equal(hasil.daftar[0].caption, "baru");
  assert.equal(hasil.ditarik, 1);
});

cek("versi lokal lebih baru dipertahankan", () => {
  const lokal = [jadwal("A1", { caption: "lokal baru", updatedAt: "2026-12-13T11:00:00Z" })];
  const awan = [jadwal("A1", { caption: "akun lama", updatedAt: "2026-12-13T10:00:00Z" })];
  const hasil = Sync.gabungJadwal(lokal, awan);
  assert.equal(hasil.daftar[0].caption, "lokal baru");
  assert.equal(hasil.dipertahankan, 1);
});

cek("jadwal hanya di perangkat tetap ada (tidak dihapus)", () => {
  const hasil = Sync.gabungJadwal([jadwal("L1")], []);
  assert.equal(hasil.daftar.length, 1);
  assert.equal(hasil.daftar[0].id, "L1");
});

cek("beda isi tanpa stempel waktu: lokal menang dan dilaporkan konflik", () => {
  const lokal = [jadwal("A1", { caption: "versi perangkat" })];
  const awan = [jadwal("A1", { caption: "versi akun", updatedAt: "2026-12-13T10:00:00Z" })];
  const hasil = Sync.gabungJadwal(lokal, awan);
  assert.equal(hasil.daftar[0].caption, "versi perangkat");
  assert.equal(hasil.konflik, 1);
});

cek("isi sama tanpa stempel lokal: stempel akun diadopsi", () => {
  const lokal = [jadwal("A1")];
  const awan = [jadwal("A1", { updatedAt: "2026-12-13T10:00:00Z" })];
  const hasil = Sync.gabungJadwal(lokal, awan);
  assert.equal(hasil.konflik, 0);
  assert.equal(hasil.daftar[0].updatedAt, "2026-12-13T10:00:00Z");
});

// --- Demo lama ------------------------------------------------------------

function demoLama(patch) {
  return Object.assign(
    {
      id: "SCH-101",
      tanggal: "2026-12-13",
      platform: "Instagram",
      produk: "IndiHome Paket 50 Mbps",
      harga: "Rp299.000/bln",
      pic: "Khairul Azra",
      caption: "Wifi ngebut tanpa buffering untuk kerja & streaming seisi rumah!",
      status: "scheduled"
    },
    patch || {}
  );
}

cek("salinan jadwal demo lama tidak dimunculkan lagi", () => {
  const hasil = Sync.gabungJadwal([], [{ ...demoLama(), updatedAt: "2026-12-13T10:00:00Z" }]);
  assert.equal(hasil.daftar.length, 0);
  assert.equal(hasil.demoDiabaikan, 1);
});

cek("jadwal demo yang sudah diubah pengguna tidak dianggap demo", () => {
  assert.equal(Sync.adalahJadwalDemoLama(demoLama()), true);
  assert.equal(Sync.adalahJadwalDemoLama(demoLama({ brand: "Toko Saya" })), false);
  assert.equal(Sync.adalahJadwalDemoLama(demoLama({ caption: "Caption buatan saya" })), false);
  assert.equal(Sync.adalahJadwalDemoLama(demoLama({ status: "published" })), false);
  const hasil = Sync.gabungJadwal([], [demoLama({ brand: "Toko Saya" })]);
  assert.equal(hasil.daftar.length, 1);
});

// --- Brand Kit ------------------------------------------------------------

cek("brand lokal kosong dikenali", () => {
  assert.equal(Sync.brandLokalKosong(null), true);
  assert.equal(Sync.brandLokalKosong({ paketHarga: [], ketentuan: [] }), true);
  assert.equal(Sync.brandLokalKosong({ brand: "Toko" }), false);
  assert.equal(Sync.brandLokalKosong({ paketHarga: [{ label: "A" }] }), false);
});

cek("perbandingan Brand Kit mengabaikan urutan kunci", () => {
  const a = { brand: "Toko", paketHarga: [{ label: "A" }], paketTema: "" };
  const b = { paketTema: "", paketHarga: [{ label: "A" }], brand: "Toko" };
  assert.equal(Sync.samaBrandKit(a, b), true);
  assert.equal(Sync.samaBrandKit(a, { ...b, brand: "Lain" }), false);
});

cek("tombstone membuang jadwal yang sudah dihapus dari daftar akun", () => {
  const daftar = [jadwal("A1"), jadwal("A2"), jadwal("A3")];
  const hasil = Sync.saringTombstone(daftar, { A2: 123 });
  assert.deepEqual(hasil.map((s) => s.id), ["A1", "A3"]);
});

cek("tombstone kosong tidak mengubah daftar", () => {
  const daftar = [jadwal("A1"), jadwal("A2")];
  assert.equal(Sync.saringTombstone(daftar, {}).length, 2);
  assert.equal(Sync.saringTombstone(daftar, null).length, 2);
});

cek("ringkasan Brand Kit menyebut nama, paket, dan tema", () => {
  const teks = Sync.ringkasBrandKit({ brand: "Indibiz", paketHarga: [{}, {}], paketTema: "indibiz" });
  assert.equal(teks, "Indibiz · 2 paket · indibiz");
});

cek("sumber latar AI terbaru dipakai saat data disalin lebih dulu", () => {
  const sumber = { width: 1, height: 1 };
  const hasil = Sync.gabungDataLatar({ produk: "A", aiBackgroundSource: null }, sumber);
  assert.equal(hasil.aiBackgroundSource, sumber);
  assert.equal(hasil.produk, "A");
});

cek("latar yang sudah ada di data tidak ditimpa", () => {
  const lama = { width: 1 };
  const baru = { width: 2 };
  const hasil = Sync.gabungDataLatar({ aiBackgroundSource: lama }, baru);
  assert.equal(hasil.aiBackgroundSource, lama);
});

console.log("\nSemua " + passed + " uji sinkronisasi lulus.");
