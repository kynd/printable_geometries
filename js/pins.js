// Alignment pins for the pentagon blocks.
//
// On every side, at the bottom, a pin and a socket sit right next to each
// other, the pin's side touching the socket's side. Seen from the front of
// that side, the pin is right of the middle and the socket left of it. The
// axis of each is on the side's plane, so half the pin stands out of the wall
// and the socket is cut half into it. Two blocks meeting on a side see it from
// opposite directions, so each pin lands in the other block's socket.
//
// Pin: a cylinder `height` mm tall with a hemispherical top, radius `radius`,
// narrowed at 45° for its first `chamfer` mm (against elephant's foot).
// Socket: the pin grown by `clearance` all round, with `headroom` more space
// on top. Its top (`socketTop`) is
//   'round'   a dome. Only its cap, ⌀ 1.41·r (2.4 mm at the defaults), is
//             steeper than 45°; the printer bridges that small a span without
//             supports, and the headroom keeps any sag off the pin.
//   'flat'    the dome up to 45°, then a flat ceiling: a plain bridge.
//   'pointed' a 45° cone, nothing steeper than 45° at all.
// Everything else on the pin and socket is vertical or overhangs by 45° at most.
import { carveCavity } from './landscape.js';

export const PIN_DEFAULTS = {
  radius: 1.5,        // pin radius (⌀3 mm)
  height: 2,          // straight part of the pin, below the dome
  clearance: 0.2,     // socket is this much larger, radially and on top (FDM slip fit, e.g. Bambu Lab P2S, 0.4 mm nozzle)
  chamfer: 0.3,       // the pin narrows by this much at the bed (45°)
  socketTop: 'round', // 'round' | 'flat' | 'pointed'
  headroom: 0.2,      // extra space over the pin in a round or flat socket, for sag
  segments: 16,       // around the half circle
  domeRings: 6,
};

// Pin and socket of one side, in the side's own frame: u along the side
// (from corner a towards corner b), z up; `out` +1 = out of the block.
// They touch along the vertical line u = u0. Mirror symmetry about the
// midpoint (pin of one block ↔ socket of the other) puts u0 half the
// clearance right of the middle.
export function sideFeatures(L, p = PIN_DEFAULTS) {
  const R = p.radius, H = p.height, ch = Math.max(0.1, Math.min(p.chamfer, H - 0.1, R - 0.2));
  const Rs = R + p.clearance, Hs = H + p.clearance;
  const u0 = L / 2 + (Rs - R) / 2;
  const K = p.domeRings;
  const dome = [...Array(K - 1)].map((_, k) => {
    const a = (k + 1) / K * Math.PI / 2;
    return [R * Math.cos(a), H + R * Math.sin(a)];
  });
  let top, apex, zd;
  if (p.socketTop === 'pointed') {
    // 45° cone around the grown dome (a sphere of radius Rs at height Hs)
    zd = Hs + Rs * (Math.SQRT2 - 1);
    top = [...Array(K - 1)].map((_, k) => [Rs * (1 - (k + 1) / K), zd + Rs * (k + 1) / K]);
    apex = zd + Rs;
  } else {
    // dome of radius Rs centred at zd; rings at even angles with one at 45°
    zd = Hs + (p.headroom ?? 0.2);
    const h = Math.max(1, Math.round(K / 2)), angles = [];
    for (let k = 1; k <= h; k++) angles.push(k / h * Math.PI / 4);
    if (p.socketTop !== 'flat') for (let k = 1; k < h; k++) angles.push(Math.PI / 4 + k / h * Math.PI / 4);
    top = angles.map(a => [Rs * Math.cos(a), zd + Rs * Math.sin(a)]);
    // flat: the apex sits (a hair above) the 45° ring, closing it with a flat disc
    apex = p.socketTop === 'flat' ? zd + Rs * Math.SQRT1_2 + 0.005 : zd + Rs;
  }
  const socket = {
    kind: 'socket', uc: u0 - Rs, out: -1,
    // rings 1 and 2 (z = ch, z = H) of the socket's pin-side edge are shared with the pin
    rings: [[Rs, 0], [Rs, ch], [Rs, H], [Rs, zd], ...top], apex,
    zd, bridge: p.socketTop === 'pointed' ? 0 : 2 * Rs * Math.SQRT1_2,   // width of the part steeper than 45°
  };
  const pin = {
    kind: 'pin', uc: u0 + R, out: 1,
    rings: [[R - ch, 0], [R, ch], [R, H], ...dome], apex: H + R,
  };
  return [socket, pin];       // in order along the side
}

