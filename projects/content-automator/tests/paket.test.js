/**
 * Uji otomatis fungsi murni Paket Harga (tanpa browser):
 * - parser/serializer Mode Teks di app.js (diekstrak dari segmen murni,
 *   sama seperti cara fungsi-fungsi itu ditulis agar mudah diuji),
 * - normalisasi paket di poster-engine.js (dimuat di vm dengan stub window).
 *
 * Jalankan dari folder project ini:  node tests/paket.test.js
 * Pemeriksaan visual (render poster) tetap dilakukan manual lewat browser;
 * lihat TROUBLESHOOTING.md bagian Mode Paket Harga.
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

// --- Ekstrak fungsi murni app.js -----------------------------------------
const appSource = fs.readFileSync(path.join(root, "assets/js/app.js"), "utf8");
const segStart = appSource.indexOf("const PRESET_PAKET_INDIBIZ");
const segEnd = appSource.indexOf("window.ContentPaketPreset = {");
assert.ok(segStart >= 0 && segEnd > segStart, "batas segmen app.js tidak ditemukan (marker berubah?)");
const seg = appSource.slice(segStart, segEnd);
const factory = new Function(
  "window",
  seg +
    "\nreturn { PRESET_PAKET_INDIBIZ, PRESET_KETENTUAN_INDIBIZ, parsePaketDariTeks, teksDariPaket, parseHargaPaket, normalisasiPeriode, parseKetentuanDariTeks, teksDariKetentuan, hargaMulaiDariPaket };"
);
const appApi = factory({});

// --- Muat poster-engine.js di vm ------------------------------------------
const posterSource = fs.readFileSync(path.join(root, "assets/js/poster-engine.js"), "utf8");
const sandbox = { console };
sandbox.window = sandbox;
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(posterSource, sandbox, { filename: "poster-engine.js" });
const Poster = sandbox.window.PosterEngine;
assert.ok(Poster && typeof Poster.normalizePaket === "function", "PosterEngine.normalizePaket tidak tersedia");

// --- Parser app.js ---------------------------------------------------------
cek("parse v2: label, nilai, satuan pcs, periode", () => {
  const p = appApi.parsePaketDariTeks("Paket Hemat | 3 pcs | Rp45.000/pcs | Gratis ongkir")[0];
  assert.equal(p.label, "Paket Hemat");
  assert.equal(p.nilai, "3");
  assert.equal(p.satuan, "pcs");
  assert.equal(p.harga, "45.000");
  assert.equal(p.mataUang, "Rp");
  assert.equal(p.periode, "/pcs");
  assert.equal(p.catatan, "Gratis ongkir");
});

cek("parse legacy 3 segmen internet", () => {
  const p = appApi.parsePaketDariTeks("Internet Only 50 Mbps | 320.000 | Upload: Download (1:2)")[0];
  assert.equal(p.label, "Internet Only");
  assert.equal(p.nilai, "50");
  assert.equal(p.satuan, "Mbps");
  assert.equal(p.harga, "320.000");
});

cek("parse legacy 3 segmen non-internet (pcs)", () => {
  const p = appApi.parsePaketDariTeks("Paket Keluarga 2 pcs | 90.000 | Antar kota")[0];
  assert.equal(p.label, "Paket Keluarga");
  assert.equal(p.nilai, "2");
  assert.equal(p.satuan, "pcs");
  assert.equal(p.harga, "90.000");
});

cek("parse nilai teks tanpa angka", () => {
  const p = appApi.parsePaketDariTeks("Reguler | 25.000 |")[0];
  assert.equal(p.nilai, "Reguler");
  assert.equal(p.satuan, "");
  assert.equal(p.harga, "25.000");
});

cek("round-trip serializer v2 stabil", () => {
  const asal = appApi.parsePaketDariTeks("Paket Hemat | 3 pcs | Rp45.000/pcs | Gratis ongkir • Bisa COD")[0];
  const lagi = appApi.parsePaketDariTeks(appApi.teksDariPaket([asal]))[0];
  assert.deepEqual(lagi, asal);
});

cek("parseHargaPaket: sufiks slash dan kata per", () => {
  assert.deepEqual(appApi.parseHargaPaket("Rp45.000/pcs"), { mataUang: "Rp", harga: "45.000", periode: "/pcs" });
  assert.deepEqual(appApi.parseHargaPaket("45.000 per sesi"), { mataUang: "Rp", harga: "45.000", periode: "/sesi" });
  assert.deepEqual(appApi.parseHargaPaket("USD 50"), { mataUang: "USD", harga: "50", periode: "" });
  assert.deepEqual(appApi.parseHargaPaket("18.000"), { mataUang: "Rp", harga: "18.000", periode: "" });
});

cek("normalisasiPeriode", () => {
  assert.equal(appApi.normalisasiPeriode("bulan"), "/bulan");
  assert.equal(appApi.normalisasiPeriode("/pcs"), "/pcs");
  assert.equal(appApi.normalisasiPeriode(""), "");
});

cek("hargaMulai mengikuti periode paket termurah", () => {
  const pcs = [{ nilai: "3", satuan: "pcs", harga: "45.000", mataUang: "Rp", periode: "/pcs" }];
  assert.equal(appApi.hargaMulaiDariPaket(pcs), "Mulai Rp45.000/pcs");
  assert.equal(appApi.hargaMulaiDariPaket(appApi.PRESET_PAKET_INDIBIZ), "Mulai Rp320.000/bulan");
  assert.equal(appApi.hargaMulaiDariPaket([{ harga: "18.000" }]), "Mulai Rp18.000");
});

cek("preset Indibiz selalu /bulan", () => {
  assert.equal(appApi.PRESET_PAKET_INDIBIZ.length, 6);
  appApi.PRESET_PAKET_INDIBIZ.forEach((p) => {
    assert.equal(p.periode, "/bulan");
    assert.equal(p.satuan, "Mbps");
  });
});

cek("ketentuan: parse membuang nomor, teksDariKetentuan menyambung", () => {
  assert.deepEqual(appApi.parseKetentuanDariTeks("1. Satu\n2) Dua\nTiga"), ["Satu", "Dua", "Tiga"]);
  assert.equal(appApi.teksDariKetentuan(["Satu", "Dua"]), "Satu\nDua");
});

// --- Normalisasi poster-engine ---------------------------------------------
cek("normalize: objek lama kecepatan+Mbps -> /bulan", () => {
  const p = Poster.normalizePaket({ paketHarga: [{ kecepatan: "50", satuan: "Mbps", harga: "320.000" }] })[0];
  assert.equal(p.nilai, "50");
  assert.equal(p.satuan, "Mbps");
  assert.equal(p.periode, "/bulan");
  assert.equal(p.label, "Paket");
});

cek("normalize: generik pcs tidak dipaksa /bulan", () => {
  const p = Poster.normalizePaket({
    paketHarga: [{ label: "Paket Hemat", nilai: "3", satuan: "pcs", harga: "45.000", periode: "/pcs" }]
  })[0];
  assert.equal(p.periode, "/pcs");
  assert.equal(p.satuan, "pcs");
});

cek("normalize: string legacy pcs dan internet", () => {
  const pcs = Poster.normalizePaket({ paketHarga: ["Paket Keluarga 2 pcs | 90.000 | Antar kota"] })[0];
  assert.equal(pcs.label, "Paket Keluarga");
  assert.equal(pcs.nilai, "2");
  assert.equal(pcs.satuan, "pcs");
  assert.equal(pcs.periode, "");
  const inet = Poster.normalizePaket({ paketHarga: ["50 Mbps | 320.000 | Catatan"] })[0];
  assert.equal(inet.nilai, "50");
  assert.equal(inet.satuan, "Mbps");
  assert.equal(inet.periode, "/bulan");
});

cek("normalize: sufiks harga dipindah ke periode, mata uang dibaca", () => {
  const p = Poster.normalizePaket({ paketHarga: [{ nilai: "3", satuan: "pcs", harga: "Rp45.000/pcs" }] })[0];
  assert.equal(p.harga, "45.000");
  assert.equal(p.mataUang, "Rp");
  assert.equal(p.periode, "/pcs");
  const usd = Poster.normalizePaket({ paketHarga: [{ nilai: "1", satuan: "unit", harga: "USD 50" }] })[0];
  assert.equal(usd.mataUang, "USD");
  assert.equal(usd.harga, "50");
});

cek("normalize: nilai teks dan nilai kosong", () => {
  const reg = Poster.normalizePaket({ paketHarga: [{ label: "Traktiran", nilai: "Reguler", harga: "99.000" }] })[0];
  assert.equal(reg.nilai, "Reguler");
  const polos = Poster.normalizePaket({ paketHarga: [{ label: "Es Kopi Susu", harga: "18.000" }] })[0];
  assert.equal(polos.nilai, "");
  assert.equal(polos.label, "Es Kopi Susu");
});

cek("isTemaIndibiz hanya dari paketTema", () => {
  assert.equal(Poster.isTemaIndibiz({ paketTema: "indibiz" }), true);
  assert.equal(Poster.isTemaIndibiz({}), false);
  assert.equal(Poster.isPaketMode({ templatePoster: "paket-harga" }), true);
});

// --- Rencana komposisi Story 9:16 ------------------------------------------
const paketContoh = (n) =>
  Array.from({ length: n }, (_, i) => ({ label: "Paket " + (i + 1), nilai: String(10 * (i + 1)), satuan: "Mbps", harga: String(100000 * (i + 1)) }));

cek("story plan: maksimal 4 kartu tanpa Ketentuan", () => {
  const plan = Poster.storyPaketPlan({ paketHarga: paketContoh(6) });
  assert.equal(plan.total, 6);
  assert.equal(plan.shown.length, 4);
  assert.equal(plan.extra, 2);
  assert.deepEqual(Array.from(plan.ketentuan), []);
});

cek("story plan: 3 kartu bila Ketentuan ikut tampil", () => {
  const plan = Poster.storyPaketPlan({ paketHarga: paketContoh(5), ketentuan: ["Syarat satu", "Syarat dua"] });
  assert.equal(plan.shown.length, 3);
  assert.equal(plan.extra, 2);
  assert.deepEqual(Array.from(plan.ketentuan), ["Syarat satu", "Syarat dua"]);
});

cek("story plan: data kosong tetap bersih", () => {
  const plan = Poster.storyPaketPlan({});
  assert.equal(plan.total, 0);
  assert.equal(plan.shown.length, 0);
  assert.equal(plan.extra, 0);
  assert.deepEqual(Array.from(plan.ketentuan), []);
});

cek("story plan: 3 paket + Ketentuan tidak memotong kartu", () => {
  const plan = Poster.storyPaketPlan({ paketHarga: paketContoh(3), ketentuan: ["Syarat"] });
  assert.equal(plan.shown.length, 3);
  assert.equal(plan.extra, 0);
});

console.log("\nSemua " + passed + " uji lulus.");
