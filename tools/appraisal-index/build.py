#!/usr/bin/env python3
"""Build Site Screen's static appraisal ID index from the TxGIO StratMap Land Parcels bulk download.

Why: the statewide parcel MapServer refuses Find and Query (Web Ops round 4, Dec 13 2026), so a typed
appraisal ID can't be looked up live. This index maps each PROP_ID to its county and a point inside the
parcel; Site Screen then reads the parcel itself from the MapServer at that point (identify still works).

Output (default ./out):
  manifest.json          source release, build date, shard count, parcels per county
  <h>/<hh>.txt           one shard per 12-bit hash of the normalized ID (4096 files). One line per (ID, county):
                         KEY,CC,LAT,LON   KEY  normalized ID (see norm_id)
                                          CC   county: index into manifest "counties" (base 36, 2 chars)
                                          LAT  round((lat - 25.5) * 1e5) in base 36
                                          LON  round((lon + 107) * 1e5) in base 36
The browser normalizes the typed ID the same way, hashes it (FNV-1a 32) and reads one shard.

Run (step 1 downloads about 6 GB the first time; a rerun only fetches what changed):
  powershell -File tools/appraisal-index/download.ps1 -Cache C:/data/txgio-parcels
  python -I tools/appraisal-index/build.py --cache C:/data/txgio-parcels --out C:/data/txgio-parcels/index
  (add --counties 48365,48209 to both for a test run on two counties)
Needs Python 3.9+ and nothing else. Reads the shapefile straight from each zip; nothing is extracted.
"""
import argparse, json, os, struct, sys, time, zipfile, datetime

SHARD_BITS = 12
LAT0, LON0, SCALE = 25.5, -107.0, 100000
B36 = "0123456789abcdefghijklmnopqrstuvwxyz"


def b36(n):
    if n < 0:
        raise ValueError(n)
    s = ""
    while True:
        n, r = divmod(n, 36)
        s = B36[r] + s
        if not n:
            return s


def norm_id(v):
    """Uppercase, no spaces or dashes, no decimal tail ("286998.00000000"), no leading zeros.
    Must match normKey() in screen/screen.js."""
    s = str(v or "").strip().upper().replace(" ", "").replace("-", "")
    if "." in s:
        head, tail = s.split(".", 1)
        if head and tail.strip("0") == "":
            s = head
    s = s.lstrip("0")
    return s


def fnv1a(s):
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def shard_of(key):
    return fnv1a(key) >> (32 - SHARD_BITS)


def shard_path(out, n):
    h = "%03x" % n
    return os.path.join(out, h[0], h[1:] + ".txt")


# ---------- minimal shapefile + dbf readers (polygon only) ----------
def read_dbf(buf):
    nrec, hlen, rlen = struct.unpack("<IHH", buf[4:12])
    fields, off = [], 32
    while buf[off] != 0x0D:
        name = buf[off:off + 11].split(b"\0")[0].decode("ascii", "replace")
        ftype, flen = chr(buf[off + 11]), buf[off + 16]
        fields.append((name.upper(), ftype, flen))
        off += 32
    return nrec, hlen, rlen, fields


def dbf_rows(buf, want):
    nrec, hlen, rlen, fields = read_dbf(buf)
    pos, at = {}, 1
    for name, _t, flen in fields:
        pos[name] = (at, flen)
        at += flen
    missing = [w for w in want if w not in pos]
    if missing:
        raise KeyError("dbf has no field %s (has %s)" % (missing, [f[0] for f in fields]))
    for i in range(nrec):
        r = hlen + i * rlen
        if buf[r:r + 1] == b"*":  # deleted
            yield None
            continue
        yield {w: buf[r + pos[w][0]:r + pos[w][0] + pos[w][1]].decode("latin-1").strip() for w in want}


