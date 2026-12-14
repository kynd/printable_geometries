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

export function buildBase({ edge = 25, thickness = 8 } = {}) {
  const pent = cairoPentagon({ edge });
  return { ...buildPrism(pent.points, thickness, { id: 'landscape-base', name: 'Base' }), pentagon: pent, thickness };
}

// Cairo tiling around the base tile: built from the tiling's symmetries —
// quarter turns about the two 90° corners (B, E) and a half turn about the
// midpoint of the short edge CD. Returns 2D transforms [cos, sin, tx, ty].
export function cairoTiling(pent, radius = 70) {
  const P = pent.points;
  const rotAbout = (c, deg) => {
    const r = deg * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    return [cs, sn, c[0] - (cs * c[0] - sn * c[1]), c[1] - (sn * c[0] + cs * c[1])];
  };
  const mid = [(P[2][0] + P[3][0]) / 2, (P[2][1] + P[3][1]) / 2];
  const gens = [rotAbout(P[1], 90), rotAbout(P[4], 90), rotAbout(mid, 180)];
  const compose = (T, g) => [ // T ∘ g
    T[0] * g[0] - T[1] * g[1], T[1] * g[0] + T[0] * g[1],
    T[0] * g[2] - T[1] * g[3] + T[2], T[1] * g[2] + T[0] * g[3] + T[3]];
  const key = (T) => `${Math.round(T[2] * 1e3)},${Math.round(T[3] * 1e3)}`;
  const seen = new Map([[key([1, 0, 0, 0]), [1, 0, 0, 0]]]);
  const queue = [[1, 0, 0, 0]];
  while (queue.length) {
    const T = queue.shift();
    for (const g of gens) {
      const N = compose(T, g);
      if (Math.hypot(N[2], N[3]) > radius || seen.has(key(N))) continue;
      seen.set(key(N), N); queue.push(N);
    }
  }
  return [...seen.values()];
}
export const applyT = (T, [x, y]) => [T[0] * x - T[1] * y + T[2], T[1] * x + T[0] * y + T[3]];
