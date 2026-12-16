// Landscape blocks: flat prisms (units: mm, Z up, lying on z = 0).
import { closeWithPins, PIN_DEFAULTS } from './pins.js';

// The base shape: an equilateral Cairo-type pentagon, corners A (apex), B, C,
// D, E counter-clockwise, with 90° at B and E and all five edges `edge` long;
// then A ≈ 131.41° and C = D ≈ 114.30°. It tiles the plane (Cairo tiling) by
// quarter turns about B and E.
function walkPentagon(lengths, apex) {
  const c = (360 - apex) / 2, turns = [90, 180 - c, 180 - c, 90]; // exterior turns at B, C, D, E
  const pts = [[0, 0]]; let d = 0;
  for (let i = 0; i < 4; i++) {
    const p = pts[i], r = d * Math.PI / 180;
    pts.push([p[0] + lengths[i] * Math.cos(r), p[1] + lengths[i] * Math.sin(r)]);
    d += turns[i];
  }
  return pts;
}

export const SHAPE = { id: 'base-shape', name: 'Base Shape' };

export function cairoPentagon({ edge = 25 } = {}) {
  const walk = [edge, edge, edge, edge];   // AB, BC, CD, DE
  // Solve the apex angle so the closing edge EA also equals `edge`
  let lo = 100, hi = 170;
  for (let k = 0; k < 200; k++) {
    const m = (lo + hi) / 2, e = walkPentagon(walk, m)[4];
    if (Math.hypot(e[0], e[1]) > edge) lo = m; else hi = m;
  }
  const apex = (lo + hi) / 2;
  // Walk A→B→C→D→E; E→A closes the outline
  let pts = walkPentagon(walk, apex);
  // Centre on the centroid and point corner A along +y
  const c = pts.reduce((s, p) => [s[0] + p[0] / 5, s[1] + p[1] / 5], [0, 0]);
  pts = pts.map(p => [p[0] - c[0], p[1] - c[1]]);
  const rot = Math.PI / 2 - Math.atan2(pts[0][1], pts[0][0]);
  const cs = Math.cos(rot), sn = Math.sin(rot);
  pts = pts.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]);
  const lengths = pts.map((q, i) => { const r = pts[(i + 1) % 5]; return Math.hypot(r[0] - q[0], r[1] - q[1]); });
  const angles = pts.map((q, i) => {
    const p = pts[(i + 4) % 5], r = pts[(i + 1) % 5];
    const u = [p[0] - q[0], p[1] - q[1]], w = [r[0] - q[0], r[1] - q[1]];
    return Math.acos((u[0] * w[0] + u[1] * w[1]) / Math.hypot(...u) / Math.hypot(...w)) * 180 / Math.PI;
  });
  return { points: pts, names: ['A', 'B', 'C', 'D', 'E'], lengths, angles };
}

// Short text descriptions used by the demos
export const fmtAngle = (a) => `${Math.round(a * 10) / 10}°`;
export function describePentagon(pent) {
  const L = pent.lengths, allEq = L.every(l => Math.abs(l - L[0]) < 1e-6);
  const edges = allEq ? `edges ${+L[0].toFixed(2)} mm × 5` : `edges ${+L[0].toFixed(2)} × 4, ${L[2].toFixed(2)} × 1 mm`;
  return `${edges} · angles ${pent.angles.map(fmtAngle).join(' ')}`;
}

// Extrude a convex CCW polygon into a closed prism of the given thickness.
export function buildPrism(points, thickness, { id = 'prism', name = 'Prism' } = {}) {
  const n = points.length;
  const positions = [...points.map(([x, y]) => [x, y, 0]), ...points.map(([x, y]) => [x, y, thickness])];
  const triangles = [];
  for (let i = 1; i < n - 1; i++) {
    triangles.push([n, n + i, n + i + 1]);   // top, facing +z
    triangles.push([0, i + 1, i]);           // bottom, facing −z
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    triangles.push([i, j, j + n], [i, j + n, i + n]);
  }
  return { id, name, positions, triangles };
}

export function buildBase({ edge = 25, thickness = 7 } = {}) {
  const pent = cairoPentagon({ edge });
  return { ...buildPrism(pent.points, thickness, SHAPE), pentagon: pent, thickness };
}

