// Printable mesh: a polyhedron with a blind cylindrical hole in the middle
// of every face, as one closed, manifold triangle mesh (units: mm, Z up).
import { v3, buildSolid, SOLIDS } from './polyhedra.js';

const { add, sub, mul, dot, cross, len, norm } = v3;

export const DEFAULTS = {
  diameter: 25,     // circumscribed sphere diameter
  holeRadius: 1,    // 1 mm radius (2 mm diameter)
  holeDepth: 2,     // 2 mm deep
  edgeDivisions: 12 // points per polygon edge; sets hole resolution (triangle face → 36-gon)
};

export function buildPrintable(def, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const solid = buildSolid(def, o);
  const V = solid.vertices;
  const pos = V.map(p => p.slice());
  const tris = [];
  const S = o.edgeDivisions;

  // Shared edge subdivision points (identical for both faces of an edge)
  const edgePts = new Map();
  function edgeChain(a, b) {
    const lo = Math.min(a, b), hi = Math.max(a, b), key = lo + '_' + hi;
    if (!edgePts.has(key)) {
      const ids = [];
      for (let s = 1; s < S; s++) {
        ids.push(pos.length);
        pos.push(add(V[lo], mul(sub(V[hi], V[lo]), s / S)));
      }
      edgePts.set(key, ids);
    }
    const ids = edgePts.get(key);
    return a === lo ? ids : [...ids].reverse();
  }

  let minWall = Infinity;
  for (const f of solid.faceList) {
    // Outer loop with subdivided edges, CCW around outward normal
    const loop = [];
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      loop.push(a, ...edgeChain(a, b));
    }
    const C = mul(f.reduce((s, k) => add(s, V[k]), [0, 0, 0]), 1 / f.length);
    const n = norm(cross(sub(V[f[1]], V[f[0]]), sub(V[f[2]], V[f[0]])));
    const inr = len(sub(mul(add(V[f[0]], V[f[1]]), 0.5), C)); // polygon inradius
    minWall = Math.min(minWall, inr - o.holeRadius);

    // Circle points at the same angles as the loop points (radial wedges)
    const down = mul(n, -o.holeDepth);
    const top = [], bot = [];
    for (const k of loop) {
      const dir = norm(sub(pos[k], C));
      const p = add(C, mul(dir, o.holeRadius));
      top.push(pos.length); pos.push(p);
      bot.push(pos.length); pos.push(add(p, down));
    }
    const bc = pos.length; pos.push(add(C, down));

    const m = loop.length;
    for (let s = 0; s < m; s++) {
      const t = (s + 1) % m;
      // face ring (outward)
      tris.push([loop[s], loop[t], top[t]], [loop[s], top[t], top[s]]);
      // hole wall (facing the hole axis)
      tris.push([top[s], top[t], bot[t]], [top[s], bot[t], bot[s]]);
      // hole floor (facing out of the hole)
      tris.push([bc, bot[s], bot[t]]);
    }
  }

  return { ...solid, positions: pos, triangles: tris, minWall, options: o };
}

export function buildAll(opts) {
  return SOLIDS.map(d => buildPrintable(d, opts));
}

// ── Plate layout: everything on z = 0 in a grid ────────────────────────
export function plateLayout(meshes, { cols = 6, pitch = 30 } = {}) {
  const rows = Math.ceil(meshes.length / cols);
  return meshes.map((m, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    return [(c - (cols - 1) / 2) * pitch, ((rows - 1) / 2 - r) * pitch, 0];
  });
}

// ── OBJ export ─────────────────────────────────────────────────────────
const f4 = (x) => (Math.abs(x) < 5e-5 ? 0 : x).toFixed(4);

export function toOBJ(items) {
  // items: [{ mesh, offset }]
  const lines = ['# Printable geometries — units: millimetres, +Z up', ''];
  let base = 1;
  for (const { mesh, offset = [0, 0, 0] } of items) {
    lines.push(`o ${mesh.id}`);
    for (const p of mesh.positions) lines.push(`v ${f4(p[0] + offset[0])} ${f4(p[1] + offset[1])} ${f4(p[2] + offset[2])}`);
    for (const t of mesh.triangles) lines.push(`f ${t[0] + base} ${t[1] + base} ${t[2] + base}`);
    lines.push('');
    base += mesh.positions.length;
  }
  return lines.join('\n');
}

// ── Mesh checks (used by tools/check.mjs and shown in the UI) ──────────
export function meshStats(mesh) {
  const P = mesh.positions;
  let vol = 0;
  const edges = new Map();
  for (const [a, b, c] of mesh.triangles) {
    vol += dot(P[a], cross(P[b], P[c])) / 6;
    for (const [x, y] of [[a, b], [b, c], [c, a]]) {
      const k = x + '_' + y;
      edges.set(k, (edges.get(k) || 0) + 1);
    }
  }
  let bad = 0;
  for (const [k, cnt] of edges) {
    const [x, y] = k.split('_');
    if (cnt !== 1 || edges.get(y + '_' + x) !== 1) bad++;
  }
  return { volume: vol, badEdges: bad, triangles: mesh.triangles.length, vertices: P.length };
}
