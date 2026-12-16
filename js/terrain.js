// Terrain blocks on the Base Shape pentagons.
//
// Every terrain keeps the sloped Base Shape exactly along its edges (same
// heights, zero slope across the edge), so any terrain tile joins any other.
// The terrain is added on top of the base surface, faded in from the edges:
//
//   z(q) = base(q) + w(q) · T(q)
//
// w is 0 with zero slope on the edges and 1 a little way in, and T is the
// terrain's own shape (a rounded peak, a bowl, waves...), built from seeded noise.
import Delaunator from './vendor/delaunator.js';
import { SLOPE_DEFAULTS, slopeField, edgeHeight, ease, carveCavity } from './landscape.js';
import { makeNoise } from './noise.js';
import { closeWithPins, PIN_DEFAULTS } from './pins.js';

export const HOLE = { r: 1.4, depth: 4 };    // sockets for the optional parts: ⌀2.8, like the alignment-pin sockets (pegs are ⌀2.4, like the pins)

const centroid = (P) => P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]);
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

// Smooth "how far inside" measure, 0 on the edges and 1 at the deepest point
// (the same softened distance the base surface uses, so it has no folds).
function insideness(pent) {
  const P = pent.points;
  const E = P.map((a, i) => {
    const b = P[(i + 1) % 5], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    return { a, ux: dx / L, uy: dy / L };
  });
  const dist = (x, y) => E.map(e => (x - e.a[0]) * -e.uy + (y - e.a[1]) * e.ux);
  const soft = (d) => Math.pow(d.reduce((s, v) => s + Math.pow(Math.max(1e-9, v), -4), 0), -1 / 4);
  let rmax = 0;
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) {
    const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 60;
    const y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * j / 60;
    const d = dist(x, y);
    if (d.every(v => v > 1e-6)) rmax = Math.max(rmax, soft(d));
  }
  return { s: (x, y) => soft(dist(x, y)) / rmax, soft: (x, y) => soft(dist(x, y)), edgeDist: (x, y) => Math.min(...dist(x, y)) };
}

// ── Terrain kinds ──────────────────────────────────────────────────────
// Each has slider parameters (with defaults) and a shape T(x, y) in mm,
// relative to the tile's centroid. `holes` places the part sockets.
const P_ = (key, label, min, max, step, value, unit = 'mm') => ({ key, label, min, max, step, value, unit });

