import re
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

from update_hotspot import (
    FILE_OUT,
    ambil_url,
    cari_wilayah,
    muat_geojson,
    simpan_geojson,
)

URL_GDACS = "https://www.gdacs.org/xml/rss.xml"
NS_GEO = "{http://www.w3.org/2003/01/geo/wgs84_pos#}"
NS_GDACS = "{http://www.gdacs.org}"
# Bounding box Provinsi Riau (lat_min, lat_max, lon_min, lon_max)
LAT_MIN, LAT_MAX = -1.1, 2.9
LON_MIN, LON_MAX = 100.0, 103.8


TINGKAT_ALERT = {"green": "ringan", "orange": "sedang", "red": "berat"}
URUTAN_TINGKAT = {"ringan": 1, "sedang": 2, "berat": 3}


def dalam_bbox_riau(lat, lon):
    return LAT_MIN <= lat <= LAT_MAX and LON_MIN <= lon <= LON_MAX


def ambil_alert_level(item):
    """Level alert GDACS: Green, Orange, Red, atau string kosong."""
    raw = (item.findtext(NS_GDACS + "alertlevel") or "").strip().lower()
    if raw in TINGKAT_ALERT:
        return raw.capitalize()
    return ""


def klasifikasi_banjir_gdacs(alert_level, item):
    """Tingkat keparahan: ringan, sedang, atau berat."""
    tingkat = TINGKAT_ALERT.get((alert_level or "").lower(), "ringan")
    pop = (item.findtext(NS_GDACS + "population") or "").lower()
    cocok = re.search(r"(\d[\d,]*)\s+(?:people\s+)?(?:displaced|evacuated|affected)", pop)
    if cocok:
        jumlah = int(cocok.group(1).replace(",", ""))
        if jumlah >= 1000:
            tingkat = "berat"
        elif jumlah >= 100 and URUTAN_TINGKAT[tingkat] < 2:
            tingkat = "sedang"
    return tingkat


def ambil_koordinat(item):
    lat_txt = item.findtext(NS_GEO + "lat")
    lon_txt = item.findtext(NS_GEO + "lon")
    if not lat_txt or not lon_txt:
        return None
    try:
        return float(lat_txt), float(lon_txt)
    except ValueError:
        return None


def format_waktu_item(item):
    """Ambil waktu publikasi kejadian dari RSS, bukan waktu sinkron."""
    for tag in ("pubDate", NS_GDACS + "fromdate"):
        raw = (item.findtext(tag) or "").strip()
        if not raw:
            continue
        try:
            dt = parsedate_to_datetime(raw)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            wib = dt.astimezone(timezone(timedelta(hours=7)))
            return wib.strftime("%Y-%m-%d %H:%M WIB")
        except (TypeError, ValueError):
            return raw
    return "-"


def tarik_banjir_gdacs():
    try:
        root = ET.fromstring(ambil_url(URL_GDACS, timeout=25))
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

        wilayah = cari_wilayah(lat, lon)
        alert_level = ambil_alert_level(item)
        tingkat = klasifikasi_banjir_gdacs(alert_level, item)
        fitur.append({
            "type": "Feature",
            "properties": {
                "jenis": "banjir_satelit",
                "sumber": "GDACS_BANJIR",
                "alert_level": alert_level,
                "tingkat": tingkat,
                "judul": f"[Satelit/Alert Banjir] {title}",
                "wilayah": wilayah,
                "keterangan": (
                    "Terdeteksi sistem peringatan banjir global/satelit (GDACS). "
                    f"Level alert: {alert_level or '-'}, tingkat keparahan: {tingkat}."
                ),
                "radius_km": 2.5,
                "waktu": format_waktu_item(item),
            },
            "geometry": {
                "type": "Point",
                "coordinates": [lon, lat],
            },
        })
    fitur.sort(
        key=lambda f: (
            f["properties"]["judul"],
            f["geometry"]["coordinates"][1],
            f["geometry"]["coordinates"][0],
        )
    )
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

    fitur_banjir, berhasil = tarik_banjir_gdacs()
    data_baru = False
    if not berhasil:
        fitur_banjir = fitur_banjir_lama
        print(f"Info: mempertahankan {len(fitur_banjir)} alert banjir dari data sebelumnya.")
    elif not fitur_banjir:
        if fitur_banjir_lama:
            fitur_banjir = fitur_banjir_lama
            print(
                f"Info: GDACS tidak melaporkan banjir di Riau; mempertahankan "
                f"{len(fitur_banjir)} alert sebelumnya."
            )
        else:
            print("Info: GDACS tidak melaporkan banjir di Riau dan belum ada alert sebelumnya.")
    else:
        data_baru = fitur_banjir != fitur_banjir_lama
        if not data_baru:
            print("Info: data alert banjir tidak berubah.")

    meta = {
        **meta_lama,
        "banjir_satelit_sync": waktu_iso if data_baru else meta_lama.get("banjir_satelit_sync", ""),
        "banjir_satelit_sync_wib": waktu if data_baru else meta_lama.get("banjir_satelit_sync_wib", ""),
        "hotspot_count": len(fitur_kebakaran),
        "banjir_satelit_count": len(fitur_banjir),
    }

    simpan_geojson(FILE_OUT, fitur_kebakaran + fitur_banjir, meta)
    print(f"Total fitur banjir satelit/alert Riau: {len(fitur_banjir)}")


if __name__ == "__main__":
    main()
