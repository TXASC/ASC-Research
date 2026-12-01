/* Earthwork math for the pad estimate (pure, testable in node).
   cells: [{z: existing ground ft}], cellArea: sq ft per cell. */
(function (root) {
  "use strict";
  function volumes(cells, cellArea, elev, shrinkPct) {
    let cut = 0, fill = 0;
    for (const c of cells) { const d = elev - c.z; if (d > 0) fill += d; else cut -= d; }
    const k = 1 + (shrinkPct || 0) / 100;
    return {cut: cut * cellArea / 27, fill: fill * cellArea / 27 * k, net: (cut - fill * k) * cellArea / 27};
  }
  // finished elevation where cut equals fill (with shrink), by bisection
  function balance(cells, cellArea, shrinkPct) {
    let lo = Infinity, hi = -Infinity; for (const c of cells) { lo = Math.min(lo, c.z); hi = Math.max(hi, c.z); }
    if (!isFinite(lo)) return null;
    for (let n = 0; n < 60; n++) { const m = (lo + hi) / 2, v = volumes(cells, cellArea, m, shrinkPct); if (v.net > 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function stats(cells) { let lo = Infinity, hi = -Infinity, s = 0; for (const c of cells) { lo = Math.min(lo, c.z); hi = Math.max(hi, c.z); s += c.z; } return {lo, hi, avg: s / cells.length}; }
  const api = {volumes, balance, stats};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Earthwork = api;
})(typeof window !== "undefined" ? window : globalThis);