export const applyT = (T, [x, y]) => [T[0] * x - T[1] * y + T[2], T[1] * x + T[0] * y + T[3]];

// Cairo tiling as a lattice of four-tile clusters (base, its partner across
// the short edge, and the tiles across BC and DE). Cluster i·L + j·R for all
// integers i, j covers the plane. Transforms are [cos, sin, tx, ty].
export function cairoLattice(pent) {
  const P = pent.points;
  const rot = (c, deg) => {
    const r = deg * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    return [cs, sn, c[0] - (cs * c[0] - sn * c[1]), c[1] - (sn * c[0] + cs * c[1])];
  };
  const mid = [(P[2][0] + P[3][0]) / 2, (P[2][1] + P[3][1]) / 2];
  const cluster = [[1, 0, 0, 0], rot(mid, 180), rot(P[1], -90), rot(P[4], 90)];
  const l = applyT(cluster[2], P[3]), r = applyT(cluster[3], P[2]);
  return { cluster, L: [l[0] - P[0][0], l[1] - P[0][1]], R: [r[0] - P[0][0], r[1] - P[0][1]] };
}

// Tiles of clusters i·L + j·R for the given (i, j) pairs
export function cairoTiles(pent, cells) {
  const { cluster, L, R } = cairoLattice(pent);
  return cells.flatMap(([i, j]) => {
    const ox = i * L[0] + j * R[0], oy = i * L[1] + j * R[1];
    return cluster.map(T => [T[0], T[1], T[2] + ox, T[3] + oy]);
  });
}

// The 16-tile patch: four clusters at 0, L, R, L+R
export const cairoPatch = (pent) => cairoTiles(pent, [[0, 0], [1, 0], [0, 1], [1, 1]]);

// ── Sloped top ─────────────────────────────────────────────────────────
// Ease with zero slope at both ends; k sets the steepness (k = 1 is linear).
export const ease = (u, k) => {
  if (u <= 0) return 0; if (u >= 1) return 1;
  const a = Math.pow(u, k), b = Math.pow(1 - u, k);
  return a / (a + b);
};

export const SLOPE_DEFAULTS = {
  thickness: 5,     // height at the corners
  edgeRise: 1.5,    // extra height at each edge midpoint
  centerRise: 3.5,  // extra height at the centre
  edgeCurve: 1.8,   // steepness of the edge profile
  centerCurve: 1.2, // steepness of the rise from the edges to the centre
  hollow: false,    // carve a support-free cavity into the underside
  wall: 1.6,        // side wall thickness at the bed when hollow
  roof: 1.6,        // minimum thickness under the top surface when hollow
  pillar: 3,        // radius of the central support pillar at the bed when hollow (0 = none)
  ceiling: 'follow', // 'flat': cavity tops out in one flat bridge (one clean bridge, less saving)
                     // 'follow': ceiling follows the top surface (more saving; with the pillar, bridges stay short)
  edgeSteps: 32,    // samples per edge
  rings: 32,        // rings from edge to centre
};

// Height above the corners at a point on an edge (t = 0..1 along the edge).
// Depends only on the distance from the nearer corner, so the two tiles that
// share an edge give it exactly the same profile.
export const edgeHeight = (t, o) => o.edgeRise * ease(1 - Math.abs(2 * t - 1), o.edgeCurve);

