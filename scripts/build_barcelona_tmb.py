#!/usr/bin/env python3
"""Build cache/barcelona_tmb.json — compact TMB bus subset of the ATM
(CGIM/T-mobilitat) simplified static GTFS for Catalonia.

Why: TMB buses have no public GPS feed, but the CGIM open-data GTFS-RT
TripUpdates feed (https://t-mobilitat.cat/opendata/trip_updates/json/user/token/open)
publishes predicted times per trip/stop_sequence for ~500 live TMB buses.
Joining those predictions with the static GTFS (trip -> stop sequence,
stops, shapes) gives an estimated position, exactly like AMB buses.

The full ATM zip is ~63 MB / ~423 MB unzipped (all of Catalonia); the
Node server must not parse that (RAM). This script streams the zip and
keeps only TMB bus routes/trips/stops/shapes in a few-MB JSON.

Source zip: the producer URL (Spanish NAP) needs an API key, so we use
the Mobility Database mirror of the same official feed (mdb-2832),
which republishes it daily. The latest dataset URL is read from the
feed page; --zip can point at an already-downloaded copy.

Usage: build_barcelona_tmb.py [--zip PATH] [--out PATH]
"""
import argparse
import csv
import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile

FEED_PAGE = "https://mobilitydatabase.org/feeds/gtfs/mdb-2832"
HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "..", "cache", "barcelona_tmb.json")
DEFAULT_ZIP = os.path.join(HERE, "..", "cache", "barcelona_atm_gtfs.zip")


def latest_zip_url() -> str:
    req = urllib.request.Request(FEED_PAGE, headers={"User-Agent": "Mozilla/5.0 (compatible; Albatrosova/1.0)"})
    html = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "ignore")
    urls = sorted(set(re.findall(
        r"https://files\.mobilitydatabase\.org/mdb-2832/mdb-2832-\d+/mdb-2832-\d+\.zip", html)))
    if not urls:
        raise RuntimeError("no mdb-2832 zip URL found on feed page")
    return urls[-1]


def download(url: str, dest: str) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; Albatrosova/1.0)"})
    tmp = dest + ".tmp"
    with urllib.request.urlopen(req, timeout=300) as r, open(tmp, "wb") as f:
        while True:
            chunk = r.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)
    os.replace(tmp, dest)


def rows(z: zipfile.ZipFile, name: str):
    with z.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8"))


def gtfs_sec(t: str) -> int:
    m = re.match(r"^(\d+):(\d{2}):(\d{2})$", (t or "").strip())
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + int(m.group(3)) if m else -1


