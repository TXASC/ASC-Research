# Site Grade Check (demo)

A free cut-and-fill check for any Texas site, built from public USGS elevation data (lidar where the USGS index has it, the 10 m model where it doesn't; the page says which). Draw a pad, lot, drive or pond, set a target grade or ask for balance, and get cut, fill, import or export, truckloads, a section, and where the side slopes land.

Demo URL once merged: https://txasc.github.io/ASC-Research/grade/ (add `?ll=lat,lng` to open on a place). Nothing in the demo is sent to ASC; the request buttons show the packet a live version would send.

## Files

- `engine.js`: the volume engine. Pure functions: ground grid + outline + inputs in, yards out. Tests: `node --test tests/gradeengine.test.js` (hand-checked cases).
- `export.js`: ground downloads (DXF contours, LandXML surface, CSV points), each carrying the source citation.
- `grade.js`, `grade.css`, `index.html`: the page. Add `?test=1` for the test hooks (`window.__grade`, `window.__gradeOutline`).
- `texas.js`: generalized Texas outline (TIGERweb, about 500 m) for the Texas-only check.
- `vendor/`: Leaflet 1.9.4 and proj4 2.11.0 served from this site, with their licenses, so the page doesn't depend on two CDNs.

## Data, all read straight from the visitor's browser

| Source | Use |
|---|---|
| USGS 3DEP dynamic elevation (ImageServer exportImage, float TIFF) | Existing ground: about 1 m on lidar, about 3 m on the 10 m model (downloads thinned back to about 10 m) |
| USGS 3DEP elevation index, lidar project layer | Project, flight year, grid, quality level for the source line; no project means the 10 m model; no answer means the source is reported as not confirmed |
| TxGIO StratMap land parcels | Parcel outline and the property-line slope check |
| NRCS Soil Data Access (SSURGO) | Dominant soil, plasticity index and linear extensibility for shrink/swell defaults and the high shrink-swell note |
| FEMA/ORNL USA Structures (ArcGIS feature service) | Count of buildings in the outline, for the bare-earth note. The building and water checks run beside the ground read and never hold up the answer |
| USA Detailed Water Bodies (Esri, from the USGS National Hydrography Dataset) | Count of mapped ponds and lakes in the outline, for the water note. The USGS NHD service itself timed out on most runs |
| Esri World Imagery | Basemap (same provider as Site Screen) |
| Esri World Geocoder | Address search |

## Coordinates

`texas.js` also holds `TX_ZONES`, the five Texas State Plane zones (NAD83, EPSG 2275 to 2279) as polygons generalized to about 400 m from Esri's USA State Plane Zones NAD83 layer. Zones follow county lines, so the download zone is picked by point-in-polygon, with latitude bands only as a fallback off the generalized edge.

## Conventions

- Cut is in-place (bank) yards; fill is compacted yards.
- Import or export = fill / (1 - shrink) - cut, in bank yards. Loose yards (trucks) = bank x (1 + swell).
- Finished grade is set at the outline's centroid; a sloped surface falls one way at the stated percent.
- Earthwork grade = finished grade - slab or paving section. Topsoil is stripped across the pad and the side slopes and is not counted as fill.
- Ponds: the outline is the top of bank; the flat bottom sits at the set depth below the lowest point on the rim (or at a set elevation), side slopes run down inward, and storage is counted to that low point.
- Side slopes run from the outline edge at the cut and fill ratios until they meet the ground.
- Shrink and swell defaults by texture: clay 20/30%, loam 15/25%, sand 10/12%; all editable.

## Not in the demo yet

Validation against ASC topo surfaces (planned: 23014, 23004, 23013 from Jobs 2023), TxGIO 50 cm tiles (v1.5), several outlines per site, design-surface upload, progress compare, email-gated downloads and the live request form.