// Smooth height field over the pentagon (no creases):
//  · d_i = distance to edge i; a soft minimum of the d_i, normalised to 0..1,
//    measures "how far inside" a point is without the fold a plain minimum has.
//  · Each edge's profile is carried inward with weight ∝ d_i^−Q, so it is exact
//    on its own edge and fades smoothly away from it.
//  · Both terms have zero slope across every edge, so neighbouring tiles meet
//    at the same height and the same (flat) slope.
const SOFTMIN_K = 4, BLEND_Q = 4;
export function slopeField(pent, opts = {}) {
  const o = { ...SLOPE_DEFAULTS, ...opts };
  const P = pent.points, nP = P.length;
  const E = P.map((a, i) => {
    const b = P[(i + 1) % nP], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    return { a, ux: dx / L, uy: dy / L, L };   // inward normal is (−uy, ux) for a CCW outline
  });
  const dist = (x, y) => E.map(e => Math.max(1e-9, (x - e.a[0]) * -e.uy + (y - e.a[1]) * e.ux));
  const soft = (d) => Math.pow(d.reduce((s, v) => s + Math.pow(v, -SOFTMIN_K), 0), -1 / SOFTMIN_K);
  // Normalise the soft distance by its maximum inside the tile
  let rmax = 0;
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  for (let i = 0; i <= 80; i++) for (let j = 0; j <= 80; j++) {
    const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 80;
    const y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * j / 80;
    const d = dist(x, y);
    if (d.every(v => v > 1e-6)) rmax = Math.max(rmax, soft(d));
  }
  return (x, y) => {
    const d = dist(x, y);
    const c = ease(soft(d) / rmax, o.centerCurve);           // 0 on the edges, 1 at the top
    let wsum = 0, edge = 0;
    E.forEach((e, i) => {
      const t = Math.min(1, Math.max(0, ((x - e.a[0]) * e.ux + (y - e.a[1]) * e.uy) / e.L));
      const w = Math.pow(d[i], -BLEND_Q);
      wsum += w; edge += w * edgeHeight(t, o);
    });
    return o.thickness + (edge / wsum) * (1 - c) + o.centerRise * c;
  };
}

// Closed solid: flat bottom on z = 0, vertical sides, curved top.
export function buildSloped(pent, opts = {}) {
  const o = { ...SLOPE_DEFAULTS, ...opts };
  const P = pent.points, nP = P.length, N = o.edgeSteps, M = o.rings;
  const C = P.reduce((s, p) => [s[0] + p[0] / nP, s[1] + p[1] / nP], [0, 0]);

  // Boundary samples (corners shared) with their edge heights
  const bnd = [];
  for (let e = 0; e < nP; e++) {
    const a = P[e], b = P[(e + 1) % nP];
    for (let s = 0; s < N; s++) {
      const t = s / N;
      bnd.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], h: edgeHeight(t, o) });
    }
  }
  const B = bnd.length;
  const height = slopeField(pent, o);
  const positions = [], triangles = [];
  // Top: ring j = 0 is the boundary, ring M is the centre (one vertex)
  const top = (i, j) => (j === M ? B * M : j * B + (i % B));
  for (let j = 0; j < M; j++) {
    const s = 1 - j / M;                       // 1 at the edge, → 0 at the centre
    for (const { p, h } of bnd) {
      const x = C[0] + (p[0] - C[0]) * s, y = C[1] + (p[1] - C[1]) * s;
      positions.push([x, y, j === 0 ? o.thickness + h : height(x, y)]);
    }
  }
  positions.push([C[0], C[1], height(C[0], C[1])]);
  for (let j = 0; j < M; j++) for (let i = 0; i < B; i++) {
    if (j === M - 1) triangles.push([top(i, j), top(i + 1, j), top(i, M)]);
    else triangles.push([top(i, j), top(i + 1, j), top(i + 1, j + 1)], [top(i, j), top(i + 1, j + 1), top(i, j + 1)]);
  }
  const topTriangles = triangles.length;     // the curved top
  const id = 'base-shape-sloped'
    + (o.pins ? '-pins' : '') + (o.hollow ? '-hollow' : '');
  if (o.pins) {
    // walls with alignment pins and sockets (js/pins.js)
    const pinOpts = { ...PIN_DEFAULTS, ...(o.pins === true ? {} : o.pins) };
    const r = closeWithPins(pent, o, height, positions, triangles, i => top(i, 0), N, M, pinOpts);
    return { id, name: id, positions, triangles, topTriangles, smoothTriangles: r.smoothTriangles, cavity: r.cavity,
      options: o, pins: pinOpts, height: Math.max(...positions.map(p => p[2])) };
  }
  const bot0 = positions.length;
  for (const { p } of bnd) positions.push([p[0], p[1], 0]);
  let cavity = null;
  if (!o.hollow) {
    const botC = positions.length; positions.push([C[0], C[1], 0]);
    for (let i = 0; i < B; i++) triangles.push([botC, bot0 + (i + 1) % B, bot0 + i]);   // bottom, facing −z
  } else {
    cavity = carveCavity(pent, o, height, positions, triangles, bot0, B, N, M);
  }
  const smoothTriangles = triangles.length;  // top (+ cavity) use smooth shading
  for (let i = 0; i < B; i++) {
    const j = (i + 1) % B;
    triangles.push([bot0 + i, bot0 + j, top(j, 0)], [bot0 + i, top(j, 0), top(i, 0)]); // side wall
  }
  return { id, name: id, positions, triangles, topTriangles, smoothTriangles, cavity,
    options: o, height: Math.max(...positions.map(p => p[2])) };
}