// ── Ear clipping for simple polygons (2D), returns index triples ─────────
function earClip(P) {
  const n = P.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1;
  const cross = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * sg;
  const inTri = (p, a, b, c) => cross(a, b, p) >= -1e-12 && cross(b, c, p) >= -1e-12 && cross(c, a, p) >= -1e-12;
  const idx = [...Array(n).keys()], tris = [];
  while (idx.length > 3) {
    const m = idx.length;
    let best = -1;
    for (let k = 0; k < m && best < 0; k++) {
      const i0 = idx[(k + m - 1) % m], i1 = idx[k], i2 = idx[(k + 1) % m];
      if (cross(P[i0], P[i1], P[i2]) <= 1e-12) continue;           // reflex or flat
      let ok = true;
      for (const j of idx) {
        if (j === i0 || j === i1 || j === i2) continue;
        if (inTri(P[j], P[i0], P[i1], P[i2])) { ok = false; break; }
      }
      if (ok) best = k;
    }
    if (best < 0) {
      // only flat corners left: drop the flattest one
      let f = 0, fv = Infinity;
      for (let k = 0; k < m; k++) {
        const v = Math.abs(cross(P[idx[(k + m - 1) % m]], P[idx[k]], P[idx[(k + 1) % m]]));
        if (v < fv) { fv = v; f = k; }
      }
      best = f;
    }
    tris.push([idx[(best + m - 1) % m], idx[best], idx[(best + 1) % m]]);
    idx.splice(best, 1);
  }
  tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Push triangles with a wanted facing (a test vector for their normal)
function pushFacing(triangles, positions, tris, want) {
  if (!tris.length) return;
  // orientation is consistent within one clipped polygon: test the largest
  let big = tris[0], ba = -1;
  for (const t of tris) {
    const n = crs(sub(positions[t[1]], positions[t[0]]), sub(positions[t[2]], positions[t[0]]));
    const a = Math.hypot(...n);
    if (a > ba) { ba = a; big = t; }
  }
  const n = crs(sub(positions[big[1]], positions[big[0]]), sub(positions[big[2]], positions[big[0]]));
  const flip = dot(n, want) < 0;
  for (const t of tris) triangles.push(flip ? [t[0], t[2], t[1]] : t);
}

// Close a block whose top is already built: walls with pins and sockets,
// the bottom (flat or hollow) and, if hollow, the cavity.
//   topIndex(i): index of top boundary sample i (5·N samples, N per side, CCW,
//                sample e·N at corner e)
// Returns { cavity, smoothTriangles } (triangles before smoothTriangles are
// curved surfaces: top, cavity ceiling, pins and sockets).
export function closeWithPins(pent, o, height, positions, triangles, topIndex, N, M, pins = PIN_DEFAULTS) {
  const P = pent.points;
  const B = 5 * N;
  const sides = P.map((a, e) => {
    const b = P[(e + 1) % 5], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const nOut = [t[1], -t[0]];                                // outward for a CCW outline
    return { a, b, L, t, nOut, feats: sideFeatures(L, pins) };
  });
  // Bottom corners
  const corner0 = positions.length;
  P.forEach(p => positions.push([p[0], p[1], 0]));

  // Pin / socket surfaces. grid[j][m]: ring j, m = 0..S (φ = π·m/S; m = 0 is the
  // end towards corner b, m = S the end towards corner a); apex on top.
  const S = pins.segments;
  const curved = [];
  for (const sd of sides) for (const f of sd.feats) {
    const at = (r, phi, z) => {
      const u = f.uc + r * Math.cos(phi), w = f.out * r * Math.sin(phi);
      return [sd.a[0] + sd.t[0] * u + sd.nOut[0] * w, sd.a[1] + sd.t[1] * u + sd.nOut[1] * w, z];
    };
    const shared = f.kind === 'pin' ? sd.feats[0].grid : null;     // the socket, built just before
    f.grid = f.rings.map(([r, z], j) => [...Array(S + 1)].map((_, m) => {
      if (shared && m === S && (j === 1 || j === 2)) return shared[j][0];   // the line where they touch
      positions.push(at(r, Math.PI * m / S, z));
      return positions.length - 1;
    }));
    positions.push(at(0, 0, f.apex));
    f.apexIdx = positions.length - 1;
    const tris = [];
    for (let j = 0; j < f.rings.length; j++) for (let m = 0; m < S; m++) {
      const a = f.grid[j][m], b = f.grid[j][m + 1];
      if (j + 1 < f.rings.length) {
        const c = f.grid[j + 1][m + 1], d = f.grid[j + 1][m];
        tris.push([a, b, c], [a, c, d]);
      } else tris.push([a, b, f.apexIdx]);
    }
    // facing: a pin's surface faces away from its axis, a socket's towards it
    const mid = Math.floor(S / 2), p0 = positions[f.grid[0][mid]];
    const axis = at(0, 0, 0);
    const radial = sub(p0, axis);
    const want = f.kind === 'pin' ? radial : radial.map(v => -v);
    // orient each triangle on its own (the grid is regular, all agree)
    const flipNeeded = (() => {
      const t = tris[mid * 2];
      const n = crs(sub(positions[t[1]], positions[t[0]]), sub(positions[t[2]], positions[t[0]]));
      return dot(n, want) < 0;
    })();
    for (const t of tris) curved.push(flipNeeded ? [t[0], t[2], t[1]] : t);
  }

  // Bottom outline of each side, from corner a towards b (corner b excluded)
  const outline = sides.map((sd, e) => {
    const ids = [corner0 + e];
    for (const f of sd.feats) for (let m = S; m >= 0; m--) ids.push(f.grid[0][m]);
    return ids;
  });

  let cavity = null;
  if (o.hollow) {
    // Inner outline: the inset outline, pushed round each socket so the
    // wall stays at least `wall` thick there too
    const socketRings = [];
    sides.forEach(sd => sd.feats.filter(f => f.kind === 'socket').forEach(f => {
      socketRings.push({ c: [sd.a[0] + sd.t[0] * f.uc, sd.a[1] + sd.t[1] * f.uc], r: f.rings[0][0] + o.wall });
    }));
    const innerStart = [];
    const innerFn = (I) => {
      const pts = [];
      for (let e = 0; e < 5; e++) {
        const a = I[e], b = I[(e + 1) % 5], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(N, Math.ceil(len / 0.5));
        innerStart.push(pts.length);
        for (let k = 0; k < n; k++) {
          let p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
          for (const s of socketRings) {
            const d = Math.hypot(p[0] - s.c[0], p[1] - s.c[1]);
            if (d < s.r) p = [s.c[0] + (p[0] - s.c[0]) * s.r / d, s.c[1] + (p[1] - s.c[1]) * s.r / d];
          }
          pts.push(p);
        }
      }
      return pts;
    };
    const pillars = [...(o.pillars || []), ...socketRings.map(s => ({ x: s.c[0], y: s.c[1], r: s.r }))];
    cavity = carveCavity(pent, { ...o, pillars }, height, positions, triangles, 0, B, N, M, { inner: innerFn, ring: false });
    cavity.innerStart = innerStart;
  }
  // curved surfaces of the pins and sockets join the smooth group
  triangles.push(...curved);
  const smoothTriangles = triangles.length;

  // Bottom
  if (!o.hollow) {
    const ids = outline.flat();
    pushFacing(triangles, positions, earClip(ids.map(i => positions[i])).map(t => t.map(k => ids[k])), [0, 0, -1]);
  } else {
    const { in0, innerCount, innerStart } = cavity;
    for (let e = 0; e < 5; e++) {
      const ids = [...outline[e], corner0 + (e + 1) % 5];
      const k0 = innerStart[e], k1 = e < 4 ? innerStart[e + 1] : innerCount;
      ids.push(in0 + (k1 % innerCount));
      for (let k = k1 - 1; k >= k0; k--) ids.push(in0 + k);
      pushFacing(triangles, positions, earClip(ids.map(i => positions[i])).map(t => t.map(k => ids[k])), [0, 0, -1]);
    }
  }

  // Walls: one flat polygon per side, in the side's (u, z) plane, with the
  // outlines of the pin and the socket left open
  sides.forEach((sd, e) => {
    const [sk, pn] = sd.feats;
    const ids = [corner0 + e];
    for (let j = 0; j < sk.rings.length; j++) ids.push(sk.grid[j][S]);        // up the socket's far edge
    ids.push(sk.apexIdx);
    for (let j = sk.rings.length - 1; j >= 2; j--) ids.push(sk.grid[j][0]);   // down to where the pin's dome starts
    for (let j = 3; j < pn.rings.length; j++) ids.push(pn.grid[j][S]);        // over the pin's dome
    ids.push(pn.apexIdx);
    for (let j = pn.rings.length - 1; j >= 0; j--) ids.push(pn.grid[j][0]);   // down the pin's far edge
    ids.push(corner0 + (e + 1) % 5);
    // the small triangle of wall left under the pin's chamfer, next to the socket
    pushFacing(triangles, positions, [[sk.grid[0][0], pn.grid[0][S], sk.grid[1][0]]], [sd.nOut[0], sd.nOut[1], 0]);
    ids.push(topIndex(((e + 1) % 5) * N));
    for (let s = N - 1; s >= 0; s--) ids.push(topIndex(e * N + s));
    const uz = ids.map(i => {
      const p = positions[i];
      return [(p[0] - sd.a[0]) * sd.t[0] + (p[1] - sd.a[1]) * sd.t[1], p[2]];
    });
    pushFacing(triangles, positions, earClip(uz).map(t => t.map(k => ids[k])), [sd.nOut[0], sd.nOut[1], 0]);
  });
  return { cavity, smoothTriangles };
}
