# Appraisal ID index

Site Screen's lookup table from appraisal ID (PROP_ID) to county and a point inside the parcel, built from the TxGIO StratMap Land Parcels bulk download. The statewide MapServer refuses Find and Query, so a typed ID can't be looked up live; identify still works once the screen has a point.

## Rebuild (on a Windows PC that can reach TxGIO)

```powershell
powershell -File tools\appraisal-index\download.ps1 -Cache C:\data\txgio-parcels
python -I tools\appraisal-index\build.py --cache C:\data\txgio-parcels --out C:\data\txgio-parcels\index
```

1. `download.ps1` reads the newest "Land Parcels" release from the TxGIO catalog (api.tnris.org) and downloads each county zip (about 6 GB, 253 files; the statewide zip is skipped). A zip already in the cache at the published size is skipped.
2. `build.py` reads each shapefile straight from its zip (nothing is extracted; Python 3.9+, standard library only) and writes the index to `--out`: `manifest.json` plus up to 4,096 shards `<h>/<hh>.txt`.
3. Publish the `--out` folder where `CONFIG.idIndex` in `screen/screen.js` points, replacing the old copy whole.

Add `-Counties 48365,48209` / `--counties 48365,48209` for a two-county test run.

## Format

A shard is chosen by the top 12 bits of the FNV-1a 32 hash of the normalized ID. Normalized: uppercase, no spaces or dashes, no decimal tail (".00000000"), no leading zeros. `norm_id` in build.py and `normKey` in screen.js must stay identical; `tests/appraisal-index.test.js` checks them against vectors from build.py.

Each line is `KEY,CC,LAT,LON`: the normalized ID, the county as a base-36 index into `manifest.counties`, and the point as base-36 integers, `(lat - 25.5) * 1e5` and `(lon + 107) * 1e5`. One line per ID and county; the point is inside the parcel's largest part.

The release is annual. Rebuild when TxGIO posts a new one, and note the release date from `manifest.json` in the PR.