// Hollow underside, printable without supports: the cavity starts at the bed
// `wall` mm inside the outline and rises at 45° (the usual overhang limit).
// It stops either at one flat ceiling `roof` mm under the lowest point of the
// top (ceiling 'flat': a single horizontal bridge, the cleanest to print) or
// `roof` mm under the top surface everywhere (ceiling 'follow': more saving,
// but the bridge is curved). A central pillar, also flared at 45°, turns the
// cavity into a ring so every bridge is short.
// `custom.inner(I)` may supply the inner outline (z = 0) from the inset corners I;
// with `custom.ring === false` the bottom ring is left to the caller.
export function carveCavity(pent, o, height, positions, triangles, bot0, B, N, M, custom = {}) {
  const P = pent.points, nP = P.length;
  const lines = P.map((a, i) => {
    const b = P[(i + 1) % nP], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    const nx = -dy / L, ny = dx / L;                          // inward normal
    return { px: a[0] + nx * o.wall, py: a[1] + ny * o.wall, dx: dx / L, dy: dy / L, nx, ny };
  });
  // Inner outline: intersections of consecutive offset edges
  const I = P.map((_, i) => {
    const l1 = lines[(i + nP - 1) % nP], l2 = lines[i];
    const det = l1.dx * -l2.dy - l1.dy * -l2.dx;
    const t = ((l2.px - l1.px) * -l2.dy - (l2.py - l1.py) * -l2.dx) / det;
    return [l1.px + l1.dx * t, l1.py + l1.dy * t];
  });
  const Ci = I.reduce((s, p) => [s[0] + p[0] / nP, s[1] + p[1] / nP], [0, 0]);
  const dIn = (x, y) => Math.min(...lines.map(l => (x - l.px) * l.nx + (y - l.py) * l.ny));
  const capPts = [], openPts = [];
  const ceil = (x, y) => {
    let d = Math.max(0, dIn(x, y));
    if (o.pillar > 0) d = Math.min(d, Math.max(0, Math.hypot(x - Ci[0], y - Ci[1]) - o.pillar));
    // extra solid columns (e.g. around holes), flared at 45° like the pillar
    for (const c of o.pillars || []) d = Math.min(d, Math.max(0, Math.hypot(x - c.x, y - c.y) - c.r));
    let cap = Math.max(0, o.ceiling === 'follow' ? height(x, y) - o.roof : o.thickness - o.roof);
    if (cap < 1.2) cap = 0;          // a cavity lower than this isn't worth bridging: leave it solid
    return { z: Math.min(d, cap), capped: cap < d && cap > 0 };   // at cap 0 the "ceiling" is just the bed
  };
  let inner = [];
  if (custom.inner) inner = custom.inner(I);
  else for (let e = 0; e < nP; e++) {
    const a = I[e], b = I[(e + 1) % nP];
    for (let k = 0; k < N; k++) inner.push([a[0] + (b[0] - a[0]) * k / N, a[1] + (b[1] - a[1]) * k / N]);
  }
  const in0 = positions.length;
  for (const p of inner) positions.push([p[0], p[1], 0]);
  // Bottom ring between the outline and the inner outline, facing −z
  if (custom.ring !== false) for (let i = 0; i < B; i++) {
    const j = (i + 1) % B;
    triangles.push([bot0 + i, in0 + i, in0 + j], [bot0 + i, in0 + j, bot0 + j]);
  }
  B = inner.length;                // the ceiling grid follows the inner outline
  // Cavity ceiling: radial grid from the inner outline (z = 0) to the centre, facing down
  const ring1 = positions.length;
  const cv = (i, j) => (j === 0 ? in0 + (i % B) : j === M ? ring1 + B * (M - 1) : ring1 + (j - 1) * B + (i % B));
  for (let j = 1; j < M; j++) {
    const s = 1 - j / M;
    for (const p of inner) {
      const x = Ci[0] + (p[0] - Ci[0]) * s, y = Ci[1] + (p[1] - Ci[1]) * s, c = ceil(x, y);
      positions.push([x, y, c.z]);
      (c.capped ? capPts : openPts).push([x, y]);
    }
  }
  { const c = ceil(Ci[0], Ci[1]); positions.push([Ci[0], Ci[1], c.z]); (c.capped ? capPts : openPts).push(Ci); }
  for (let j = 0; j < M; j++) for (let i = 0; i < B; i++) {
    if (j === M - 1) triangles.push([cv(i, j), cv(i, M), cv(i + 1, j)]);
    else triangles.push([cv(i, j), cv(i + 1, j + 1), cv(i + 1, j)], [cv(i, j), cv(i, j + 1), cv(i + 1, j + 1)]);
  }
  // Bridge span: twice the farthest any ceiling point sits from the sloped
  // (self-supporting) part of the cavity
  let far = 0;
  for (let a = 0; a < capPts.length; a += 2) {
    let near = Infinity;
    for (let b = 0; b < openPts.length; b += 2) near = Math.min(near, Math.hypot(capPts[a][0] - openPts[b][0], capPts[a][1] - openPts[b][1]));
    far = Math.max(far, near);
  }
  const bridge = capPts.length ? 2 * far : 0;
  return { inner: I, bridge, in0, innerCount: inner.length };
}