export const TERRAINS = {
  plane: {
    name: 'Plane',
    params: [],
    holesDefault: true,
    shape: () => () => 0,
    // three sockets spread as far apart as the tile allows: each at least 8 mm
    // from the edge and 16 mm from the others, so parts up to ⌀16 mm never touch
    // each other or the parts on the next tile
    holes: () => [[-12, 3.1], [12, 3.1], [0, -7.6]],
  },
  bowl: {
    name: 'Bowl',
    params: [
      P_('depth', 'Depth', 2, 9, 0.5, 7),
      P_('size', 'Size', 8, 17, 0.5, 13),
      P_('wobble', 'Shore wobble', 0, 6, 0.5, 2),
      P_('roughness', 'Roughness', 0, 2, 0.1, 0.3),
      P_('level', 'Water level', 3, 4.7, 0.1, 4.7),
    ],
    shape: (o, N) => {
      const c = [N.n2(3.1, 7.7) * 2, N.n2(5.3, 1.9) * 2];
      return (x, y) => {
        // warp the distance to the centre with very low-frequency noise for a softly uneven shore
        const wx = x + o.wobble * N.fbm(x / 26, y / 26, 1), wy = y + o.wobble * N.fbm(x / 26 + 9.2, y / 26 - 4.1, 1);
        const u = Math.hypot(wx - c[0], wy - c[1]) / o.size;
        const basin = ease(Math.min(1, (1 - Math.min(1, u)) / 0.55), 1.6);   // broad, flat-bottomed bowl
        return -o.depth * basin + o.roughness * N.fbm(x / 22 + 3, y / 22 - 7, 1) * (1 - basin);
      };
    },
  },
  waves: {
    name: 'Waves',
    params: [
      P_('amp', 'Wave height', 0, 4, 0.1, 1.6),
      P_('wavelength', 'Wavelength', 6, 30, 0.5, 16),
      P_('direction', 'Direction', 0, 180, 5, 30, '°'),
      P_('skew', 'Skew', 0, 0.9, 0.05, 0.6, ''),
      P_('warp', 'Warp', 0, 1.5, 0.05, 0.25, ''),
      P_('swell', 'Swell', 0, 3, 0.1, 0.6),
    ],
    shape: (o, N) => {
      const a = o.direction * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
      return (x, y) => {
        // phase along the wave direction, bent by noise so the crests meander
        const ph = 2 * Math.PI * ((x * dx + y * dy) / o.wavelength + o.warp * N.fbm(x / 30, y / 30, 1));
        // skewed sine: a gentle side and a steeper side, like dunes and breaking waves
        const wave = Math.sin(ph + o.skew * Math.sin(ph));
        const amp = o.amp * (0.8 + 0.3 * N.fbm(x / 28 + 4, y / 28 + 1, 1));
        return amp * wave + o.swell * N.fbm(x / 36 - 2, y / 36 + 6, 1);
      };
    },
  },
  'rounded-peak': {
    name: 'Rounded Peak',
    params: [
      P_('height', 'Height', 0, 20, 0.5, 7),
      P_('width', 'Width', 8, 24, 0.5, 16),
      P_('roughness', 'Roughness', 0, 3, 0.1, 0.8),
    ],
    holesDefault: true,
    centre: (o, N) => [N.n2(1.3, 4.4) * 2.5, N.n2(8.2, 2.6) * 2.5],
    shape: (o, N) => {
      const c = TERRAINS['rounded-peak'].centre(o, N);
      return (x, y) => {
        const wx = x + 3 * N.fbm(x / 16, y / 16, 3), wy = y + 3 * N.fbm(x / 16 + 5, y / 16 + 5, 3);
        const u = Math.min(1, Math.hypot(wx - c[0], wy - c[1]) / o.width);
        const bump = (1 - u * u) * (1 - u * u);           // rounded top, soft foot
        return o.height * bump + o.roughness * N.fbm(x / 9, y / 9, 3);
      };
    },
    // one socket, on the top
    holes: (o, N) => [TERRAINS['rounded-peak'].centre(o, N)],
  },
  'crater-peak': {
    name: 'Crater Peak',
    params: [
      P_('height', 'Height', 8, 40, 1, 16),
      P_('width', 'Width', 12, 30, 0.5, 18),
      P_('crater', 'Crater', 2, 7, 0.5, 4.5),
      P_('wrinkles', 'Wrinkles', 0, 3, 0.1, 1.4),
    ],
    holesDefault: true,
    pillar: 0,
    fine: true,
    foot: { gain: 0.3 }, band: 0.3,   // like the pointed peak: a concave foot, gentle at the edges
    centre: (o, N) => [N.n2(4.1, 2.7) * 1.5, N.n2(6.3, 8.8) * 1.5],
    shape: (o, N) => {
      const c = TERRAINS['crater-peak'].centre(o, N);
      return (x, y) => {
        const dx = x - c[0], dy = y - c[1], r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        // a cone with slightly concave flanks
        const u = Math.min(1, Math.max(0, (r - o.crater) / (o.width - o.crater)));
        let z = o.height * Math.pow(1 - u, 1.25);
        // the crater: a shallow bowl inside the rim
        if (r < o.crater) z = o.height - 1.6 * (1 - Math.pow(r / o.crater, 2));
        // wrinkles: low-frequency gullies running down the flanks, fading out at the rim
        const g = N.fbm(Math.cos(a) * 1.8 + 3, Math.sin(a) * 1.8 + r / 14, 2);
        return z + o.wrinkles * g * ease(Math.min(1, Math.max(0, (r - o.crater) / (o.crater * 1.5))), 2);
      };
    },
    // one socket, in the crater, for the smoke
    holes: (o, N) => [TERRAINS['crater-peak'].centre(o, N)],
  },
  'pointed-peak': {
    name: 'Pointed Peak',
    params: [
      P_('height', 'Height', 5, 45, 1, 28),
      P_('width', 'Width', 10, 30, 0.5, 18),
      P_('facets', 'Facets', 3, 9, 1, 5, ''),
      P_('peaks', 'Peaks', 1, 4, 1, 3, ''),
      P_('rough', 'Lower ridges', 0, 6, 0.1, 3),
      P_('detail', 'Ridge size', 3, 14, 0.5, 6),
    ],
    pillar: 0,
    fine: true,
    foot: { gain: 0.3 }, band: 0.3,   // a concave foot: gentle at the edges, steepening inward, so the top stays big
    shape: (o, N) => {
      // Low-poly: each peak is a pyramid of flat faces (height falls linearly
      // with a polygonal distance), and the peaks are joined by taking the
      // highest, so faces meet in sharp ridges and creases.
      const rnd = (i, j) => 0.5 + 0.5 * N.n2(i * 3.7 + 0.31, j * 5.3 + 0.77);
      const nF = Math.round(o.facets);
      const peaks = [...Array(Math.round(o.peaks))].map((_, p) => {
        const main = p === 0;
        const a = 2 * Math.PI * (p / Math.max(1, o.peaks - 1) + 0.3 * rnd(p, 1)) + 1;
        const d = main ? 2.5 * rnd(p, 2) : o.width * (0.42 + 0.1 * rnd(p, 3));
        const c = [d * Math.cos(a), d * Math.sin(a)];
        const h = o.height * (main ? 1 : 0.55 + 0.2 * rnd(p, 4));
        const R = o.width * (main ? 1 : 0.5);                   // where the faces reach the ground
        const t0 = 2 * Math.PI * rnd(p, 5);
        const faces = [...Array(nF)].map((_, k) => {
          const t = t0 + 2 * Math.PI * (k + 0.35 * (rnd(p, 10 + k) - 0.5)) / nF;
          const r = R * (0.8 + 0.4 * rnd(p, 20 + k));
          return [Math.cos(t) / r, Math.sin(t) / r];
        });
        return { c, h, faces };
      });
      return (x, y) => {
        let z = 0;
        for (const pk of peaks) {
          const dx = x - pk.c[0], dy = y - pk.c[1];
          let m = 0;
          for (const f of pk.faces) m = Math.max(m, dx * f[0] + dy * f[1]);
          z = Math.max(z, pk.h * (1 - m));
        }
        // lower slopes: the sharp crests and gullies of ridged noise, fading out towards the top
        // so the upper peak stays clean and faceted
        const low = Math.pow(Math.max(0, 1 - z / o.height), 1.5);
        const ridges = N.ridged(x / o.detail, y / o.detail, 4) - 0.4;
        return Math.max(0, z + o.rough * ridges * low);
      };
    },
  },
};

