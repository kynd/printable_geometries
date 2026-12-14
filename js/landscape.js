// Landscape blocks: flat prisms (units: mm, Z up, lying on z = 0).

// Cairo-type pentagons, corners A (apex), B, C, D, E counter-clockwise,
// with 90° at B and E and AB = BC = DE = EA = edge.
//  variant 'base':        A = C = D = 120°. These angles force BC + CD = √3·AB,
//                         so CD = (√3 − 1)·edge (18.30 mm for 25 mm).
//  variant 'equilateral': all five edges equal; then A ≈ 131.41°, C = D ≈ 114.30°.
// Both tile the plane (Cairo tiling) by quarter turns about B and E.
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

export const VARIANTS = {
  base:        { id: 'base-shape',             name: 'Base Shape' },
  equilateral: { id: 'base-shape-equilateral', name: 'Equilateral Base Shape' },
};

export function cairoPentagon({ edge = 25, variant = 'base' } = {}) {
  let apex = 120, walk = [edge, edge, (Math.sqrt(3) - 1) * edge, edge]; // AB, BC, CD, DE
  if (variant === 'equilateral') {
    walk = [edge, edge, edge, edge];
    // Solve the apex angle so the closing edge EA also equals `edge`
    let lo = 100, hi = 170;
    for (let k = 0; k < 200; k++) {
      const m = (lo + hi) / 2, e = walkPentagon(walk, m)[4];
      if (Math.hypot(e[0], e[1]) > edge) lo = m; else hi = m;
    }
    apex = (lo + hi) / 2;
  }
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
  return { points: pts, names: ['A', 'B', 'C', 'D', 'E'], lengths, angles, variant };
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

export function buildBase({ edge = 25, thickness = 7, variant = 'base' } = {}) {
  const pent = cairoPentagon({ edge, variant });
  return { ...buildPrism(pent.points, thickness, VARIANTS[variant]), pentagon: pent, thickness };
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
  thickness: 7,     // height at the corners
  edgeRise: 2,      // extra height at each edge midpoint
  centerRise: 5,    // extra height at the centre
  edgeCurve: 2.5,   // steepness of the edge profile
  centerCurve: 2.5, // steepness of the rise from the edges to the centre
  edgeSteps: 32,    // samples per edge
  rings: 32,        // rings from edge to centre
};

// Height above the corners at a point on an edge (t = 0..1 along the edge).
// Depends only on the distance from the nearer corner, so the two tiles that
// share an edge give it exactly the same profile.
const edgeHeight = (t, o) => o.edgeRise * ease(1 - Math.abs(2 * t - 1), o.edgeCurve);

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
  const P = pent.points;
  const E = P.map((a, i) => {
    const b = P[(i + 1) % 5], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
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
  const P = pent.points, N = o.edgeSteps, M = o.rings;
  const C = P.reduce((s, p) => [s[0] + p[0] / 5, s[1] + p[1] / 5], [0, 0]);

  // Boundary samples (corners shared) with their edge heights
  const bnd = [];
  for (let e = 0; e < 5; e++) {
    const a = P[e], b = P[(e + 1) % 5];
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
  // Bottom ring and centre
  const bot0 = positions.length;
  for (const { p } of bnd) positions.push([p[0], p[1], 0]);
  const botC = positions.length; positions.push([C[0], C[1], 0]);
  for (let i = 0; i < B; i++) {
    const j = (i + 1) % B;
    triangles.push([botC, bot0 + j, bot0 + i]);                 // bottom, facing −z
    triangles.push([bot0 + i, bot0 + j, top(j, 0)], [bot0 + i, top(j, 0), top(i, 0)]); // side wall
  }
  const id = `${pent.variant === 'equilateral' ? 'base-shape-equilateral' : 'base-shape'}-sloped`;
  const topTriangles = B * (2 * M - 1); // triangles[0 .. topTriangles) are the curved top
  return { id, name: id, positions, triangles, topTriangles, options: o, height: Math.max(...positions.map(p => p[2])) };
}