// ── Print plate: 8 blocks, packed as two tiling clusters of four ───────
// Each group of four comes from the tiling cluster (so it nests tightly);
// the tiles are pushed apart from the cluster centre until every pair is at
// least `gap` mm apart. Returns tiles as { T: [cos, sin, tx, ty] }.
function polyDist(A, B) {
  const segPt = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
  };
  const inside = (p, Q) => Q.every((a, i) => { const b = Q[(i + 1) % Q.length]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0; });
  if (A.some(p => inside(p, B)) || B.some(p => inside(p, A))) return 0;
  let d = Infinity;
  for (const p of A) for (let i = 0; i < B.length; i++) d = Math.min(d, segPt(p, B[i], B[(i + 1) % B.length]));
  for (const p of B) for (let i = 0; i < A.length; i++) d = Math.min(d, segPt(p, A[i], A[(i + 1) % A.length]));
  return d;
}

function spreadCluster(pent, gap, count = 4) {
  const cluster = cairoLattice(pent).cluster.slice(0, count);
  const polys = (lam) => {
    const cs = cluster.map(T => applyT(T, [0, 0]));
    const cc = cs.reduce((s, c) => [s[0] + c[0] / count, s[1] + c[1] / count], [0, 0]);
    return cluster.map((T, k) => {
      const U = [T[0], T[1], T[2] + (cs[k][0] - cc[0]) * lam, T[3] + (cs[k][1] - cc[1]) * lam];
      return { T: U, poly: pent.points.map(p => applyT(U, p)) };
    });
  };
  const minGap = (lam) => { const t = polys(lam); let m = Infinity;
    for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) m = Math.min(m, polyDist(t[a].poly, t[b].poly)); return m; };
  let lo = 0, hi = 2;
  for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (minGap(mid) >= gap) hi = mid; else lo = mid; }
  return polys(hi);
}

// Where to put group g2 next to group g1: try every direction around g1 (and g2
// turned half a turn), slide g2 in from far away until it is `gap` mm from g1,
// and keep the placement with the smallest convex hull, i.e. the blocks as
// close together as possible (short travel between them). The two clusters end
// up interlocked, much like neighbouring clusters in the tiling.
function hullArea(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  const h = [...half(p), ...half(p.reverse())];
  let a = 0; for (let i = 0; i < h.length; i++) { const u = h[i], v = h[(i + 1) % h.length]; a += u[0] * v[1] - v[0] * u[1]; }
  return Math.abs(a) / 2;
}

