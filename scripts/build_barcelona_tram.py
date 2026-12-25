#!/usr/bin/env python3
"""Build data/barcelona_tram.json — TRAM (Trambaix/Trambesos) subset of
the ATM (CGIM/T-mobilitat) simplified static GTFS.

TRAM Open Data (opendata.tram.cat) publishes GTFS-RT TripUpdates and
ActiveVehicles without auth, but no stop coordinates; the static ATM
GTFS supplies stops (TBX_<code>/TBS_<code>), routes, patterns and
shapes. Positions derived from TripUpdates are ESTIMATED, never GPS.
The documented GTFS-RT VehiclePosition feed (Trambesos only) needs
OAuth2 registration on opendata.tram.cat.

Usage: build_barcelona_tram.py [--zip PATH] [--out PATH]
"""
import argparse, csv, io, json, os, time, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_ZIP = os.path.join(HERE, "..", "cache", "barcelona_atm_gtfs.zip")
DEFAULT_OUT = os.path.join(HERE, "..", "data", "barcelona_tram.json")


def rows(z, name):
    with z.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8"))


def simplify(pts, tol=0.00002):
    if len(pts) <= 2:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]; bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        norm = (dx * dx + dy * dy) ** 0.5 or 1e-12
        worst, worst_i = -1, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            dist = abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if dist > worst:
                worst, worst_i = dist, i
        if worst > tol and worst_i > 0:
            keep[worst_i] = True
            stack.append((a, worst_i)); stack.append((worst_i, b))
    return [p for p, k in zip(pts, keep) if k]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zip", default=DEFAULT_ZIP)
    ap.add_argument("--out", default=DEFAULT_OUT)
    args = ap.parse_args()
    z = zipfile.ZipFile(args.zip)

    stops = {}
    for s in rows(z, "stops.txt"):
        if s["stop_id"].startswith(("TBS_", "TBX_")) and s["stop_lat"]:
            stops[s["stop_id"]] = [s["stop_name"], round(float(s["stop_lat"]), 6),
                                    round(float(s["stop_lon"]), 6)]
    routes = {}
    for r in rows(z, "routes.txt"):
        if r["route_id"].startswith(("TBS_", "TBX_")):
            routes[r["route_id"]] = {
                "line": r["route_short_name"], "longName": r["route_long_name"],
                "color": "#" + (r["route_color"] or "008080")}
    trips = {}
    for t in rows(z, "trips.txt"):
        if t["route_id"] in routes:
            trips[t["trip_id"]] = (t["route_id"], t["direction_id"], t["shape_id"])
    # One representative pattern per route: the single trip with the
    # most stops (direction_id is empty in this feed, merging stop
    # sequences across trips would mix both directions).
    trip_stops = {}
    for st in rows(z, "stop_times.txt"):
        if st["trip_id"] in trips:
            trip_stops.setdefault(st["trip_id"], []).append(
                (int(st["stop_sequence"]), st["stop_id"]))
    best = {}
    for trip_id, seqs in trip_stops.items():
        route_id, direction, _ = trips[trip_id]
        if route_id not in best or len(seqs) > len(best[route_id][1]):
            best[route_id] = (direction, sorted(seqs))
    patterns = []
    for route_id, (direction, seqs) in sorted(best.items()):
        patterns.append({
            "routeId": route_id, "directionId": direction,
            "stops": [[s, sid] for s, sid in seqs]})
    shape_ids = {t[2] for t in trips.values() if t[2]}
    shape_pts = {}
    for sh in rows(z, "shapes.txt"):
        if sh["shape_id"] in shape_ids:
            shape_pts.setdefault(sh["shape_id"], []).append(
                (int(sh["shape_pt_sequence"]),
                 [round(float(sh["shape_pt_lat"]), 6),
                  round(float(sh["shape_pt_lon"]), 6)]))
    # Attach the longest shape per route+direction to its pattern.
    trip_shape = {}
    for route_id, direction, shape_id in trips.values():
        key = (route_id, direction)
        if shape_id and len(shape_pts.get(shape_id, [])) > len(
                shape_pts.get(trip_shape.get(key, ""), [])):
            trip_shape[key] = shape_id
    for p in patterns:
        sid = trip_shape.get((p["routeId"], p["directionId"]))
        pts = [pt for _, pt in sorted(shape_pts.get(sid, []))]
        p["shape"] = simplify(pts)

    out = {"generatedAt": int(time.time()), "routes": routes,
           "stops": stops, "patterns": patterns}
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"tram: {len(routes)} routes, {len(stops)} stops, "
          f"{len(patterns)} patterns -> {args.out} "
          f"({os.path.getsize(args.out) // 1024} KB)")


if __name__ == "__main__":
    main()
