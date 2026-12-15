// Optional parts that plug into the terrain sockets (⌀2.8 mm, 4 mm deep).
// Every part stands on a peg slightly narrower than the socket and is printed
// peg-down, as it stands. With `supportFree` the undersides are limited to 45°
// overhangs, so nothing needs supports (canopies become teardrops, pine cones
// get 45° undersides, rocks sit on a short cone).
import { makeNoise } from './noise.js';
import { HOLE } from './terrain.js';

export const PEG = { r: HOLE.r - 0.2, len: HOLE.depth - 0.5 };   // 0.2 mm clearance; stops short of the floor

// Shapes for the round trees (and the smoke, which uses the same shapes).
// 'classic' is the original ball on a thin stem; the others grow smoothly out of
// a thicker stem and are lumpier towards the bottom.
export const TREE_STYLES = [
  { id: 'classic',  name: 'Classic (current)' },
  { id: 'teardrop', name: 'A · Teardrop' },
  { id: 'billows',  name: 'B · Billows' },
  { id: 'plume',    name: 'C · Plume' },
  { id: 'cluster',  name: 'D · Cluster' },
];
export const TREE_STYLE_DEFAULT = 'classic';
// widest any part may be (radius): the plane's sockets are at least 2× this apart
export const TREE_MAX_R = 7.6;

export const PARTS = [
  { id: 'round-tree-tall',  name: 'Round tree, tall' },
  { id: 'round-tree-short', name: 'Round tree, short' },
  { id: 'pine-tall',        name: 'Pine, tall' },
  { id: 'pine-short',       name: 'Pine, short' },
  { id: 'grass',            name: 'Grass' },
  { id: 'rock-small',       name: 'Rock, small' },
  { id: 'rock-large',       name: 'Rock, large' },
  // the volcano's smoke: the same shapes as the round trees, printed in another colour
  { id: 'smoke-tall',       name: 'Smoke, tall',     set: 'smoke', as: 'round-tree-tall' },
  { id: 'smoke-short',      name: 'Smoke, short',    set: 'smoke', as: 'round-tree-short' },
];

// Closed surface of revolution with a radius that varies with angle and
// height: rings at heights zs (zs[0] = 0), radius r(θ, z), a flat bottom and
// a single apex at `apex`. Optionally limits overhangs to 45°.
function lathe({ zs, r, apex, segs, supportFree, ox = () => 0, oy = () => 0, smooth = 0, from = 1 }) {
  const R = zs.map(z => [...Array(segs)].map((_, k) => Math.max(0.05, r(2 * Math.PI * k / segs, z))));
  const clamp = () => {
    if (!supportFree) return;
    for (let j = 1; j < zs.length; j++) for (let k = 0; k < segs; k++) {
      R[j][k] = Math.min(R[j][k], R[j - 1][k] + 0.95 * (zs[j] - zs[j - 1]));   // grows a little under 1 mm per mm up
    }
  };
  clamp();
  // optional: rounds off the corners the 45° limit leaves (a moving average along
  // the height, which never makes a slope steeper), from ring `from` up
  for (let pass = 0; smooth && pass < 3; pass++) {
    const S = R.map(row => row.slice());
    for (let j = from + 1; j < zs.length - 1; j++) {
      const w = Math.min(smooth, j - from, zs.length - 1 - j);
      for (let k = 0; k < segs; k++) {
        let sum = 0;
        for (let d = -w; d <= w; d++) sum += R[j + d][k];
        S[j][k] = sum / (2 * w + 1);
      }
    }
    S.forEach((row, j) => { R[j] = row; });
    clamp();
  }
  const positions = [[0, 0, 0]], triangles = [];
  zs.forEach((z, j) => {
    for (let k = 0; k < segs; k++) {
      const a = 2 * Math.PI * k / segs;
      positions.push([ox(z) + R[j][k] * Math.cos(a), oy(z) + R[j][k] * Math.sin(a), z]);
    }
  });
  const top = positions.length;
  positions.push([ox(apex), oy(apex), apex]);
  const v = (j, k) => 1 + j * segs + (k % segs);
  for (let k = 0; k < segs; k++) triangles.push([0, v(0, k + 1), v(0, k)]);            // bottom, facing down
  for (let j = 0; j + 1 < zs.length; j++) for (let k = 0; k < segs; k++) {
    triangles.push([v(j, k), v(j, k + 1), v(j + 1, k + 1)], [v(j, k), v(j + 1, k + 1), v(j + 1, k)]);
  }
  const J = zs.length - 1;
  for (let k = 0; k < segs; k++) triangles.push([v(J, k), v(J, k + 1), top]);
  return { positions, triangles };
}