function nestle(polys1, polys2, gap) {
  const boxOf = (ps) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const P of ps) for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return [x0, y0, x1, y1]; };
  const centre = (ps) => { const b = boxOf(ps); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
  const c1 = centre(polys1);
  const gapBetween = (ps) => { let m = Infinity;
    for (const A of polys1) for (const B of ps) { m = Math.min(m, polyDist(A, B)); if (m < gap) return m; } return m; };
  let best = null;
  for (const flip of [1, -1]) {
    // g2 centred on g1's centre, optionally turned 180°
    const c2 = centre(polys2);
    const base = polys2.map(P => P.map(([x, y]) => [flip * (x - c2[0]) + c1[0], flip * (y - c2[1]) + c1[1]]));
    const place = (th, t) => { const dx = Math.cos(th) * t, dy = Math.sin(th) * t;
      return { dx, dy, ps: base.map(P => P.map(([x, y]) => [x + dx, y + dy])) }; };
    const tryDir = (th) => {
      // walk in from far, then bisect the last step
      let ok = 200, t = 200;
      while (t > 0 && gapBetween(place(th, t - 2).ps) >= gap) { t -= 2; ok = t; }
      let lo = Math.max(0, ok - 2), hi = ok;
      if (gapBetween(place(th, lo).ps) >= gap) hi = lo;
      else for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (gapBetween(place(th, m).ps) >= gap) hi = m; else lo = m; }
      const pl = place(th, hi);
      return { flip, th, ...pl, area: hullArea([...polys1, ...pl.ps].flat()) };
    };
    const consider = (r) => { if (!best || r.area < best.area - 1e-6) best = r; };
    let local = null;
    for (let d = 0; d < 360; d += 4) { const r = tryDir(d * Math.PI / 180); consider(r); if (!local || r.area < local.area) local = r; }
    for (let d = -4; d <= 4; d += 0.25) consider(tryDir(local.th + d * Math.PI / 180));
  }
  return best;
}

