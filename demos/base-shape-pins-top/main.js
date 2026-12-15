// Top view of the alignment pins, cut 1 mm above the bed: the whole block on
// the left, one joint between two blocks enlarged on the right.
//   ?variant=base   the base pentagon (default: equilateral)
import { cairoPentagon, VARIANTS } from '../../js/landscape.js';
import { PIN_DEFAULTS, sideFeatures } from '../../js/pins.js';

const svg = document.getElementById('view');
const params = new URLSearchParams(location.search);
const variant = params.get('variant') === 'base' ? 'base' : 'equilateral';
const pent = cairoPentagon({ variant });
const p = PIN_DEFAULTS;
const Z = 1;                                          // height of the cut
const Rs = p.radius + p.clearance;
const off = (p.radius + Rs) / 2;                     // centres either side of the midpoint
svg.setAttribute('viewBox', '0 0 1920 1080');

const f2 = (v) => v.toFixed(1);
const el = [];
const path = (pts, attrs) => el.push(`<path d="M${pts.map(q => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join('L')}Z" ${attrs}/>`);
const line = (a, b, attrs = 'stroke="#000" stroke-width="1"') => el.push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${attrs}/>`);
const text = (q, s, attrs = '') => el.push(`<text x="${q[0]}" y="${q[1]}" font-size="16" ${attrs}>${s}</text>`);

// Radius of a pin or socket at height z
const radiusAt = (f, z) => {
  const R = f.rings;
  for (let j = 0; j + 1 < R.length; j++) {
    if (z >= R[j][1] && z <= R[j + 1][1]) return R[j][0] + (R[j + 1][0] - R[j][0]) * (z - R[j][1]) / (R[j + 1][1] - R[j][1]);
  }
  return R[R.length - 1][0];
};

// ── Left: the whole block ───────────────────────────────────────────────
const P = pent.points;
const C = P.reduce((s, q) => [s[0] + q[0] / 5, s[1] + q[1] / 5], [0, 0]);
const S1 = 17, O1 = [520, 560];
const toL = (q) => [O1[0] + (q[0] - C[0]) * S1, O1[1] - (q[1] - C[1]) * S1];
const outline = [];
let front = null;
P.forEach((a, e) => {
  const b = P[(e + 1) % 5], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [t[1], -t[0]];
  outline.push(a);
  const feats = sideFeatures(L, p);
  for (const f of feats) {
    const r = radiusAt(f, Z);
    for (let m = 32; m >= 0; m--) {
      const ph = Math.PI * m / 32, u = f.uc + r * Math.cos(ph), w = f.out * r * Math.sin(ph);
      outline.push([a[0] + t[0] * u + n[0] * w, a[1] + t[1] * u + n[1] * w]);
    }
  }
  // the side facing the viewer (outward normal pointing down the page) gets the dimensions
  if (!front || n[1] < front.n[1]) front = { a, b, L, t, n, feats };
});
path(P.map(toL), 'fill="none" stroke="#bbb" stroke-width="1" stroke-dasharray="4 4"');
path(outline.map(toL), 'fill="#f2f2f2" stroke="#000" stroke-width="1.6"');
{
  // dimensions along the front side, outside the block
  const { a, t, n, L, feats } = front;
  const at = (u, w) => toL([a[0] + t[0] * u + n[0] * w, a[1] + t[1] * u + n[1] * w]);
  const w = 5;
  const [sock, pin] = feats;
  line(at(L / 2, 0.3), at(L / 2, w + 1), 'stroke="#000" stroke-width="1" stroke-dasharray="3 3"');
  for (const f of feats) line(at(f.uc, 0.3 + (f.kind === 'pin' ? p.radius : 0)), at(f.uc, w + 1), 'stroke="#000" stroke-width="1"');
  line(at(sock.uc, w), at(pin.uc, w), 'stroke="#000" stroke-width="1"');
  const mid = (u) => at(u, w + 2.2);
  text(mid((sock.uc + L / 2) / 2), `${f2(L / 2 - sock.uc)}`, 'text-anchor="end"');
  text(mid((pin.uc + L / 2) / 2), `${f2(pin.uc - L / 2)}`, 'text-anchor="start"');
  text(at(sock.uc, -3.6), 'socket', 'text-anchor="middle" class="t-ui" font-size="15"');
  text(at(pin.uc + 2.6, 2.4), 'pin', 'text-anchor="start" class="t-ui" font-size="15"');
  text(at(L / 2, w + 5.2), 'this side, seen from the front: socket left, pin right', 'text-anchor="middle" class="t-ui" font-size="15" fill="#555"');
}
text([O1[0], 90], `${VARIANTS[variant].name} — cut ${Z} mm above the bed`, 'text-anchor="middle" class="t-ui" font-size="20"');

// ── Right: one joint, enlarged ──────────────────────────────────────────
line([980, 120], [980, 960], 'stroke="#ddd" stroke-width="1"');
const S2 = 78, O2 = [1440, 560];
const W = off + 3.6, H = 3.6;
const toR = (q) => [O2[0] + q[0] * S2, O2[1] - q[1] * S2];
const semi = (cx, r, dir) => [...Array(33)].map((_, m) => {      // from cx − r to cx + r
  const ph = Math.PI * (32 - m) / 32;
  return [cx + r * Math.cos(ph), dir * r * Math.sin(ph)];
});
const [sk, pn] = sideFeatures(25, p);
const rPin = radiusAt(pn, Z), rSock = radiusAt(sk, Z), rBase = pn.rings[0][0];
// A below the joint, B above (B sees the side the other way round)
path([[-W, 0], ...semi(-off, rSock, -1), ...semi(off, rPin, 1), [W, 0], [W, -H], [-W, -H]].map(toR), 'fill="#e4e4e4" stroke="#000" stroke-width="1.6"');
path([[-W, 0], ...semi(-off, rPin, -1), ...semi(off, rSock, 1), [W, 0], [W, H], [-W, H]].map(toR), 'fill="#f6f6f6" stroke="#000" stroke-width="1.6"');
// the pins' narrower base at the bed (chamfer), dashed
for (const [cx, dir] of [[-off, -1], [off, 1]]) {
  path([...semi(cx, rBase, dir)].map(toR), 'fill="none" stroke="#888" stroke-width="1" stroke-dasharray="5 4"');
}
text(toR([W - 0.3, -H + 0.5]), 'block A', 'class="t-ui" font-size="16" text-anchor="end"');
text(toR([W - 0.3, H - 0.8]), 'block B', 'class="t-ui" font-size="16" text-anchor="end"');
// labels with leaders
// the leader ends on whichever side of the text faces the feature
const lab = (from, to, s) => {
  const w = s.length * 9 / S2;                       // text width in mm (monospace, 15 px)
  const end = from[0] > to[0] + w ? [to[0] + w + 0.15, to[1] + 0.1] : [to[0] - 0.15, to[1] + 0.1];
  line(toR(from), toR(end), 'stroke="#000" stroke-width="0.8"');
  text(toR(to), s, 'font-size="15"');
};
const c45 = Math.SQRT1_2;
lab([off - rSock * c45, rSock * c45], [-W + 0.4, 2.9], `socket of B ⌀${(2 * Rs).toFixed(1)}`);
lab([off - rPin * 0.35, rPin * 0.6], [-W + 0.4, 2.2], `pin of A ⌀${f2(2 * p.radius)}`);
lab([off + (rPin + rSock) / 2 * c45, -0.05 + (rPin + rSock) / 2 * c45], [off - 1.2, -1.4], `${p.clearance.toFixed(2)} clearance all round`);
lab([-off + rPin * c45, -rPin * c45], [-off + 2.4, -2.4], 'pin of B in socket of A');
lab([-off - rBase * c45 * 0.9, -rBase * c45 * 0.9], [-W + 0.4, -3.1], `pin's base at the bed ⌀${(2 * rBase).toFixed(1)} (dashed)`);
text([O2[0], 90], `One joint between two blocks, enlarged ×${(S2 / S1).toFixed(1)}`, 'text-anchor="middle" class="t-ui" font-size="20"');
svg.innerHTML = el.join('');

document.getElementById('lbl-name').textContent = `Alignment pins — top view (${VARIANTS[variant].name})`;
document.getElementById('lbl-info').textContent =
  `pin ⌀${f2(2 * p.radius)} mm, ${f2(p.height)} mm + dome · socket ⌀${(2 * Rs).toFixed(1)} mm with a 45° cone top · side by side at each midpoint, touching · dimensions in mm`;