// Tapered tube along a curve, closed at both ends (for grass blades)
function blade(path, r0, segs = 6) {
  const positions = [], triangles = [];
  const n = path.length;
  positions.push(path[0]);
  for (let i = 0; i < n - 1; i++) {
    const p = path[i], q = path[i + 1];
    let t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const tl = Math.hypot(...t); t = t.map(x => x / tl);
    let u = Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let a = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    const al = Math.hypot(...a); a = a.map(x => x / al);
    const b = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]];
    const rr = r0 * (1 - i / (n - 1));
    for (let k = 0; k < segs; k++) {
      const th = 2 * Math.PI * k / segs, c = Math.cos(th) * rr, s = Math.sin(th) * rr;
      positions.push([p[0] + a[0] * c + b[0] * s, p[1] + a[1] * c + b[1] * s, p[2] + a[2] * c + b[2] * s]);
    }
  }
  const tip = positions.length; positions.push(path[n - 1]);
  const v = (j, k) => 1 + j * segs + (k % segs);
  for (let k = 0; k < segs; k++) triangles.push([0, v(0, k + 1), v(0, k)]);
  for (let j = 0; j < n - 2; j++) for (let k = 0; k < segs; k++) {
    triangles.push([v(j, k), v(j, k + 1), v(j + 1, k + 1)], [v(j, k), v(j + 1, k + 1), v(j + 1, k)]);
  }
  for (let k = 0; k < segs; k++) triangles.push([v(n - 2, k), v(n - 2, k + 1), tip]);
  // make sure it faces outward (the frame may be left-handed)
  let vol = 0;
  for (const [i, j, k] of triangles) {
    const A = positions[i], B = positions[j], C = positions[k];
    vol += A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]);
  }
  if (vol < 0) triangles.forEach(t => { const x = t[1]; t[1] = t[2]; t[2] = x; });
  return { positions, triangles };
}

function merge(parts) {
  const positions = [], triangles = [];
  for (const p of parts) {
    const o = positions.length;
    positions.push(...p.positions);
    triangles.push(...p.triangles.map(t => t.map(i => i + o)));
  }
  return { positions, triangles };
}

const range = (a, b, step) => { const out = []; for (let z = a; z < b - 1e-9; z += step) out.push(z); out.push(b); return out; };

// Smooth max (polynomial): like max(a, b), but rounded over a width k
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k / 4; };
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// A blob of height 2h centred at c with radius R, its lower half stretched by `low`
const blob = (z, c, R, h, low = 1) => {
  const v = (z - c) / (z < c ? h * low : h);
  return Math.abs(v) < 1 ? R * Math.sqrt(1 - v * v) : 0;
};

// Profiles: stem radius, height above the socket and the outline r(t) for t
// = height above the terrain; `lumps` is the noise strength at the bottom and top
const STYLE_PROFILES = {
  teardrop: (tall) => {
    const H = tall ? 24 : 13, R = tall ? 6 : 7.6, rs = 1.7;
    const c = H - (tall ? 7 : 4.6), h = H - c;
    return { H, rs, lumps: [0.3, 0.05], k: 3, prof: (t) => blob(t, c, R, h, tall ? 2.6 : 1.6) };
  },
  billows: (tall) => {
    const H = tall ? 24 : 13, rs = 1.7;
    const B = tall ? [[9, 5.6, 4.2], [14.5, 5.2, 4], [19.5, 3.9, 4.5]] : [[6, 5.4, 3], [9.4, 7.6, 3.6]];   // [centre, radius, half-height]
    return { H, rs, lumps: [0.2, 0.08], k: 2.2,
      prof: (t) => B.reduce((r, [c, R, h]) => smax(r, blob(t, c, R, h), 1.6), 0) };
  },
  plume: (tall) => {
    // billows that grow bigger as they rise, under a round head
    const H = tall ? 25 : 13, rs = 1.6;
    const B = tall ? [[6.5, 3.2, 2.6], [10.5, 4.3, 3], [15, 5.4, 3.4], [20.2, 6.1, 4.8]]
                   : [[4.6, 3.8, 2.4], [8.8, 7.6, 4.2]];
    return { H, rs, lumps: [0.14, 0.06], k: 2.2,
      prof: (t) => B.reduce((r, [c, R, h]) => smax(r, blob(t, c, R, h), 1.4), 0) };
  },
  cluster: (tall) => {
    // one big round head; the bottom breaks up into big soft lumps
    const H = tall ? 23 : 12.5, R = tall ? 6.4 : 7.8, rs = 1.8;
    const c = H - (tall ? 7 : 4.8), h = H - c;
    return { H, rs, lumps: [0.4, 0.06], k: 3, coarse: true, prof: (t) => blob(t, c, R, h, tall ? 1.7 : 1.4) };
  },
};

