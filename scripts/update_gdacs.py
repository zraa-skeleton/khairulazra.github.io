import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

from update_hotspot import (
    FILE_OUT,
    cari_wilayah_terdekat,
    muat_geojson,
    simpan_geojson,
)

URL_GDACS = "https://www.gdacs.org/xml/rss.xml"
NS_GEO = "{http://www.w3.org/2003/01/geo/wgs84_pos#}"
# Bounding box Provinsi Riau (lat_min, lat_max, lon_min, lon_max)
LAT_MIN, LAT_MAX = -1.1, 2.9
LON_MIN, LON_MAX = 100.0, 103.8


def dalam_bbox_riau(lat, lon):
    return LAT_MIN <= lat <= LAT_MAX and LON_MIN <= lon <= LON_MAX


def ambil_koordinat(item):
    lat_txt = item.findtext(NS_GEO + "lat")
    lon_txt = item.findtext(NS_GEO + "lon")
    if not lat_txt or not lon_txt:
        return None
    try:
        return float(lat_txt), float(lon_txt)
    except ValueError:
        return None


def tarik_banjir_gdacs(waktu):
    try:
        req = urllib.request.Request(
            URL_GDACS, headers={"User-Agent": "peta-riau-monitor/1.0"}
        )
        with urllib.request.urlopen(req, timeout=25) as res:
            root = ET.fromstring(res.read())
    except Exception as e:
        print(f"Gagal menarik RSS GDACS: {e}")
        return [], False

    fitur = []
    sudah_ada = set()
    for item in root.findall("./channel/item"):
        title = (item.findtext("title") or "").strip()
        desc = (item.findtext("description") or "").strip()
        gabung = (title + " " + desc).lower()
        if "flood" not in gabung and "banjir" not in gabung:
            continue

        koordinat = ambil_koordinat(item)
        if not koordinat:
            continue
        lat, lon = koordinat
        if not dalam_bbox_riau(lat, lon):
            continue

        kunci = (title.lower(), round(lat, 3), round(lon, 3))
        if kunci in sudah_ada:
            continue
        sudah_ada.add(kunci)

        wilayah = cari_wilayah_terdekat(lat, lon)
        fitur.append({
            "type": "Feature",
            "properties": {
                "jenis": "banjir_satelit",
                "sumber": "GDACS_BANJIR",
                "judul": f"[Satelit/Alert Banjir] {title}",
                "wilayah": wilayah,
                "keterangan": (
                    "Terdeteksi sistem peringatan banjir global/satelit (GDACS). "
                    f"Sinkron: {waktu}"
                ),
                "radius_km": 2.5,
                "waktu": waktu,
            },
            "geometry": {
                "type": "Point",
                "coordinates": [lon, lat],
            },
        })
    return fitur, True


def main():
    wib = timezone(timedelta(hours=7))
    sekarang = datetime.now(wib)
    waktu = sekarang.strftime("%Y-%m-%d %H:%M WIB")
    waktu_iso = sekarang.isoformat(timespec="seconds")

    data_lama = muat_geojson(FILE_OUT)
    fitur_lama = data_lama.get("features", [])
    meta_lama = data_lama.get("meta") if isinstance(data_lama.get("meta"), dict) else {}
    fitur_kebakaran = [
        ft for ft in fitur_lama
        if ft.get("properties", {}).get("jenis") == "kebakaran"
    ]
    fitur_banjir_lama = [
        ft for ft in fitur_lama
        if ft.get("properties", {}).get("jenis") == "banjir_satelit"
    ]

    fitur_banjir, berhasil = tarik_banjir_gdacs(waktu)
    if not berhasil:
        fitur_banjir = fitur_banjir_lama
        print(f"Info: mempertahankan {len(fitur_banjir)} alert banjir dari data sebelumnya.")

    meta = {
        **meta_lama,
        "banjir_satelit_sync": waktu_iso if berhasil else meta_lama.get("banjir_satelit_sync", ""),
        "banjir_satelit_sync_wib": waktu if berhasil else meta_lama.get("banjir_satelit_sync_wib", ""),
        "hotspot_count": len(fitur_kebakaran),
        "banjir_satelit_count": len(fitur_banjir),
    }

    simpan_geojson(FILE_OUT, fitur_kebakaran + fitur_banjir, meta)
    print(f"Total fitur banjir satelit/alert Riau: {len(fitur_banjir)}")


if __name__ == "__main__":
    main()
