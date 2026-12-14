// Landscape blocks: flat prisms (units: mm, Z up, lying on z = 0).

// Pentagon with interior angles A=120°, B=90°, C=120°, D=120°, E=90°.
// These angles force BC + CD = √3·AB (with AB = EA, BC = DE), so the five
// edges cannot all be equal. Keeping AB = BC = DE = EA = edge gives
// CD = (√3 − 1)·edge — the Cairo tiling pentagon.
export function cairoPentagon({ edge = 25 } = {}) {
  const short = (Math.sqrt(3) - 1) * edge;
  const names = ['A', 'B', 'C', 'D', 'E'];
  const lengths = [edge, edge, short, edge, edge];      // AB, BC, CD, DE, EA
  const turns = [90, 60, 60, 90, 60];                    // exterior turn at B, C, D, E, A
  let pts = [[0, 0]], d = 0;
  for (let i = 0; i < 4; i++) {
    const p = pts[i], r = d * Math.PI / 180;
    pts.push([p[0] + lengths[i] * Math.cos(r), p[1] + lengths[i] * Math.sin(r)]);
    d += turns[i];
  }
  // Centre on the centroid and point corner A along +y
  const c = pts.reduce((s, p) => [s[0] + p[0] / 5, s[1] + p[1] / 5], [0, 0]);
  pts = pts.map(p => [p[0] - c[0], p[1] - c[1]]);
  const rot = Math.PI / 2 - Math.atan2(pts[0][1], pts[0][0]);
  const cs = Math.cos(rot), sn = Math.sin(rot);
  pts = pts.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]);
  return { points: pts, names, lengths, angles: [120, 90, 120, 120, 90] };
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
  return { ...buildPrism(pent.points, thickness, { id: 'base-shape', name: 'Base Shape' }), pentagon: pent, thickness };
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
