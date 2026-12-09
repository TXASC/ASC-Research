# Site Grade Check (demo)

A free cut-and-fill check for any Texas site, built from public lidar. Draw a pad, lot, drive or pond, set a target grade or ask for balance, and get cut, fill, import or export, truckloads, a section, and where the side slopes land.

Demo URL once merged: https://txasc.github.io/ASC-Research/grade/ (add `?ll=lat,lng` to open on a place). Nothing in the demo is sent to ASC; the request buttons show the packet a live version would send.

## Files

- `engine.js`: the volume engine. Pure functions: ground grid + outline + inputs in, yards out. Tests: `node --test tests/gradeengine.test.js` (hand-checked cases).
- `export.js`: ground downloads (DXF contours, LandXML surface, CSV points), each carrying the source citation.
- `grade.js`, `grade.css`, `index.html`: the page.

## Data, all read straight from the visitor's browser

| Source | Use |
|---|---|
| USGS 3DEP dynamic elevation (ImageServer exportImage, float TIFF) | Existing ground, read at about 1 m |
| USGS 3DEP elevation index, lidar project layer | Project, flight year, grid, quality level for the source line; no project means coarse data |
| TxGIO StratMap land parcels | Parcel outline and the property-line slope check |
| NRCS Soil Data Access (SSURGO) | Dominant soil, plasticity index and linear extensibility for shrink/swell defaults and the high shrink-swell note |
| Esri World Imagery | Basemap (same provider as Site Screen) |
| Esri World Geocoder | Address search |

## Conventions

- Cut is in-place (bank) yards; fill is compacted yards.
- Import or export = fill / (1 - shrink) - cut, in bank yards. Loose yards (trucks) = bank x (1 + swell).
- Finished grade is set at the outline's centroid; a sloped surface falls one way at the stated percent.
- Earthwork grade = finished grade - slab or paving section. Topsoil is stripped across the pad and the side slopes and is not counted as fill.
- Side slopes run from the outline edge at the cut and fill ratios until they meet the ground.
- Shrink and swell defaults by texture: clay 20/30%, loam 15/25%, sand 10/12%; all editable.

## Not in the demo yet

Validation against ASC topo surfaces (planned: 23014, 23004, 23013 from Jobs 2023), TxGIO 50 cm tiles (v1.5), several outlines per site, design-surface upload, progress compare, email-gated downloads and the live request form.