def shp_shapes(buf):
    """yield a list of rings (lists of (x, y)) per record, or None for a null shape"""
    off, end = 100, len(buf)
    while off + 8 <= end:
        _num, clen = struct.unpack(">II", buf[off:off + 8])
        rec = buf[off + 8:off + 8 + clen * 2]
        off += 8 + clen * 2
        st = struct.unpack("<i", rec[:4])[0] if len(rec) >= 4 else 0
        if st not in (5, 15, 25):
            yield None
            continue
        nparts, npts = struct.unpack("<ii", rec[36:44])
        parts = list(struct.unpack("<%di" % nparts, rec[44:44 + 4 * nparts])) + [npts]
        p0 = 44 + 4 * nparts
        xy = struct.unpack("<%dd" % (2 * npts), rec[p0:p0 + 16 * npts])
        yield [[(xy[2 * j], xy[2 * j + 1]) for j in range(parts[k], parts[k + 1])] for k in range(nparts)]


def ring_area(r):
    a = 0.0
    for i in range(len(r) - 1):
        a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
    return a / 2


def inside_point(rings):
    """a point inside the parcel's largest part (a centroid can fall outside an L or a multipart outline).
    Scan lines across the part: the midpoint of the widest run inside it. Outer rings run clockwise in a
    shapefile (negative signed area here) and holes counter-clockwise; the even-odd rule handles holes."""
    polys, cur = [], None
    for r in rings:
        if len(r) < 4:
            continue
        if ring_area(r) <= 0 or cur is None:
            cur = [r]
            polys.append(cur)
        else:
            cur.append(r)
    if not polys:
        return None
    part = max(polys, key=lambda rs: abs(ring_area(rs[0])))
    ys = [y for _x, y in part[0]]
    y0, y1 = min(ys), max(ys)
    if y1 <= y0:
        return None
    best, bw = None, -1.0
    for f in (0.5, 0.3, 0.7, 0.15, 0.85, 0.4, 0.6):
        y = y0 + (y1 - y0) * f
        xs = []
        for r in part:
            for i in range(len(r) - 1):
                (ax, ay), (bx, by) = r[i], r[i + 1]
                if (ay > y) != (by > y):
                    xs.append(ax + (y - ay) * (bx - ax) / (by - ay))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            w = xs[i + 1] - xs[i]
            if w > bw:
                best, bw = ((xs[i] + xs[i + 1]) / 2, y), w
        if best and f == 0.5 and bw > (y1 - y0) * 0.25:
            break  # a fat middle run is good enough
    return best


# ---------- source (download.ps1 fills the cache) ----------
def read_cache(cache):
    def load(name):
        with open(os.path.join(cache, name), encoding="utf-8-sig") as fh:
            return json.load(fh)
    try:
        col, res = load("collection.json"), load("resources.json")
    except FileNotFoundError:
        raise SystemExit("no download in %s: run download.ps1 -Cache %s first" % (cache, cache))
    if isinstance(res, dict):
        res = [res]
    try:
        sizes = load("sizes.json")  # zips whose served size differs from the catalog's, checked by download.ps1
    except FileNotFoundError:
        sizes = {}
    out = []
    for r in res:
        fname = os.path.basename(r["url"])
        fips = fname.rsplit("_", 2)[-2]
        if len(fips) != 5:
            continue  # the statewide zip
        out.append({"name": r["name"], "file": os.path.join(cache, fname), "size": sizes.get(fname, r["size"]), "fips": fips})
    return col, sorted(out, key=lambda r: r["fips"])


