// Validate every solid: face count, closed/manifold mesh, positive volume,
// fits the sphere, sits on z = 0, and holes don't break into each other.
// Usage: node tools/check.mjs
import { SOLIDS } from '../js/polyhedra.js';
import { buildPrintable, meshStats } from '../js/printable.js';
import { buildBase } from '../js/landscape.js';

const v = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => Math.hypot(...a),
};

// Closest distance between segments p0-p1 and q0-q1 (sampled; fine for a check)
function segDist(p0, p1, q0, q1) {
  let best = Infinity;
  const N = 40;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const a = p0.map((x, k) => x + (p1[k] - x) * i / N);
    const b = q0.map((x, k) => x + (q1[k] - x) * j / N);
    best = Math.min(best, v.len(v.sub(a, b)));
  }
  return best;
}

let fail = false;
const rows = [];
for (const def of SOLIDS) {
  const m = buildPrintable(def);
  const st = meshStats(m);
  const V = m.vertices;
  const R = Math.max(...V.map(p => v.len(v.sub(p, m.center))));
  const zmin = Math.min(...m.positions.map(p => p[2]));
  const o = m.options;

  // hole axes
  const holes = m.faceList.map(f => {
    const C = f.reduce((s, k) => s.map((x, i) => x + V[k][i]), [0, 0, 0]).map(x => x / f.length);
    const d = v.sub(C, m.center), dl = v.len(d), n = d.map(x => x / dl);
    return { C, n, B: C.map((x, i) => x - n[i] * o.holeDepth), dist: dl };
  });
  // hole-to-hole clearance (wall between neighbouring holes)
  let holeGap = Infinity;
  for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) {
    holeGap = Math.min(holeGap, segDist(holes[i].C, holes[i].B, holes[j].C, holes[j].B) - 2 * o.holeRadius);
  }
  // hole floor to opposite/other faces: material left under each hole floor
  let floorGap = Infinity;
  for (const h of holes) {
    for (const g of holes) {
      if (g === h) continue;
      // distance from hole floor rim to the plane of face g (inside is positive)
      const s = g.dist - v.dot(v.sub(h.B, m.center), g.n) - o.holeRadius;
      floorGap = Math.min(floorGap, s);
    }
  }

  const ok = m.faceList.length === def.faces && st.badEdges === 0 && st.volume > 0 &&
    R <= o.diameter / 2 + 1e-6 && Math.abs(zmin) < 1e-9 && m.minWall > 0 && holeGap > 0 && floorGap > 0;
  if (!ok) fail = true;
  rows.push({
    solid: def.name, faces: `${m.faceList.length}/${def.faces}`,
    edge_mm: m.edge.toFixed(2), height_mm: Math.max(...V.map(p => p[2])).toFixed(2),
    faceWall_mm: m.minWall.toFixed(2), holeGap_mm: holeGap.toFixed(2), floorGap_mm: floorGap.toFixed(2),
    badEdges: st.badEdges, vol_mm3: st.volume.toFixed(0), tris: st.triangles, ok: ok ? 'ok' : 'FAIL',
  });
}
console.table(rows);

// Landscape base: closed prism, correct angles/edges, 8 mm thick on z = 0
{
  const b = buildBase(), st = meshStats(b), P = b.pentagon.points;
  const ang = P.map((q, i) => {
    const p = P[(i + 4) % 5], r = P[(i + 1) % 5];
    const u = [p[0] - q[0], p[1] - q[1]], w = [r[0] - q[0], r[1] - q[1]];
    return Math.acos((u[0] * w[0] + u[1] * w[1]) / Math.hypot(...u) / Math.hypot(...w)) * 180 / Math.PI;
  });
  const edges = P.map((q, i) => Math.hypot(P[(i + 1) % 5][0] - q[0], P[(i + 1) % 5][1] - q[1]));
  const zs = b.positions.map(p => p[2]);
  const ok = st.badEdges === 0 && st.volume > 0 && Math.min(...zs) === 0 && Math.max(...zs) === 8 &&
    [120, 90, 120, 120, 90].every((a, i) => Math.abs(ang[i] - a) < 1e-9) &&
    edges.filter(e => Math.abs(e - 25) < 1e-9).length === 4;
  console.log(`Landscape base: angles ${ang.map(a => a.toFixed(1)).join('/')}, edges ${edges.map(e => e.toFixed(2)).join('/')} mm, ${ok ? 'ok' : 'FAIL'}`);
  if (!ok) fail = true;
}
if (fail) { console.error('Some solids failed checks'); process.exit(1); }
