// Alignment pins: the sloped base with a pin and a socket on every side.
//   ?variant=base   the base pentagon (default: equilateral)
import * as THREE from 'three';
import { cairoPentagon, cairoLattice, buildSloped, slopeField, SLOPE_DEFAULTS, VARIANTS } from '../../js/landscape.js';
import { PIN_DEFAULTS, sideFeatures } from '../../js/pins.js';
import { toOBJ, meshStats } from '../../js/printable.js';
import { setupScene, meshGeometry, sliders, download, playButton, barButton, barSep, barSpacer, PLA_DENSITY } from '../../js/demo-common.js';

const params = new URLSearchParams(location.search);
let variant = params.get('variant') === 'base' ? 'base' : 'equilateral';

const canvas = document.getElementById('canvas');
const bar = document.getElementById('bar');
const lblName = document.getElementById('lbl-name');
const lblInfo = document.getElementById('lbl-info');
const { camera, controls, zUp } = setupScene(canvas);

const opts = { ...SLOPE_DEFAULTS, hollow: true, ...PIN_DEFAULTS, explode: 6 };
let cluster = true;

const dlBtn = barButton(bar, 'Download OBJ', { active: true });
const sel = Object.assign(document.createElement('select'), { className: 'bar-select' });
sel.innerHTML = `<option value="equilateral">Equilateral</option><option value="base">Base shape</option>`;
sel.value = variant;
bar.appendChild(sel);
const topSel = Object.assign(document.createElement('select'), { className: 'bar-select', title: 'Socket top' });
topSel.innerHTML = `<option value="round">Round socket top</option><option value="flat">Round, flat-topped socket</option><option value="pointed">Pointed socket top (45°)</option>`;
topSel.value = ['round', 'flat', 'pointed'].includes(params.get('top')) ? params.get('top') : PIN_DEFAULTS.socketTop;
bar.appendChild(topSel);
barSep(bar);
const clusterBtn = barButton(bar, 'Four together', { active: cluster });
const hollowBtn = barButton(bar, 'Hollow underside', { active: opts.hollow });
const flipBtn = barButton(bar, 'Show underside');
barSpacer(bar);
const playBtn = Object.assign(document.createElement('button'), { className: 'play-btn' });
bar.appendChild(playBtn);
playButton(playBtn, controls);

const SPECS = [
  { key: 'radius',    label: 'Pin radius', min: 1, max: 2, step: 0.1, unit: 'mm' },
  { key: 'height',    label: 'Pin height', min: 1, max: 2.2, step: 0.1, unit: 'mm' },
  { key: 'clearance', label: 'Clearance',  min: 0.05, max: 0.4, step: 0.05, unit: 'mm' },
  { key: 'chamfer',   label: 'Base chamfer', min: 0.1, max: 0.6, step: 0.05, unit: 'mm' },
  { key: 'explode',   label: 'Pull apart', min: 0, max: 15, step: 0.5, unit: 'mm' },
];
const ui = sliders(document.getElementById('params'), SPECS, opts, (s) => s.key === 'explode' ? place() : rebuild());

const MAT = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.5, side: THREE.DoubleSide });
const geo = new THREE.BufferGeometry();
const group = new THREE.Group();
zUp.add(group);
let mesh = null, pent = null, framedFor = null;

function place() {
  group.clear();
  const C = pent.points.reduce((s, p) => [s[0] + p[0] / 5, s[1] + p[1] / 5], [0, 0]);
  const Ts = cluster ? cairoLattice(pent).cluster : [[1, 0, 0, 0]];
  // centres of the tiles, and of the group
  const cs = Ts.map(T => [T[0] * C[0] - T[1] * C[1] + T[2], T[1] * C[0] + T[0] * C[1] + T[3]]);
  const cc = cs.reduce((s, c) => [s[0] + c[0] / cs.length, s[1] + c[1] / cs.length], [0, 0]);
  Ts.forEach((T, k) => {
    const d = [cs[k][0] - cc[0], cs[k][1] - cc[1]], dl = Math.hypot(...d) || 1;
    const m = new THREE.Mesh(geo, MAT);
    m.rotation.z = Math.atan2(T[1], T[0]);
    const g = new THREE.Group();
    g.position.set(T[2] - cc[0] + d[0] / dl * opts.explode * (cluster ? 1 : 0), T[3] - cc[1] + d[1] / dl * opts.explode * (cluster ? 1 : 0), 0);
    g.add(m);
    group.add(g);
  });
  applyFlip();
}

function applyFlip() {
  const flipped = flipBtn.classList.contains('active');
  group.rotation.x = flipped ? Math.PI : 0;
  group.position.z = flipped ? mesh.height : 0;
}

function frame() {
  const r = cluster ? 70 : 38;
  controls.target.set(0, 3, 0);
  camera.position.set(0, r * 1.35, r * 2.1);
  framedFor = cluster;
}

let pending = false;
function rebuild() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    pent = cairoPentagon({ variant });
    const pins = { radius: opts.radius, height: opts.height, clearance: opts.clearance, chamfer: opts.chamfer, socketTop: topSel.value };
    mesh = buildSloped(pent, { ...opts, pins });
    meshGeometry(mesh, mesh.smoothTriangles, geo);
    place();
    if (framedFor !== cluster) frame();
    const st = meshStats(mesh);
    // material left over each socket's tip
    const top = slopeField(pent, opts);
    let roof = Infinity;
    pent.points.forEach((a, e) => {
      const b = pent.points[(e + 1) % 5], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const sk = sideFeatures(L, { ...PIN_DEFAULTS, ...pins })[0], u = sk.uc / L;
      roof = Math.min(roof, top(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u) - sk.apex);
    });
    lblName.textContent = `${VARIANTS[variant].name} with alignment pins`;
    lblInfo.textContent = [
      `pin ⌀${(2 * opts.radius).toFixed(1)} × ${(opts.height + opts.radius).toFixed(1)} mm`,
      `socket ⌀${(2 * (opts.radius + opts.clearance)).toFixed(1)} mm, ${{ round: 'round top', flat: 'round top with a flat ceiling', pointed: '45° cone top' }[topSel.value]}`,
      ...(topSel.value === 'pointed' ? [] : [`${(Math.SQRT2 * (opts.radius + opts.clearance)).toFixed(1)} mm bridge at its top`]),
      `side by side at each midpoint`,
      `${mesh.height.toFixed(1)} mm tall · ≈ ${(st.volume / 1000 * PLA_DENSITY).toFixed(1)} g`,
      roof < 1 ? `⚠ only ${roof.toFixed(1)} mm over the socket` : `${roof.toFixed(1)} mm over the socket`,
    ].join(' · ');
  });
}

sel.addEventListener('change', () => { variant = sel.value; rebuild(); });
topSel.addEventListener('change', rebuild);
clusterBtn.addEventListener('click', () => { cluster = !cluster; clusterBtn.classList.toggle('active', cluster); ui.row('explode').style.opacity = cluster ? 1 : 0.35; place(); frame(); });
hollowBtn.addEventListener('click', () => { opts.hollow = !opts.hollow; hollowBtn.classList.toggle('active', opts.hollow); rebuild(); });
flipBtn.addEventListener('click', () => { flipBtn.classList.toggle('active'); applyFlip(); });
dlBtn.addEventListener('click', () => download(`${mesh.id}.obj`, toOBJ([{ mesh }])));

rebuild();