def county_entries(zpath):
    """yield (prop_id, county_name, lon, lat) for one county zip. Big counties come in parts (Harris: east and west),
    one shapefile each."""
    with zipfile.ZipFile(zpath) as z:
        names = z.namelist()
        shps = [n for n in names if n.lower().endswith(".shp")]
        if not shps:
            raise ValueError("no .shp in %s" % zpath)
        for shp in shps:
            base = shp[:-4]
            dbf = [n for n in names if n.lower() == (base + ".dbf").lower()][0]
            prj = [n for n in names if n.lower() == (base + ".prj").lower()]
            if prj and b"WGS_1984" not in z.read(prj[0]) and b"NAD_1983" not in z.read(prj[0]):
                raise ValueError("unexpected coordinate system in %s" % shp)
            sbuf, dbuf = z.read(shp), z.read(dbf)
            for rec, rings in zip(dbf_rows(dbuf, ["PROP_ID", "COUNTY"]), shp_shapes(sbuf)):
                if rec is None or not rings or not rec["PROP_ID"]:
                    continue
                pt = inside_point(rings)
                if pt:
                    yield rec["PROP_ID"], rec["COUNTY"], pt[0], pt[1]
            del sbuf, dbuf


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cache", default="parcel-zips", help="folder for the downloaded county zips")
    ap.add_argument("--out", default="out", help="folder to write the index into (emptied first)")
    ap.add_argument("--counties", default="", help="comma-separated county FIPS (48365) for a test run")
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)

    col, res = read_cache(a.cache)
    if a.counties:
        want = set(a.counties.split(","))
        res = [r for r in res if r["fips"] in want]
    print("%s %s: %d county files" % (col["name"], col["acquisition_date"], len(res)), flush=True)

    # entries go to temp shard files first (13M lines don't fit comfortably in memory), then each shard is
    # sorted, de-duplicated (one point per ID and county: the first, largest-part point) and written once
    tmpdir = os.path.join(a.out, "_tmp")
    if os.path.isdir(a.out):
        for root, dirs, files in os.walk(a.out, topdown=False):
            for f in files:
                os.remove(os.path.join(root, f))
            for d in dirs:
                os.rmdir(os.path.join(root, d))
    os.makedirs(tmpdir)
    handles = {}
    counties, per_county = [], {}
    t0 = time.time()
    for i, r in enumerate(res):
        zpath = r["file"]
        if not os.path.exists(zpath) or (r["size"] and os.path.getsize(zpath) != r["size"]):
            if a.counties:
                raise SystemExit("missing or partial %s: run download.ps1 again" % zpath)
            raise SystemExit("missing or partial %s: run download.ps1 again (a full build needs every county)" % zpath)
        ci = len(counties)
        counties.append({"fips": r["fips"], "name": r["name"].upper()})
        n = 0
        for pid, _cname, lon, lat in county_entries(zpath):
            key = norm_id(pid)
            if not key or len(key) > 40 or "," in key:
                continue
            y, x = round((lat - LAT0) * SCALE), round((lon - LON0) * SCALE)
            if not (0 <= y < 36 ** 4 and 0 <= x < 36 ** 4):
                continue  # outside Texas: a bad record
            s = shard_of(key)
            h = handles.get(s)
            if h is None:
                h = handles[s] = open(os.path.join(tmpdir, "%03x" % s), "a", encoding="utf-8")
            h.write("%s,%s,%s,%s\n" % (key, b36(ci).rjust(2, "0"), b36(y), b36(x)))
            n += 1
        per_county[r["fips"]] = n
        print("%3d/%d %-14s %8d parcels  %5.0fs" % (i + 1, len(res), r["name"], n, time.time() - t0), flush=True)
        if len(handles) > 2000:
            for h in handles.values():
                h.close()
            handles = {}
    for h in handles.values():
        h.close()

    total = 0
    for f in sorted(os.listdir(tmpdir)):
        s = int(f, 16)
        seen, lines = set(), []
        with open(os.path.join(tmpdir, f), encoding="utf-8") as fh:
            for line in fh:
                k, cc = line.split(",", 2)[:2]
                if (k, cc) in seen:
                    continue
                seen.add((k, cc))
                lines.append(line)
        lines.sort()
        p = shard_path(a.out, s)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="\n") as fh:
            fh.writelines(lines)
        total += len(lines)
        os.remove(os.path.join(tmpdir, f))
    os.rmdir(tmpdir)

    manifest = {
        "source": "TxGIO StratMap Land Parcels",
        "release": col["acquisition_date"],
        "collection": col["collection_id"],
        "built": datetime.date.today().isoformat(),
        "shardBits": SHARD_BITS, "lat0": LAT0, "lon0": LON0, "scale": SCALE,
        "entries": total,
        "counties": [[c["fips"], c["name"]] for c in counties],
        "parcelsPerCounty": per_county,
    }
    with open(os.path.join(a.out, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, separators=(",", ":"))
    size = sum(os.path.getsize(os.path.join(r, f)) for r, _d, fs in os.walk(a.out) for f in fs)
    print("done: %d entries, %.1f MB in %s" % (total, size / 1e6, a.out), flush=True)


if __name__ == "__main__":
    sys.exit(main())