export function terrainDefaults(kind) {
  const k = TERRAINS[kind];
  return {
    ...SLOPE_DEFAULTS, hollow: true, pillar: k.pillar ?? SLOPE_DEFAULTS.pillar,
    holes: !!k.holesDefault, seed: 1, pins: true,
    ...Object.fromEntries(k.params.map(p => [p.key, p.value])),
  };
}

// Height function z(x, y) for a terrain on a pentagon (absolute coordinates)
export function terrainField(pent, kind, opts) {
  const o = { ...terrainDefaults(kind), ...opts };
  const base = slopeField(pent, o);
  const ins = insideness(pent);
  const C = centroid(pent.points);
  const N = makeNoise(o.seed);
  const T = TERRAINS[kind].shape(o, N);
  const BAND = TERRAINS[kind].band ?? 0.5, foot = TERRAINS[kind].foot;
  const height = (x, y) => {
    const w = ease(Math.min(1, ins.s(x, y) / BAND), TERRAINS[kind].bandCurve ?? 2);   // 0 → 1 with zero slope at both ends
    let t = w > 0 ? T(x - C[0], y - C[1]) : 0;
    if (foot && t > 0) {
      // keep the terrain under a concave foot rising from the edge: flat at the edge and
      // steepening inward (gain·d²), joined to the terrain by a smooth minimum, so the
      // slopes start like the rounded peak's and only the upper peak keeps its full shape
      const ramp = foot.gain * ins.soft(x, y) ** 2;
      const k = 2, hdiff = Math.max(k - Math.abs(t - ramp), 0) / k;
      t = Math.max(0, Math.min(t, ramp) - hdiff * hdiff * k / 4);
    }
    const z = base(x, y) + w * t;
    return Math.max(0.8, z);
  };
  const holes = (o.holes && TERRAINS[kind].holes)
    ? TERRAINS[kind].holes(o, N).map(([x, y]) => [x + C[0], y + C[1]]) : [];
  return { height, holes, ins, C, o };
}

