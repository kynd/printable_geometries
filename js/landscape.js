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
