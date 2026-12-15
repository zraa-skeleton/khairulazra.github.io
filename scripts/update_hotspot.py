import csv
import json
import os
import urllib.request
from datetime import datetime, timedelta, timezone

API_KEY = os.environ.get("NASA_FIRMS_KEY")
BBOX_RIAU = "100.0,-1.1,103.8,2.9"
# Hanya sumber Near Real-Time (NRT) yang menghasilkan hotspot di Riau.
SUMBER_NASA = [
    "VIIRS_NOAA20_NRT",
    "VIIRS_NOAA21_NRT",
]
# Rentang 3 hari dipakai karena data NRT kadang tertinggal 1-2 hari.
HARI_NASA = ("3",)
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_KANDIDAT_OUT = [
    os.path.join(ROOT_DIR, "projects", "peta-riau", "assets", "data", "data_bencana.geojson"),
    os.path.join(ROOT_DIR, "assets", "data", "data_bencana.geojson"),
]
FILE_OUT = next((p for p in _KANDIDAT_OUT if os.path.exists(p)), _KANDIDAT_OUT[0])

WILAYAH_RIAU = [
    ("Kota Pekanbaru", 0.5071, 101.4478),
    ("Kota Dumai", 1.6667, 101.4500),
    ("Kab. Kampar", 0.3344, 101.0250),
    ("Kab. Pelalawan", 0.2083, 102.1667),
    ("Kab. Siak", 0.8750, 102.0500),
    ("Kab. Bengkalis", 1.4833, 102.1167),
    ("Kab. Rokan Hilir", 2.1667, 100.8333),
    ("Kab. Rokan Hulu", 0.8833, 100.4833),
    ("Kab. Kuantan Singingi", -0.5167, 101.5500),
    ("Kab. Indragiri Hulu", -0.5500, 102.3167),
    ("Kab. Indragiri Hilir", -0.3333, 103.1667),
    ("Kab. Kepulauan Meranti", 0.9500, 102.7167),
]


def cari_wilayah_terdekat(lat, lon):
    return min(
        WILAYAH_RIAU,
        key=lambda w: (lat - w[1]) ** 2 + (lon - w[2]) ** 2,
    )[0]


def muat_geojson(path):
    if not os.path.exists(path):
        return {"type": "FeatureCollection", "features": []}
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict) and isinstance(data.get("features"), list):
            return data
    except Exception:
        pass
    return {"type": "FeatureCollection", "features": []}


