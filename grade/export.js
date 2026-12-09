/* ASC Site Grade Check: ground downloads (DXF contours, LandXML surface, CSV points).
   DXF and LandXML carry the citation (dataset, agency, flight year, grid, datums, date). The CSV is a plain
   P,N,E,Z,D file whose D code names the source; its citation goes in a separate source note. */
(function(root){
"use strict";

// meta: {lines:[...citation lines], zoneName, epsg}; toSP(x, y) -> [easting, northing] in US survey feet
function dxf(contourLines, toSP, meta){
  const o = [], p = (c, v) => { o.push(String(c)); o.push(String(v)); };
  p(0, "SECTION"); p(2, "HEADER"); p(9, "$ACADVER"); p(1, "AC1009"); p(9, "$INSUNITS"); p(70, 2); p(0, "ENDSEC");
  p(0, "SECTION"); p(2, "TABLES"); p(0, "TABLE"); p(2, "LAYER"); p(70, 4);
  for(const [name, color] of [["CONTOUR-MAJOR", 30], ["CONTOUR-MINOR", 8], ["SOURCE-NOTE", 7], ["GRADE-OUTLINE", 1]]){
    p(0, "LAYER"); p(2, name); p(70, 0); p(62, color); p(6, "CONTINUOUS");
  }
  p(0, "ENDTAB"); p(0, "ENDSEC");
  p(0, "SECTION"); p(2, "ENTITIES");
  for(const c of contourLines){
    const layer = c.major ? "CONTOUR-MAJOR" : "CONTOUR-MINOR";
    p(0, "POLYLINE"); p(8, layer); p(66, 1); p(10, 0); p(20, 0); p(30, c.z.toFixed(2)); p(70, c.closed ? 1 : 0);
    for(const [x, y] of c.pts){ const [e, n] = toSP(x, y); p(0, "VERTEX"); p(8, layer); p(10, e.toFixed(3)); p(20, n.toFixed(3)); p(30, c.z.toFixed(2)); }
    p(0, "SEQEND"); p(8, layer);
  }
  if(meta.outline && meta.outline.length){
    p(0, "POLYLINE"); p(8, "GRADE-OUTLINE"); p(66, 1); p(10, 0); p(20, 0); p(30, 0); p(70, 1);
    for(const [x, y] of meta.outline){ const [e, n] = toSP(x, y); p(0, "VERTEX"); p(8, "GRADE-OUTLINE"); p(10, e.toFixed(3)); p(20, n.toFixed(3)); p(30, 0); }
    p(0, "SEQEND"); p(8, "GRADE-OUTLINE");
  }
  // the citation, as text lines placed at the lower left of the data
  const [ex, ny] = meta.noteAt;
  meta.lines.forEach((t, i) => { p(0, "TEXT"); p(8, "SOURCE-NOTE"); p(10, ex.toFixed(3)); p(20, (ny - i * meta.textH * 1.6).toFixed(3)); p(30, 0); p(40, meta.textH); p(1, t.replace(/[\r\n]/g, " ")); });
  p(0, "ENDSEC"); p(0, "EOF");
  return o.join("\r\n") + "\r\n";
}

// grid points thinned to at most maxPts, triangulated cell by cell
function landxml(grid, toSP, meta, maxPts){
  const {nx, ny, dx, dy, x0, ytop, z} = grid, step = Math.max(1, Math.ceil(Math.sqrt(nx * ny / (maxPts || 60000))));
  const ids = new Int32Array(nx * ny).fill(0), pts = [], faces = []; let id = 0;
  for(let j = 0; j < ny; j += step) for(let i = 0; i < nx; i += step){
    const v = z[j * nx + i]; if(!(v === v)) continue;
    const [e, n] = toSP(x0 + (i + 0.5) * dx, ytop - (j + 0.5) * dy); ids[j * nx + i] = ++id;
    pts.push(`<P id="${id}">${n.toFixed(3)} ${e.toFixed(3)} ${v.toFixed(3)}</P>`); // LandXML order: northing easting elevation
  }
  for(let j = 0; j + step < ny; j += step) for(let i = 0; i + step < nx; i += step){
    const a = ids[j * nx + i], b = ids[j * nx + i + step], c = ids[(j + step) * nx + i + step], d = ids[(j + step) * nx + i];
    if(a && b && c) faces.push(`<F>${a} ${b} ${c}</F>`);
    if(a && c && d) faces.push(`<F>${a} ${c} ${d}</F>`);
  }
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  return `<?xml version="1.0" encoding="UTF-8"?>
<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" version="1.2" date="${meta.date}" time="00:00:00">
<!--
${meta.lines.map(esc).join("\n")}
-->
<Units><Imperial areaUnit="squareFoot" linearUnit="USSurveyFoot" volumeUnit="cubicYard" temperatureUnit="fahrenheit" pressureUnit="inchHG" angularUnit="decimal degrees" directionUnit="decimal degrees"/></Units>
<CoordinateSystem desc="${esc(meta.zoneName)}" epsgCode="${meta.epsg}" verticalDatum="NAVD88" horizontalDatum="NAD83"/>
<Application name="ASC Site Grade Check" manufacturer="Adams Surveying Company" version="demo"/>
<Surfaces><Surface name="${esc(meta.surfaceName || "Existing ground")}" desc="${esc(meta.lines[0])}"><Definition surfType="TIN">
<Pnts>
${pts.join("\n")}
</Pnts>
<Faces>
${faces.join("\n")}
</Faces>
</Definition></Surface></Surfaces>
</LandXML>
`;
}

function csv(grid, toSP, meta, maxPts){
  const {nx, ny, dx, dy, x0, ytop, z} = grid, step = Math.max(1, Math.ceil(Math.sqrt(nx * ny / (maxPts || 60000))));
  // header row only: many CAD importers reject comment lines. The source note is its own download.
  const out = ["P,N,E,Z,D"], code = meta.code || "DEM"; let id = 0;
  for(let j = 0; j < ny; j += step) for(let i = 0; i < nx; i += step){
    const v = z[j * nx + i]; if(!(v === v)) continue; const [e, n] = toSP(x0 + (i + 0.5) * dx, ytop - (j + 0.5) * dy);
    out.push(`${++id},${n.toFixed(3)},${e.toFixed(3)},${v.toFixed(3)},${code}`);
  }
  return out.join("\r\n") + "\r\n";
}

const api = {dxf, landxml, csv};
if(typeof module !== "undefined" && module.exports) module.exports = api; else root.GradeExport = api;
})(typeof window !== "undefined" ? window : globalThis);
