/* Texas State Plane (NAD83, US survey feet) and TxDOT surface coordinates. Pure math, testable in node.
   Lambert conformal conic, two standard parallels, GRS80. */
(function (root) {
  "use strict";
  const D = Math.PI / 180, A = 6378137, F = 1 / 298.257222101, E = Math.sqrt(2 * F - F * F), USFT = 1200 / 3937;
  const dm = (d, m) => d + m / 60;
  // zone code: [name, EPSG, phi1, phi2, phi0, lam0, false easting m, false northing m]
  const ZONES = {
    "4201": ["North", 2275, dm(34, 39), dm(36, 11), 34, -101.5, 200000, 1000000],
    "4202": ["North Central", 2276, dm(32, 8), dm(33, 58), dm(31, 40), -98.5, 600000, 2000000],
    "4203": ["Central", 2277, dm(30, 7), dm(31, 53), dm(29, 40), -dm(100, 20), 700000, 3000000],
    "4204": ["South Central", 2278, dm(28, 23), dm(30, 17), dm(27, 50), -99, 600000, 4000000],
    "4205": ["South", 2279, dm(26, 10), dm(27, 50), dm(25, 40), -98.5, 300000, 5000000]
  };
  const mf = p => Math.cos(p) / Math.sqrt(1 - E * E * Math.sin(p) ** 2);
  const tf = p => Math.tan(Math.PI / 4 - p / 2) / Math.pow((1 - E * Math.sin(p)) / (1 + E * Math.sin(p)), E / 2);
  const cache = {};
  function consts(code) {
    if (cache[code]) return cache[code];
    const z = ZONES[code]; if (!z) throw new Error("Unknown zone " + code);
    const [, , p1, p2, p0, l0, fe, fn] = z, P1 = p1 * D, P2 = p2 * D, P0 = p0 * D;
    const n = (Math.log(mf(P1)) - Math.log(mf(P2))) / (Math.log(tf(P1)) - Math.log(tf(P2)));
    const Fc = mf(P1) / (n * Math.pow(tf(P1), n)), rho0 = A * Fc * Math.pow(tf(P0), n);
    return (cache[code] = {n, Fc, rho0, l0: l0 * D, fe, fn});
  }
  // lat/lng (deg) -> grid {e, n} in US survey feet
  function toGrid(code, lat, lng) {
    const c = consts(code), rho = A * c.Fc * Math.pow(tf(lat * D), c.n), th = c.n * (lng * D - c.l0);
    return {e: (rho * Math.sin(th) + c.fe) / USFT, n: (c.rho0 - rho * Math.cos(th) + c.fn) / USFT};
  }
  // grid (US ft) -> lat/lng (deg)
  function toLatLng(code, e, n) {
    const c = consts(code), x = e * USFT - c.fe, y = c.rho0 - (n * USFT - c.fn);
    const rho = Math.sign(c.n) * Math.hypot(x, y), t = Math.pow(rho / (A * c.Fc), 1 / c.n), th = Math.atan2(x, y);
    let p = Math.PI / 2 - 2 * Math.atan(t);
    for (let k = 0; k < 12; k++) p = Math.PI / 2 - 2 * Math.atan(t * Math.pow((1 - E * Math.sin(p)) / (1 + E * Math.sin(p)), E / 2));
    return {lat: p / D, lng: (th / c.n + c.l0) / D};
  }
  // grid scale factor at a latitude (how much a grid distance differs from the ellipsoid)
  function scale(code, lat) { const c = consts(code), p = lat * D; return c.n * A * c.Fc * Math.pow(tf(p), c.n) / (A * mf(p)); }
  // TxDOT: surface = grid x county surface adjustment factor (SAF). Applied about the origin.
  const toSurface = (g, saf) => ({e: g.e * saf, n: g.n * saf});
  const toGridFromSurface = (s, saf) => ({e: s.e / saf, n: s.n / saf});
  const api = {ZONES, toGrid, toLatLng, scale, toSurface, toGridFromSurface};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SPCS = api;
})(typeof window !== "undefined" ? window : globalThis);