// ── Mesh ──────────────────────────────────────────────────────────────
// Top: Delaunay triangulation of edge samples, hole rims and a jittered grid
// inside. Boundary samples are closer together than the grid, and the grid
// keeps clear of the boundary, so every boundary segment is a Delaunay edge.
export function buildTerrain(pent, kind, opts = {}) {
  const F = terrainField(pent, kind, opts);
  const { height, holes, ins, o } = F;
  const P = pent.points;
  const h = TERRAINS[kind].fine ? 0.5 : 0.75;            // grid spacing, mm
  const N = Math.ceil(25 / (h * 0.9));                   // samples per edge
  const NH = 40;                                         // samples per hole rim

  const pts = [], zs = [];
  // Boundary, with the exact edge heights of the base
  for (let e = 0; e < 5; e++) {
    const a = P[e], b = P[(e + 1) % 5];
    for (let s = 0; s < N; s++) {
      const t = s / N;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      zs.push(o.thickness + edgeHeight(t, o));
    }
  }
  const B = pts.length;
  // Hole rims (counter-clockwise)
  const rim0 = pts.length;
  for (const c of holes) for (let k = 0; k < NH; k++) {
    const a = 2 * Math.PI * k / NH;
    const p = [c[0] + HOLE.r * Math.cos(a), c[1] + HOLE.r * Math.sin(a)];
    pts.push(p); zs.push(height(p[0], p[1]));
  }
  // Interior: hexagonal grid with a little deterministic jitter
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const jit = makeNoise(97).rand;
  for (let j = 0, y = Math.min(...ys); y <= Math.max(...ys); j++, y += h * 0.866) {
    for (let x = Math.min(...xs) + (j % 2) * h / 2; x <= Math.max(...xs); x += h) {
      const p = [x + (jit() - 0.5) * 0.2 * h, y + (jit() - 0.5) * 0.2 * h];
      if (ins.edgeDist(p[0], p[1]) < 0.6 * h) continue;
      if (holes.some(c => Math.hypot(p[0] - c[0], p[1] - c[1]) < HOLE.r + 0.6 * h)) continue;
      pts.push(p); zs.push(height(p[0], p[1]));
    }
  }
  const del = Delaunator.from(pts);
  const positions = pts.map((p, i) => [p[0], p[1], zs[i]]);
  const triangles = [];
  for (let t = 0; t < del.triangles.length; t += 3) {
    let [a, b, c] = [del.triangles[t], del.triangles[t + 1], del.triangles[t + 2]];
    const m = [(pts[a][0] + pts[b][0] + pts[c][0]) / 3, (pts[a][1] + pts[b][1] + pts[c][1]) / 3];
    if (ins.edgeDist(m[0], m[1]) <= 1e-9) continue;
    if (holes.some(q => Math.hypot(m[0] - q[0], m[1] - q[1]) < HOLE.r)) continue;
    const area = (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
    if (Math.abs(area) < 1e-12) continue;
    triangles.push(area > 0 ? [a, b, c] : [a, c, b]);    // counter-clockwise from above: faces up
  }
  const topTriangles = triangles.length;

  let cavity = null, smoothTriangles;
  if (o.pins) {
    // walls with alignment pins and sockets, bottom and cavity (js/pins.js)
    const pillars = holes.map(c => ({ x: c[0], y: c[1], r: HOLE.r + o.wall }));
    const r = closeWithPins(pent, { ...o, pillars }, height, positions, triangles, i => i, N, Math.round(1.3 * N),
      { ...PIN_DEFAULTS, ...(o.pins === true ? {} : o.pins) });
    cavity = r.cavity; smoothTriangles = r.smoothTriangles;
  } else {
  // Bottom (flat, or the support-free cavity), then the walls
  const bot0 = positions.length;
  for (let i = 0; i < B; i++) positions.push([pts[i][0], pts[i][1], 0]);
  if (!o.hollow) {
    const C = centroid(P), botC = positions.length;
    positions.push([C[0], C[1], 0]);
    for (let i = 0; i < B; i++) triangles.push([botC, bot0 + (i + 1) % B, bot0 + i]);
  } else {
    const pillars = holes.map(c => ({ x: c[0], y: c[1], r: HOLE.r + o.wall }));
    cavity = carveCavity(pent, { ...o, pillars }, height, positions, triangles, bot0, B, N, Math.round(1.3 * N));
  }
  smoothTriangles = triangles.length;
  for (let i = 0; i < B; i++) {
    const j = (i + 1) % B;
    triangles.push([bot0 + i, bot0 + j, j], [bot0 + i, j, i]);
  }
  }
  // Holes: vertical wall from the rim to a flat floor HOLE.depth below the rim's centre
  const sockets = [];
  holes.forEach((c, hi) => {
    const zf = height(c[0], c[1]) - HOLE.depth;
    const f0 = positions.length;
    for (let k = 0; k < NH; k++) { const p = pts[rim0 + hi * NH + k]; positions.push([p[0], p[1], zf]); }
    const fc = positions.length; positions.push([c[0], c[1], zf]);
    for (let k = 0; k < NH; k++) {
      const k2 = (k + 1) % NH, r1 = rim0 + hi * NH + k, r2 = rim0 + hi * NH + k2;
      triangles.push([f0 + k, r2, f0 + k2], [f0 + k, r1, r2]);   // wall, facing the hole's axis
      triangles.push([fc, f0 + k, f0 + k2]);                     // floor, facing up
    }
    sockets.push({ x: c[0], y: c[1], floor: zf, top: height(c[0], c[1]) });
  });
  const id = `${kind}-${o.seed}${o.pins ? '-pins' : ''}${o.hollow ? '-hollow' : ''}`;
  return { id, name: TERRAINS[kind].name, positions, triangles, topTriangles, smoothTriangles,
    cavity, sockets, options: o, height: Math.max(...positions.map(p => p[2])), field: F };
}

// ── Water for the bowl ──────────────────────────────────────────────────
// A separate insert: flat on top at the water level, and underneath the
// shape of the bowl (lifted by `clearance` so it drops in). Near the shore
// it follows the bank up and tapers to a thin edge right at the shoreline, so
// it meets the land like water does, with no wall. `placed` is where it sits
// in the bowl; `print` is the same piece turned over, flat side down on the bed.
export function buildWater(pent, opts = {}, { clearance = 0.3, edge = 0.8 } = {}) {
  const F = terrainField(pent, 'bowl', opts);
  const { height, ins, o } = F;
  const L = Math.min(o.level, o.thickness - 0.3);
  const cut = L - clearance - edge;                   // bowl height at the insert's rim
  // Deepest point, searched on a grid
  const P = pent.points, xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  let lo = null;
  for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) {
    const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 60, y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * j / 60;
    if (ins.edgeDist(x, y) <= 0) continue;
    const z = height(x, y);
    if (!lo || z < lo.z) lo = { x, y, z };
  }
  if (lo.z >= cut) return null;                          // bowl too shallow for water
  // Shoreline: walk out from the deepest point along rays to the first crossing
  // ring: where the insert is `edge` thick; shore: where the water meets the bank
  const NR = 160, ring = [], shore = [];
  const cross = (dx, dy, zc) => {
    let r0 = 0, r1 = 0;
    for (let r = 0.25; r < 40; r += 0.25) {
      const x = lo.x + dx * r, y = lo.y + dy * r;
      if (ins.edgeDist(x, y) <= 0.5 || height(x, y) >= zc) { r1 = r; break; }
      r0 = r;
    }
    for (let it = 0; it < 30; it++) {
      const m = (r0 + r1) / 2, x = lo.x + dx * m, y = lo.y + dy * m;
      if (ins.edgeDist(x, y) <= 0.5 || height(x, y) >= zc) r1 = m; else r0 = m;
    }
    return r0;
  };
  const rays = [];
  for (let k = 0; k < NR; k++) {
    const a = 2 * Math.PI * k / NR, dx = Math.cos(a), dy = Math.sin(a);
    const r0 = cross(dx, dy, cut), r1 = Math.max(r0, cross(dx, dy, L - clearance));
    rays.push({ dx, dy, r0, r1 });
    ring.push([lo.x + dx * r0, lo.y + dy * r0]);
    shore.push([lo.x + dx * r1, lo.y + dy * r1]);
  }
  // Inside points
  const segDist = (p) => {
    let d = Infinity;
    for (let i = 0; i < NR; i++) {
      const a = ring[i], b = ring[(i + 1) % NR], ex = b[0] - a[0], ey = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey)));
      d = Math.min(d, Math.hypot(a[0] + ex * t - p[0], a[1] + ey * t - p[1]));
    }
    return d;
  };
  const inside = (p) => {
    let c = false;
    for (let i = 0, j = NR - 1; i < NR; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  const h = Math.max(0.6, ring.reduce((s, p, i) => s + Math.hypot(p[0] - ring[(i + 1) % NR][0], p[1] - ring[(i + 1) % NR][1]), 0) / NR * 1.2);
  const pts = [...ring];
  for (let y = Math.min(...ring.map(p => p[1])); y <= Math.max(...ring.map(p => p[1])); y += h * 0.866) {
    const row = Math.round(y / (h * 0.866));
    for (let x = Math.min(...ring.map(p => p[0])) + (row % 2) * h / 2; x <= Math.max(...ring.map(p => p[0])); x += h) {
      const p = [x, y];
      if (inside(p) && segDist(p) > 0.6 * h) pts.push(p);
    }
  }
  const del = Delaunator.from(pts);
  const tris = [];
  for (let t = 0; t < del.triangles.length; t += 3) {
    const [a, b, c] = [del.triangles[t], del.triangles[t + 1], del.triangles[t + 2]];
    const m = [(pts[a][0] + pts[b][0] + pts[c][0]) / 3, (pts[a][1] + pts[b][1] + pts[c][1]) / 3];
    if (!inside(m)) continue;
    const area = (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
    if (Math.abs(area) < 1e-12) continue;
    tris.push(area > 0 ? [a, b, c] : [a, c, b]);
  }
  // Bank strip: K rings from `ring` (k = 0) out to the shoreline (k = K).
  // On top they are flat at the water level; underneath they follow the bank,
  // and at the shoreline top and bottom meet in a thin edge.
  const K = 5, n = pts.length;
  const bottomZ = (x, y) => Math.min(L - 0.05, height(x, y) + clearance);
  const positions = [
    ...pts.map(p => [p[0], p[1], L]),                                          // top (water surface)
    ...pts.map((p, i) => [p[0], p[1], i < NR ? cut + clearance : height(p[0], p[1]) + clearance]),
  ];
  const tRing = [[...Array(NR).keys()]], bRing = [[...Array(NR).keys()].map(i => n + i)];
  for (let k = 1; k <= K; k++) {
    const t = [], b = [];
    rays.forEach(({ dx, dy, r0, r1 }) => {
      const r = r0 + (r1 - r0) * k / K, x = lo.x + dx * r, y = lo.y + dy * r;
      positions.push([x, y, L]); t.push(positions.length - 1);
      if (k === K) b.push(positions.length - 1);                                // the thin edge: shared
      else { positions.push([x, y, Math.max(cut + clearance, bottomZ(x, y))]); b.push(positions.length - 1); }
    });
    tRing.push(t); bRing.push(b);
  }
  const triangles = [];
  // orient by the z of the normal: +1 faces up, -1 down
  const facing = (tri, sgn) => {
    const [A, B, C] = tri.map(i => positions[i]);
    const nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    triangles.push(nz * sgn >= 0 ? tri : [tri[0], tri[2], tri[1]]);
  };
  for (const [a, b, c] of tris) triangles.push([a, b, c]);                  // top faces up
  for (let k = 1; k <= K; k++) for (let i = 0; i < NR; i++) {
    const j = (i + 1) % NR, A = tRing[k - 1], B = tRing[k];
    facing([A[i], A[j], B[j]], 1); facing([A[i], B[j], B[i]], 1);
  }
  const topTriangles = triangles.length;
  for (const [a, b, c] of tris) triangles.push([n + a, n + c, n + b]);      // bottom faces down
  for (let k = 1; k <= K; k++) for (let i = 0; i < NR; i++) {
    const j = (i + 1) % NR, A = bRing[k - 1], B = bRing[k];
    facing([A[i], A[j], B[j]], -1); facing([A[i], B[j], B[i]], -1);
  }
  const smoothTriangles = triangles.length;
  const placed = { id: `bowl-water-${o.seed}`, name: 'Water', positions, triangles, topTriangles, smoothTriangles, level: L };
  // For printing: turned over about the x axis so the flat water surface is on the bed
  const print = { ...placed, positions: positions.map(([x, y, z]) => [x, -y, L - z]) };
  return { placed, print, level: L, area: Math.abs(shore.reduce((s, p, i) => s + p[0] * shore[(i + 1) % NR][1] - shore[(i + 1) % NR][0] * p[1], 0)) / 2 };
}
