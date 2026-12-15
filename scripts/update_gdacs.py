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
# Bounding box Provinsi Riau (lon_min, lat_min, lon_max, lat_max)
LON_MIN, LAT_MIN, LON_MAX, LAT_MAX = 100.0, -1.1, 103.8, 2.9


def dalam_bbox_riau(lat, lon):
    return LAT_MIN <= lat <= LAT_MAX and LON_MIN <= lon <= LON_MAX


def ambil_koordinat(item):
    lat_txt = item.findtext(NS_GEO + "lat")
    lon_txt = item.findtext(NS_GEO + "long")
    if not lat_txt or not lon_txt:
        return None
    try:
        return float(lat_txt), float(lon_txt)
    except ValueError:
        return None


def tarik_banjir_gdacs(waktu):
    try:
        req = urllib.request.urlopen(URL_GDACS, timeout=25)
        root = ET.fromstring(req.read())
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
    waktu = datetime.now(wib).strftime("%Y-%m-%d %H:%M WIB")

    data_lama = muat_geojson(FILE_OUT)
    fitur_lama = data_lama.get("features", [])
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

    simpan_geojson(FILE_OUT, fitur_kebakaran + fitur_banjir)
    print(f"Total fitur banjir satelit/alert Riau: {len(fitur_banjir)}")


if __name__ == "__main__":
    main()