def simpan_geojson(path, fitur, meta=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = {"type": "FeatureCollection", "features": fitur}
    if meta:
        data["meta"] = meta
    tmp_path = path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
        f.write("\n")
    os.replace(tmp_path, path)


def ambil_csv(url):
    req = urllib.request.Request(url, headers={"User-Agent": "peta-riau-monitor/1.0"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return [line.decode("utf-8") for line in res.readlines()]


def parse_hotspot(lines, sumber, waktu_sekarang, sudah_ada):
    reader = csv.DictReader(lines)
    if not reader.fieldnames or "latitude" not in reader.fieldnames:
        return None
    fitur = []
    for row in reader:
        try:
            lat = float(row["latitude"])
            lon = float(row["longitude"])
        except (KeyError, TypeError, ValueError):
            continue
        acq_date = row.get("acq_date", "")
        acq_time = row.get("acq_time", "")
        kunci = (round(lat, 3), round(lon, 3), acq_date, acq_time)
        if kunci in sudah_ada:
            continue
        sudah_ada.add(kunci)

        conf = row.get("confidence", "nominal")
        bright = row.get("bright_ti4") or row.get("brightness") or "-"
        wilayah = cari_wilayah_terdekat(lat, lon)
        fitur.append({
            "type": "Feature",
            "properties": {
                "jenis": "kebakaran",
                "judul": f"Hotspot Satelit {sumber} ({wilayah})",
                "wilayah": wilayah,
                "keterangan": (
                    f"Sumber: {sumber}. Tingkat kepercayaan: {str(conf).upper()}. "
                    f"Suhu kecerahan: {bright} K. Radius pantau 1.5 km."
                ),
                "radius_km": 1.5,
                "waktu": f"{acq_date} (Sinkron: {waktu_sekarang})",
            },
            "geometry": {
                "type": "Point",
                "coordinates": [lon, lat],
            },
        })
    return fitur


def tarik_hotspot_nasa(waktu_sekarang):
    """Kembalikan (daftar_fitur, berhasil). Saat gagal, pemanggil mempertahankan data lama."""
    if not API_KEY:
        print("Info: NASA_FIRMS_KEY belum diatur, melewati penarikan hotspot.")
        return [], False

    fitur_hotspot = []
    sudah_ada = set()
    berhasil = False

    for sumber in SUMBER_NASA:
        fitur_sumber = []
        untuk_sumber_berhasil = False
        for hari in HARI_NASA:
            url = (
                f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/"
                f"{API_KEY}/{sumber}/{BBOX_RIAU}/{hari}"
            )
            try:
                lines = ambil_csv(url)
                parsed = parse_hotspot(lines, sumber, waktu_sekarang, sudah_ada)
            except Exception as e:
                print(f"Gagal menarik {sumber} ({hari} hari): {e}")
                continue
            if parsed is None:
                print(f"Respons {sumber} bukan CSV FIRMS yang valid.")
                continue
            untuk_sumber_berhasil = True
            if parsed:
                fitur_sumber = parsed
                break
        if untuk_sumber_berhasil:
            berhasil = True
            fitur_hotspot.extend(fitur_sumber)
        print(f"NASA FIRMS {sumber}: {len(fitur_sumber)} hotspot")

    if not berhasil:
        return [], False
    return fitur_hotspot, True


def main():
    wib = timezone(timedelta(hours=7))
    sekarang = datetime.now(wib)
    waktu_sekarang = sekarang.strftime("%Y-%m-%d %H:%M WIB")
    waktu_iso = sekarang.isoformat(timespec="seconds")

    data_lama = muat_geojson(FILE_OUT)
    fitur_lama = data_lama.get("features", [])
    meta_lama = data_lama.get("meta") if isinstance(data_lama.get("meta"), dict) else {}
    fitur_banjir_sat = [
        ft for ft in fitur_lama
        if ft.get("properties", {}).get("jenis") == "banjir_satelit"
    ]
    fitur_hotspot_lama = [
        ft for ft in fitur_lama
        if ft.get("properties", {}).get("jenis") == "kebakaran"
    ]

    fitur_hotspot, berhasil = tarik_hotspot_nasa(waktu_sekarang)
    # Jangan pernah menimpa data lama dengan daftar kosong saat API berhasil
    # tetapi mengembalikan 0 baris (misalnya jeda data satelit).
    if not berhasil:
        fitur_hotspot = fitur_hotspot_lama
        print(f"Info: mempertahankan {len(fitur_hotspot)} hotspot dari data sebelumnya.")
    elif not fitur_hotspot and fitur_hotspot_lama:
        fitur_hotspot = fitur_hotspot_lama
        print(
            f"Info: NASA mengembalikan 0 hotspot; mempertahankan "
            f"{len(fitur_hotspot)} hotspot sebelumnya."
        )

    meta = {
        **meta_lama,
        "hotspot_sync": waktu_iso if berhasil else meta_lama.get("hotspot_sync", ""),
        "hotspot_sync_wib": waktu_sekarang if berhasil else meta_lama.get("hotspot_sync_wib", ""),
        "hotspot_count": len(fitur_hotspot),
        "banjir_satelit_count": len(fitur_banjir_sat),
        "sumber": "NASA FIRMS",
    }

    simpan_geojson(FILE_OUT, fitur_hotspot + fitur_banjir_sat, meta)
    print(
        f"Hotspot NASA: {len(fitur_hotspot)} fitur. "
        f"Banjir satelit dipertahankan: {len(fitur_banjir_sat)} fitur."
    )


if __name__ == "__main__":
    main()