export function buildPart(id, { seed = 1, supportFree = true, style = TREE_STYLE_DEFAULT } = {}) {
  const alias = PARTS.find(p => p.id === id)?.as;
  if (alias) {
    const m = buildPart(alias, { seed, supportFree, style });
    return { ...m, id: `${id}-${seed}`, name: PARTS.find(p => p.id === id).name };
  }
  const N = makeNoise(seed * 31 + id.length);
  const Z = PEG.len;
  const peg = (z) => z <= Z + 1e-9;
  let mesh, flat = false;

  if (id.startsWith('round-tree') && style !== 'classic') {
    const tall = id.endsWith('tall');
    const P = STYLE_PROFILES[style](tall);
    const z0 = Z + 0.3, top = z0 + P.H;
    const zs = [0, Z, ...range(z0, top - 1.5, 0.3)];
    for (let i = 1; i < 14; i++) zs.push(top - 1.5 * Math.pow(1 - i / 14, 2));
    const [lb, lt] = P.lumps;
    mesh = lathe({
      zs, apex: top, segs: 64, supportFree, smooth: 4, from: 2,
      r: (a, z) => {
        if (peg(z)) return PEG.r;
        const t = z - z0, u = t / P.H;
        const body = P.prof(t);
        // the stem flows into the body, and fades out inside it so the top stays round
        const r = smax(P.rs * (1 - smoothstep(0.35, 0.75, u)), body, P.k);
        // lumps: strong and smaller towards the bottom, faint at the top; none on the bare stem
        const on = smoothstep(P.rs + 0.3, P.rs + 2.5, r);
        const low = Math.pow(1 - u, 0.8);
        const f1 = P.coarse ? 0.8 : 0.7, f2 = P.coarse ? 1.3 : 1.7;
        const n = 0.75 * N.n3(Math.cos(a) * f1, Math.sin(a) * f1, z / 6.5)
                + 0.8 * low * N.n3(Math.cos(a) * f2 + 4, Math.sin(a) * f2, z / 2.8 + 9);
        const amp = lt + (lb - lt) * low;
        // never wider than TREE_MAX_R, so parts in neighbouring sockets don't touch (rounded off, not cut)
        return smin(r * (1 + on * amp * n), TREE_MAX_R - 0.3, 1.5);
      },
      ox: (z) => peg(z) ? 0 : 0.3 * N.n2(z / 12, 1.5) * smoothstep(Z, Z + 6, z),
      oy: (z) => peg(z) ? 0 : 0.3 * N.n2(z / 12, 7.5) * smoothstep(Z, Z + 6, z),
    });
  } else if (id.startsWith('round-tree')) {
    const tall = id.endsWith('tall');
    const trunk = tall ? 5 : 3, Rc = tall ? 6 : 7.2, Hc = tall ? 9.5 : 5.6;   // visible trunk; canopy radius, half-height
    const zc = Z + trunk + Hc * 0.85, top = zc + Hc;
    const zs = [0, Z, ...range(Z + 0.3, top - 0.25, 0.4)];
    mesh = lathe({
      zs, apex: top + 0.15 * Hc * N.n2(4, 4), segs: 48, supportFree,
      r: (a, z) => {
        if (peg(z)) return PEG.r;
        const v = (z - zc) / Hc;
        const canopy = Math.abs(v) < 1 ? Rc * Math.sqrt(1 - v * v) : 0;
        // a few soft, broad lumps
        const bump = 1 + 0.13 * N.n3(Math.cos(a) * 0.7, Math.sin(a) * 0.7, z / 9);
        return Math.max(PEG.r * 0.95, smin(canopy * bump, TREE_MAX_R - 0.3, 1.5));
      },
      ox: (z) => peg(z) ? 0 : (supportFree ? 0.2 : 0.5) * N.n2(z / 12, 1.5) * Math.min(1, (z - Z) / 4),   // a slight lean
      oy: (z) => peg(z) ? 0 : (supportFree ? 0.2 : 0.5) * N.n2(z / 12, 7.5) * Math.min(1, (z - Z) / 4),
    });
  } else if (id.startsWith('pine')) {
    // a stack of plain cones: two for the tall pine, one for the short
    const tall = id.endsWith('tall');
    const trunk = 2, cones = tall ? [[7, 12], [5, 10]] : [[6, 13]];   // [radius, height] from the bottom up
    // support-free: each cone gets a 45° underside, so it starts that much higher
    const skirt = (R) => supportFree ? R - PEG.r : 0;
    const tiers = [];
    let zb = Z + trunk + skirt(cones[0][0]);
    cones.forEach(([R, h], i) => {
      tiers.push({ zb, R, h });
      zb += h * 0.5;                         // the next cone starts halfway up this one
    });
    const last = tiers[tiers.length - 1], top = last.zb + last.h;
    const zs = [0, Z, ...range(Z + 0.25, top - 0.25, 0.25)];
    mesh = lathe({
      zs, apex: top, segs: 40, supportFree,
      r: (a, z) => {
        if (peg(z)) return PEG.r;
        let r = z < tiers[0].zb ? PEG.r * 0.95 : 0.05;
        for (const t of tiers) {
          if (z >= t.zb && z <= t.zb + t.h) r = Math.max(r, t.R * (1 - (z - t.zb) / t.h));
          else if (supportFree && z < t.zb && z > t.zb - t.R) r = Math.max(r, t.R - (t.zb - z));   // 45° underside
        }
        return r;
      },
    });
  } else if (id === 'grass') {
    const base = lathe({
      zs: [0, Z, ...range(Z + 0.2, Z + 2.2, 0.2)], apex: Z + 2.4, segs: 32, supportFree,
      r: (a, z) => peg(z) ? PEG.r : 3.2 * Math.sqrt(Math.max(0.05, 1 - Math.pow((z - Z) / 2.4, 2))),
    });
    const blades = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * (i + 0.4 * N.n2(i, 1.3)) / n;
      const rr = i === 0 ? 0 : 1.2 + 1.3 * ((i * 0.618) % 1);
      const L = 5 + 4 * ((i * 0.37 + 0.2) % 1);
      const lean = 0.35 + 0.3 * ((i * 0.53) % 1);           // up to ~40° from vertical at the tip
      const path = [];
      for (let s = 0; s <= 8; s++) {
        const t = s / 8, tilt = lean * t * t;
        const out = L * (lean * t * t * t / 3) + rr;        // curls outward
        path.push([out * Math.cos(a), out * Math.sin(a), Z + 1.2 + L * t * Math.cos(tilt)]);
      }
      blades.push(blade(path, 0.7));
    }
    mesh = merge([base, ...blades]);
  } else if (id.startsWith('rock')) {
    const large = id.endsWith('large');
    const R = large ? 6 : 3.6, Hr = large ? 6 : 3.8;
    // coarse rings and few sides, jittered, and flat-shaded for a faceted look
    const z1 = Z + 0.4;
    const levels = [0.0, 0.25, 0.5, 0.72, 0.9].map(v => z1 + v * Hr);
    const segs = large ? 9 : 7;
    mesh = lathe({
      zs: [0, Z, ...levels], apex: z1 + Hr * (0.97 + 0.1 * N.n2(2, 2)), segs, supportFree,
      r: (a, z) => {
        if (peg(z)) return PEG.r;
        const v = (z - z1) / Hr;
        const prof = R * Math.pow(Math.max(0.02, 1 - Math.pow(Math.max(0, v - 0.15) / 0.85, 2.2)), 0.6) * (v < 0.15 ? 0.85 + v : 1);
        return Math.max(PEG.r, prof * (1 + 0.28 * N.n3(Math.cos(a) * 1.5, Math.sin(a) * 1.5, v * 2.5)));
      },
    });
    flat = true;
  } else throw new Error('unknown part ' + id);

  const name = PARTS.find(p => p.id === id).name;
  return { id: `${id}-${seed}`, name, ...mesh, flat, height: Math.max(...mesh.positions.map(p => p[2])) };
}