// layout: 'nested' (the two clusters interlocked) or 'side' (side by side)
export function printPlate({ gap = 3, layout = 'nested' } = {}) {
  const pent = cairoPentagon();
  const groups = [0, 1].map(() => {
    const tiles = spreadCluster(pent, gap);
    const xs = tiles.flatMap(t => t.poly.map(p => p[0])), ys = tiles.flatMap(t => t.poly.map(p => p[1]));
    return { tiles, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
  const [g1, g2] = groups;
  const shift = (g, dx, dy) => { g.tiles.forEach(t => { t.T = [t.T[0], t.T[1], t.T[2] + dx, t.T[3] + dy]; t.poly = t.poly.map(p => [p[0] + dx, p[1] + dy]); }); };
  const turn = (g) => { g.tiles.forEach(t => { t.T = [-t.T[0], -t.T[1], -t.T[2], -t.T[3]]; t.poly = t.poly.map(p => [-p[0], -p[1]]); }); };
  if (layout === 'side') {
    // Side by side, bottoms aligned
    shift(g2, g1.box[2] + gap - g2.box[0], g1.box[1] - g2.box[1]);
  } else {
    const n = nestle(g1.tiles.map(t => t.poly), g2.tiles.map(t => t.poly), gap);
    // reproduce nestle's placement: centre on g1, turn if needed, then slide
    const bc = (g) => { const b = [Math.min(...g.tiles.flatMap(t => t.poly.map(p => p[0]))), Math.min(...g.tiles.flatMap(t => t.poly.map(p => p[1]))),
      Math.max(...g.tiles.flatMap(t => t.poly.map(p => p[0]))), Math.max(...g.tiles.flatMap(t => t.poly.map(p => p[1])))]; return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
    const c1 = bc(g1), c2 = bc(g2);
    shift(g2, -c2[0], -c2[1]);
    if (n.flip < 0) turn(g2);
    shift(g2, c1[0] + n.dx, c1[1] + n.dy);
    // Turn the whole plate to its smallest bounding box, to fit the bed
    const pts = groups.flatMap(g => g.tiles.flatMap(t => t.poly));
    let bestA = Infinity, bestR = 0;
    for (let d = 0; d < 180; d += 0.5) {
      const r = d * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of pts) { const u = c * x - sn * y, v = sn * x + c * y; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      // prefer wide over tall
      const A = (x1 - x0) * (y1 - y0) + (y1 - y0 > x1 - x0 ? 1e6 : 0);
      if (A < bestA - 1e-6) { bestA = A; bestR = r; }
    }
    const c = Math.cos(bestR), sn = Math.sin(bestR);
    const R = (T) => [c * T[0] - sn * T[1], sn * T[0] + c * T[1], c * T[2] - sn * T[3], sn * T[2] + c * T[3]];
    groups.forEach(g => g.tiles.forEach(t => { t.T = R(t.T); t.poly = t.poly.map(([x, y]) => [c * x - sn * y, sn * x + c * y]); }));
  }
  // Centre the whole plate on the origin
  const all = groups.flatMap(g => g.tiles.flatMap(t => t.poly));
  const box = [Math.min(...all.map(p => p[0])), Math.min(...all.map(p => p[1])), Math.max(...all.map(p => p[0])), Math.max(...all.map(p => p[1]))];
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  groups.forEach(g => shift(g, -cx, -cy));
  let minGap = Infinity;
  const polys = groups.flatMap(g => g.tiles.map(t => t.poly));
  for (let a = 0; a < polys.length; a++) for (let b = a + 1; b < polys.length; b++) minGap = Math.min(minGap, polyDist(polys[a], polys[b]));
  return {
    tiles: groups.flatMap(g => g.tiles.map(t => ({ T: t.T }))),
    size: [box[2] - box[0], box[3] - box[1]], minGap, hull: hullArea(all),
  };
}

// A test pair: a block and its neighbour across one side, as in the tiling,
// moved apart to `gap` mm and turned so the pair lies along x. Printed and
// pushed together along that side, they show how well the pins fit.
export function testPair({ gap = 3 } = {}) {
  const pent = cairoPentagon();
  const tiles = spreadCluster(pent, gap, 2);
  const cs = tiles.map(t => applyT(t.T, [0, 0]));
  const r = -Math.atan2(cs[1][1] - cs[0][1], cs[1][0] - cs[0][0]), c = Math.cos(r), sn = Math.sin(r);
  const mid = [(cs[0][0] + cs[1][0]) / 2, (cs[0][1] + cs[1][1]) / 2];
  const out = tiles.map(t => {
    const T = [t.T[0], t.T[1], t.T[2] - mid[0], t.T[3] - mid[1]];
    return { T: [c * T[0] - sn * T[1], sn * T[0] + c * T[1], c * T[2] - sn * T[3], sn * T[2] + c * T[3]] };
  });
  const all = out.flatMap(t => pent.points.map(p => applyT(t.T, p)));
  const box = [Math.min(...all.map(p => p[0])), Math.min(...all.map(p => p[1])), Math.max(...all.map(p => p[0])), Math.max(...all.map(p => p[1]))];
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  out.forEach(t => { t.T[2] -= cx; t.T[3] -= cy; });
  const polys = out.map(t => pent.points.map(p => applyT(t.T, p)));
  return { tiles: out, size: [box[2] - box[0], box[3] - box[1]], minGap: polyDist(polys[0], polys[1]) };
}

// Place a mesh with a 2D transform [cos, sin, tx, ty] (rotation about z)
export function transformMesh(mesh, T, id) {
  return { ...mesh, id: id || mesh.id,
    positions: mesh.positions.map(([x, y, z]) => [T[0] * x - T[1] * y + T[2], T[1] * x + T[0] * y + T[3], z]) };
}

// A flat regular hexagon with the same alignment pins and sockets as the
// landscape blocks (any edge-to-edge tiling works with them: every side has its
// pin right of the middle and its socket left, so neighbours always mesh).
export const FLAT_DEFAULTS = { edge: 25, thickness: 6, pins: true, hollow: false };
export function hexagon(edge = 25) {
  // counter-clockwise, flat sides at top and bottom
  return { points: [...Array(6)].map((_, k) => [edge * Math.cos(k * Math.PI / 3), edge * Math.sin(k * Math.PI / 3)]) };
}
export function buildFlatHexagon(opts = {}) {
  const o = { ...FLAT_DEFAULTS, ...opts };
  const hex = hexagon(o.edge);
  const mesh = buildSloped(hex, { thickness: o.thickness, edgeRise: 0, centerRise: 0, pins: o.pins, hollow: o.hollow, pillar: 3 });
  const id = `flat-hexagon-${o.edge}mm-${o.thickness}mm${o.pins ? '-pins' : ''}${o.hollow ? '-hollow' : ''}`;
  return { ...mesh, id, name: 'Flat hexagon', hex };
}
