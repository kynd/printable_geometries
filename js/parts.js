// Optional parts that plug into the terrain sockets (⌀2.8 mm, 4 mm deep).
// Every part stands on a peg slightly narrower than the socket and is printed
// peg-down, as it stands. With `supportFree` the undersides are limited to 45°
// overhangs, so nothing needs supports (canopies become teardrops, pine cones
// get 45° undersides, rocks sit on a short cone).
import { makeNoise } from './noise.js';
import { HOLE } from './terrain.js';

export const PEG = { r: HOLE.r - 0.2, len: HOLE.depth - 0.5 };   // 0.2 mm clearance; stops short of the floor

export const PARTS = [
  { id: 'round-tree-tall',  name: 'Round tree, tall' },
  { id: 'round-tree-short', name: 'Round tree, short' },
  { id: 'pine-tall',        name: 'Pine, tall' },
  { id: 'pine-short',       name: 'Pine, short' },
  { id: 'grass',            name: 'Grass' },
  { id: 'rock-small',       name: 'Rock, small' },
  { id: 'rock-large',       name: 'Rock, large' },
  { id: 'smoke-plume',      name: 'Smoke, plume',    set: 'smoke' },
  { id: 'smoke-mushroom',   name: 'Smoke, mushroom', set: 'smoke' },
];

// Closed surface of revolution with a radius that varies with angle and
// height: rings at heights zs (zs[0] = 0), radius r(θ, z), a flat bottom and
// a single apex at `apex`. Optionally limits overhangs to 45°.
function lathe({ zs, r, apex, segs, supportFree, ox = () => 0, oy = () => 0 }) {
  const R = zs.map(z => [...Array(segs)].map((_, k) => Math.max(0.05, r(2 * Math.PI * k / segs, z))));
  if (supportFree) {
    for (let j = 1; j < zs.length; j++) for (let k = 0; k < segs; k++) {
      R[j][k] = Math.min(R[j][k], R[j - 1][k] + 0.95 * (zs[j] - zs[j - 1]));   // grows a little under 1 mm per mm up
    }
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

export function buildPart(id, { seed = 1, supportFree = true } = {}) {
  const N = makeNoise(seed * 31 + id.length);
  const Z = PEG.len;
  const peg = (z) => z <= Z + 1e-9;
  let mesh, flat = false;

  if (id.startsWith('round-tree')) {
    const tall = id.endsWith('tall');
    const trunk = tall ? 5 : 3, Rc = tall ? 6 : 6.5, Hc = tall ? 9.5 : 6;   // visible trunk; canopy radius, half-height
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
        return Math.max(PEG.r * 0.95, canopy * bump);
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
  } else if (id === 'smoke-plume') {
    // a rising column that widens towards the top, wavy and blobby, with a rounded top
    const H = 26, r0 = 1.6, R = 6.2, z1 = Z + 0.3, top = z1 + H;
    const zs = [0, Z, ...range(z1, top - 0.2, 0.3)];
    mesh = lathe({
      zs, apex: top, segs: 56, supportFree,
      r: (a, z) => {
        if (peg(z)) return PEG.r;
        const t = (z - z1) / H;
        let r = r0 + (R - r0) * Math.pow(t, 1.4);
        if (t > 0.82) r *= Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.82) / 0.18, 2)));   // rounded top
        // billows: soft bulges that drift round the column as it rises
        const blob = 1 + 0.22 * N.n3(Math.cos(a) * 0.9, Math.sin(a) * 0.9, z / 4.5)
                       + 0.08 * N.n3(Math.cos(a) * 2, Math.sin(a) * 2, z / 2.2 + 5);
        return Math.max(t < 0.15 ? PEG.r * 0.95 : 0.3, r * blob);
      },
      // the column sways gently
      ox: (z) => peg(z) ? 0 : (supportFree ? 0.5 : 1.1) * N.n2(z / 11, 2.5) * Math.min(1, (z - Z) / 6),
      oy: (z) => peg(z) ? 0 : (supportFree ? 0.5 : 1.1) * N.n2(z / 11, 8.5) * Math.min(1, (z - Z) / 6),
    });
  } else if (id === 'smoke-mushroom') {
    // a narrow column ending in a wide, flat cap, like a shiitake
    const Rc = 11, hc = 4.2, zc = Z + 21, top = zc + hc;
    const zs = [0, Z, ...range(Z + 0.3, top - 0.2, 0.3)];
    mesh = lathe({
      zs, apex: top, segs: 72, supportFree,
      r: (a, z) => {
        if (peg(z)) return PEG.r;
        // stem: thin, slightly wavy, swelling a little towards the cap
        const t = (z - Z) / (zc - Z);
        let r = 1.7 + 0.9 * t * t + 0.25 * N.n3(Math.cos(a), Math.sin(a), z / 3);
        // cap: flat dome on top; below its rim the support-free limit makes a 45° underside, like gills
        // (support-free: the cap is asked for well below its rim, and the 45° limit trims it to a cone)
        if (z >= zc - (supportFree ? Rc : 1.2)) {
          const v = Math.max(0, (z - zc) / hc);
          const cap = Rc * Math.pow(Math.max(0, 1 - v * v), 0.45);
          // a lumpy, billowing rim
          const rim = 1 + 0.09 * N.n3(Math.cos(a) * 1.6, Math.sin(a) * 1.6, z / 5) + 0.05 * Math.sin(5 * a + N.n2(z / 6, 3) * 2);
          r = Math.max(r, cap * rim);
        }
        return r;
      },
    });
  } else throw new Error('unknown part ' + id);

  const name = PARTS.find(p => p.id === id).name;
  return { id: `${id}-${seed}`, name, ...mesh, flat, height: Math.max(...mesh.positions.map(p => p[2])) };
}
