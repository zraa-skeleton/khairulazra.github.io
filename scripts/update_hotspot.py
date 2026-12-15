import csv
import json
import os
import urllib.request
from datetime import datetime, timedelta, timezone

API_KEY = os.environ.get("NASA_FIRMS_KEY")
BBOX_RIAU = "100.0,-1.1,103.8,2.9"
# Hanya sumber yang menghasilkan hotspot di Riau (lihat log run 49472010204).
# Rentang 3 hari dipakai karena data tanggal terbaru masih tertinggal 1-2 hari.
SUMBER_NASA = [
    "VIIRS_NOAA20_NRT",
    "VIIRS_NOAA21_NRT",
]
HARI_NASA = "3"
FILE_OUT = "projects/peta-riau/assets/data/data_bencana.geojson"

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


def simpan_geojson(path, fitur):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = {"type": "FeatureCollection", "features": fitur}
    tmp_path = path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
        f.write("\n")
    os.replace(tmp_path, path)


def tarik_hotspot_nasa(waktu_sekarang):
    """Kembalikan (daftar_fitur, berhasil). Saat gagal, pemanggil mempertahankan data lama."""
    if not API_KEY:
        print("Info: NASA_FIRMS_KEY belum diatur, melewati penarikan hotspot.")
        return [], False

    fitur_hotspot = []
    sudah_ada = set()
    berhasil = False

    for sumber in SUMBER_NASA:
        url = (
            f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/"
            f"{API_KEY}/{sumber}/{BBOX_RIAU}/{HARI_NASA}"
        )
        try:
            req = urllib.request.urlopen(url, timeout=30)
            lines = [line.decode("utf-8") for line in req.readlines()]
            reader = csv.DictReader(lines)
            if not reader.fieldnames or "latitude" not in reader.fieldnames:
                print(f"Gagal menarik {sumber} dari NASA FIRMS: respons bukan CSV yang valid.")
                continue
        except Exception as e:
            print(f"Gagal menarik {sumber} dari NASA FIRMS: {e}")
            continue

        berhasil = True
        jumlah = 0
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

            fitur_hotspot.append({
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
            jumlah += 1
        print(f"NASA FIRMS {sumber} ({HARI_NASA} hari): {jumlah} hotspot")

    if not berhasil:
        return [], False
    return fitur_hotspot, True


def main():
    wib = timezone(timedelta(hours=7))
    waktu_sekarang = datetime.now(wib).strftime("%Y-%m-%d %H:%M WIB")

    data_lama = muat_geojson(FILE_OUT)
    fitur_lama = data_lama.get("features", [])
    fitur_banjir_sat = [
        ft for ft in fitur_lama
        if ft.get("properties", {}).get("jenis") == "banjir_satelit"
    ]
    fitur_hotspot_lama = [
        ft for ft in fitur_lama
        if ft.get("properties", {}).get("jenis") == "kebakaran"
    ]

    fitur_hotspot, berhasil = tarik_hotspot_nasa(waktu_sekarang)
    if not berhasil:
        fitur_hotspot = fitur_hotspot_lama
        print(f"Info: mempertahankan {len(fitur_hotspot)} hotspot dari data sebelumnya.")

    simpan_geojson(FILE_OUT, fitur_hotspot + fitur_banjir_sat)
    print(
        f"Hotspot NASA: {len(fitur_hotspot)} fitur. "
        f"Banjir satelit dipertahankan: {len(fitur_banjir_sat)} fitur."
    )


if __name__ == "__main__":
    main()
