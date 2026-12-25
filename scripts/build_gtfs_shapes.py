#!/usr/bin/env python3
"""Build cache/<city>_shapes.json — real GTFS route shapes per line/direction.

Representative trip per (route_short_name, direction_id) = the trip with the
most stops (full-length variant). Output:
  {line: {"0": {path, stops, headsign}, "1": {...}}}
path = shapes.txt geometry simplified with Douglas-Peucker tol 0.00002 deg
(~2 m) so the line follows streets/tracks like the Polish Albatrosova;
stops = that trip's stop_times joined with stops.txt, in sequence order.

Usage: build_gtfs_shapes.py --zip PATH --out PATH [--route-type N ...]
"""
import argparse
import collections
import csv
import io
import json
import os
import sys
import zipfile


def rows(z, name):
    with z.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig"))


def simplify(pts, tol=0.00002):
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
    ap.add_argument("--zip", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--prefix", default="", help="stop id prefix, e.g. MILANO_STOP_")
    args = ap.parse_args()

    z = zipfile.ZipFile(args.zip)
    routes = {}
    for r in rows(z, "routes.txt"):
        line = (r.get("route_short_name") or "").strip()
        if line:
            routes[r["route_id"]] = line
    print(f"routes: {len(routes)}", flush=True)

    trips = {}  # trip_id -> (line, direction, shape_id, headsign)
    for t in rows(z, "trips.txt"):
        line = routes.get(t["route_id"])
        if line and t.get("shape_id"):
            trips[t["trip_id"]] = (line, (t.get("direction_id") or "0").strip() or "0",
                                    t["shape_id"], (t.get("trip_headsign") or "").strip())
    print(f"trips with shape: {len(trips)}", flush=True)

    # Count stops per trip, keep stop sequence only for candidate trips later:
    # first pass counts, second pass collects sequences of the winners.
    counts = collections.Counter()
    for st in rows(z, "stop_times.txt"):
        if st["trip_id"] in trips:
            counts[st["trip_id"]] += 1
    best = {}  # (line, direction) -> trip_id
    for tid, (line, direction, _shape, _hs) in trips.items():
        key = (line, direction)
        if key not in best or counts[tid] > counts[best[key]]:
            best[key] = tid
    winners = set(best.values())
    print(f"line/direction patterns: {len(best)}", flush=True)

    sequences = collections.defaultdict(list)
    used_stops = set()
    for st in rows(z, "stop_times.txt"):
        if st["trip_id"] in winners:
            sequences[st["trip_id"]].append((int(st["stop_sequence"]), st["stop_id"]))
            used_stops.add(st["stop_id"])

    stops = {}
    for s in rows(z, "stops.txt"):
        if s["stop_id"] in used_stops:
            try:
                stops[s["stop_id"]] = {
                    "id": f"{args.prefix}{s['stop_id']}",
                    "stopId": f"{args.prefix}{s['stop_id']}",
                    "name": s["stop_name"],
                    "stopName": s["stop_name"],
                    "lat": round(float(s["stop_lat"]), 6),
                    "lng": round(float(s["stop_lon"]), 6),
                }
            except (TypeError, ValueError):
                pass

    wanted_shapes = {trips[tid][2] for tid in winners}
    shape_pts = collections.defaultdict(list)
    for p in rows(z, "shapes.txt"):
        if p["shape_id"] in wanted_shapes:
            shape_pts[p["shape_id"]].append(
                (int(p["shape_pt_sequence"]),
                 round(float(p["shape_pt_lat"]), 6),
                 round(float(p["shape_pt_lon"]), 6)))
    shapes = {}
    for sid, pts in shape_pts.items():
        pts.sort()
        shapes[sid] = simplify([[lat, lng] for _, lat, lng in pts])

    out = {}
    for (line, direction), tid in best.items():
        _line, _dir, shape_id, headsign = trips[tid]
        path = shapes.get(shape_id, [])
        seq = [stops[sid] for _seq, sid in sorted(sequences[tid]) if sid in stops]
        if len(path) < 2 or len(seq) < 2:
            continue
        if not headsign:
            headsign = seq[-1]["name"]
        out.setdefault(line, {})[direction] = {
            "path": path, "stops": seq, "headsign": headsign,
        }
    tmp = args.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, args.out)
    pts = [len(d["path"]) for v in out.values() for d in v.values()]
    pts.sort()
    print(f"wrote {args.out}: {len(out)} lines, path pts median "
          f"{pts[len(pts)//2] if pts else 0}, max {pts[-1] if pts else 0}, "
          f"{os.path.getsize(args.out)//1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