def simplify(pts, tol=0.00002):
    """Douglas-Peucker on [lat, lng] points, tolerance in degrees."""
    if len(pts) <= 2:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        pa, pb = pts[a], pts[b]
        dx, dy = pb[1] - pa[1], pb[0] - pa[0]
        length = (dx * dx + dy * dy) ** 0.5
        max_d, max_i = 0.0, -1
        for i in range(a + 1, b):
            p = pts[i]
            d = ((p[1] - pa[1]) ** 2 + (p[0] - pa[0]) ** 2) ** 0.5 if length == 0 else \
                abs(dy * p[1] - dx * p[0] + pb[1] * pa[0] - pb[0] * pa[1]) / length
            if d > max_d:
                max_d, max_i = d, i
        if max_i > 0 and max_d > tol:
            keep[max_i] = True
            stack.append((a, max_i))
            stack.append((max_i, b))
    return [p for p, k in zip(pts, keep) if k]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--zip", default=None, help="use this zip instead of downloading")
    ap.add_argument("--out", default=DEFAULT_OUT)
    args = ap.parse_args()

    zip_path = args.zip
    source_url = None
    if not zip_path:
        source_url = latest_zip_url()
        zip_path = os.path.abspath(DEFAULT_ZIP)
        os.makedirs(os.path.dirname(zip_path), exist_ok=True)
        print(f"[tmb] downloading {source_url}", flush=True)
        download(source_url, zip_path)
    print(f"[tmb] reading {zip_path} ({os.path.getsize(zip_path) // 1024} KB)", flush=True)

    z = zipfile.ZipFile(zip_path)

    routes = {}
    for r in rows(z, "routes.txt"):
        if r["route_id"].startswith("TMB_") and r["route_type"] == "3":
            color = (r.get("route_color") or "").strip().lstrip("#")
            routes[r["route_id"]] = {
                "line": r["route_short_name"] or r["route_id"],
                "longName": r.get("route_long_name") or "",
                "color": f"#{color}" if re.fullmatch(r"[0-9a-fA-F]{6}", color) else "#da291c",
            }
    if not routes:
        raise RuntimeError("no TMB bus routes in zip")

    trip_meta = {}  # trip_id -> (route_id, direction_id, shape_id, headsign)
    shape_ids = set()
    for t in rows(z, "trips.txt"):
        if t["route_id"] in routes:
            trip_meta[t["trip_id"]] = (t["route_id"], t.get("direction_id") or "0",
                                       t.get("shape_id") or "", t.get("trip_headsign") or "")
            if t.get("shape_id"):
                shape_ids.add(t["shape_id"])

    # stop sequence + scheduled timepoints per trip
    trip_stops = {}
    trip_timepoints = {}
    used_stops = set()
    for st in rows(z, "stop_times.txt"):
        tid = st["trip_id"]
        if tid not in trip_meta:
            continue
        seq = int(st["stop_sequence"])
        trip_stops.setdefault(tid, []).append((seq, st["stop_id"]))
        used_stops.add(st["stop_id"])
        arr = gtfs_sec(st.get("arrival_time") or "")
        if arr >= 0:
            trip_timepoints.setdefault(tid, []).append((seq, arr))

    stops = {}
    for s in rows(z, "stops.txt"):
        if s["stop_id"] in used_stops:
            try:
                stops[s["stop_id"]] = [s["stop_name"], round(float(s["stop_lat"]), 6),
                                        round(float(s["stop_lon"]), 6)]
            except (TypeError, ValueError):
                pass

    shape_pts = {}
    for p in rows(z, "shapes.txt"):
        if p["shape_id"] in shape_ids:
            shape_pts.setdefault(p["shape_id"], []).append(
                (int(p["shape_pt_sequence"]), round(float(p["shape_pt_lat"]), 6),
                 round(float(p["shape_pt_lon"]), 6)))
    shapes = {}
    for sid, pts in shape_pts.items():
        pts.sort()
        shapes[sid] = simplify([[lat, lng] for _, lat, lng in pts])

    # Patterns: exact stop sequence shared by trips of a route/direction/shape.
    patterns = []
    pattern_index = {}
    trips = {}
    for tid, (route_id, direction_id, shape_id, headsign) in trip_meta.items():
        seq = sorted(trip_stops.get(tid, []))
        if len(seq) < 2:
            continue
        key = (route_id, direction_id, shape_id,
               hashlib.md5(repr(seq).encode()).hexdigest())
        idx = pattern_index.get(key)
        if idx is None:
            idx = len(patterns)
            pattern_index[key] = idx
            patterns.append({
                "routeId": route_id,
                "directionId": direction_id,
                "stops": [[s, stop_id] for s, stop_id in seq],
                "shape": shapes.get(shape_id, []),
            })
        tp = ",".join(f"{s}:{a}" for s, a in sorted(trip_timepoints.get(tid, [])))
        trips[tid] = [idx, headsign, tp]

    out = {
        "generatedAt": int(time.time()),
        "sourceUrl": source_url,
        "routes": routes,
        "stops": stops,
        "patterns": patterns,
        "trips": trips,
    }
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    tmp = args.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, args.out)
    print(f"[tmb] wrote {args.out}: {len(routes)} routes, {len(trips)} trips, "
          f"{len(patterns)} patterns, {len(stops)} stops, "
          f"{os.path.getsize(args.out) // 1024} KB", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
