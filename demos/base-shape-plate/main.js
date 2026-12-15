import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cairoPentagon, buildSloped, printPlate, testPair, transformMesh, SLOPE_DEFAULTS } from '../../js/landscape.js';
import { PIN_DEFAULTS } from '../../js/pins.js';
import { toOBJ, meshStats } from '../../js/printable.js';

const PLAY_ICON  = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><polygon points="1,0 10,6 1,12"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><rect x="0" y="0" width="3.5" height="12"/><rect x="6.5" y="0" width="3.5" height="12"/></svg>';
const PLA_DENSITY = 1.24; // g/cm³

const canvas    = document.getElementById('canvas');
const playBtn   = document.getElementById('play-btn');
const hollowBtn = document.getElementById('hollow-btn');
const pinsBtn   = document.getElementById('pins-btn');
const flipBtn   = document.getElementById('flip-btn');
const ceilSel   = document.getElementById('ceiling-sel');
const layoutSel = document.getElementById('layout-sel');
const setSel    = document.getElementById('set-sel');
const dlBtn     = document.getElementById('dl-plate');
const lblInfo   = document.getElementById('lbl-info');
const panel     = document.getElementById('params');
const W = canvas.width, H = canvas.height;

// ── Parameters and sliders ──────────────────────────────────────────────
const opts = { ...SLOPE_DEFAULTS, hollow: true, pins: true, gap: 3, layout: 'nested',
  set: new URLSearchParams(location.search).get('set') === 'pair' ? 'pair' : 'plate' };
const SLIDERS = [
  { key: 'thickness',   label: 'Corner height', min: 3, max: 12, step: 0.5, unit: 'mm' },
  { key: 'edgeRise',    label: 'Edge rise',     min: 0, max: 10, step: 0.5, unit: 'mm' },
  { key: 'centerRise',  label: 'Centre rise',   min: 0, max: 15, step: 0.5, unit: 'mm' },
  { key: 'edgeCurve',   label: 'Edge curve',    min: 1, max: 6,  step: 0.1, unit: '' },
  { key: 'centerCurve', label: 'Centre curve',  min: 1, max: 6,  step: 0.1, unit: '' },
  { key: 'wall',        label: 'Wall',          min: 0.8, max: 4, step: 0.1, unit: 'mm', hollow: true },
  { key: 'roof',        label: 'Roof',          min: 0.8, max: 4, step: 0.1, unit: 'mm', hollow: true },
  { key: 'pillar',      label: 'Pillar radius', min: 0, max: 6, step: 0.5, unit: 'mm', hollow: true },
  { key: 'gap',         label: 'Gap',           min: 1, max: 10, step: 0.5, unit: 'mm' },
];
panel.innerHTML = SLIDERS.map(s => `
  <div class="params-row" id="row-${s.key}">
    <span class="params-lbl">${s.label}</span>
    <input class="params-sl" id="sl-${s.key}" type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${opts[s.key]}">
    <span class="params-val" id="val-${s.key}"></span>
  </div>`).join('');

// ── Renderer / scene ────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W, H, false);
renderer.setClearColor(0x000000);

const scene  = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 3000);
camera.position.set(0, 230, 250);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotateSpeed = 0.5;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 40;
controls.maxDistance = 900;
controls.target.set(0, 4, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x202020, 1.0));
const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(70, 140, 90);
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 0.8);
rim.position.set(-120, 60, -140);
scene.add(rim);

const zUp = new THREE.Group();
zUp.rotation.x = -Math.PI / 2;
scene.add(zUp);

const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.95 }));
plate.position.z = -0.05;
zUp.add(plate);
const grid = new THREE.GridHelper(400, 80, 0x2a2a2a, 0x1e1e1e);
grid.rotation.x = Math.PI / 2;
grid.position.z = -0.1;
zUp.add(grid);

const MAT = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.5, side: THREE.DoubleSide });
const kind = { pent: cairoPentagon(), geo: new THREE.BufferGeometry(), mesh: null };
const tileObjs = [];
const tilesGroup = new THREE.Group();   // flipped as a whole to show the underside
zUp.add(tilesGroup);
let layout = null;

function updateGeometry(k) {
  k.mesh = buildSloped(k.pent, opts);
  const pos = k.mesh.positions, tris = k.mesh.triangles;
  // Smooth normals on the curved top and cavity, flat on walls and bottom
  const smooth = new THREE.BufferGeometry();
  smooth.setAttribute('position', new THREE.Float32BufferAttribute(pos.flat(), 3));
  smooth.setIndex(tris.slice(0, k.mesh.smoothTriangles).flat());
  smooth.computeVertexNormals();
  const sFlat = smooth.toNonIndexed();
  const rest = new THREE.BufferGeometry();
  rest.setAttribute('position', new THREE.Float32BufferAttribute(tris.slice(k.mesh.smoothTriangles).flat().flatMap(i => pos[i]), 3));
  rest.computeVertexNormals();
  k.geo.setIndex(null);
  k.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...sFlat.attributes.position.array, ...rest.attributes.position.array]), 3));
  k.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([...sFlat.attributes.normal.array, ...rest.attributes.normal.array]), 3));
  k.geo.computeBoundingSphere();
  [smooth, sFlat, rest].forEach(g => g.dispose());
}

// Camera distance for the current set
let framedSize = null;
function frameFor(size) {
  const key = size.map(v => Math.round(v / 20)).join();
  if (framedSize === key) return;
  framedSize = key;
  const d = Math.max(size[0], size[1] * 16 / 9) * 1.55 + 40;
  const dir = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, d);
}

function updateLayout() {
  // pins stand out of the sides: keep them at least 1 mm off the neighbouring block
  const gap = opts.pins ? Math.max(opts.gap, PIN_DEFAULTS.radius + 1) : opts.gap;
  layout = opts.set === 'pair' ? testPair({ gap }) : printPlate({ gap, layout: opts.layout });
  while (tileObjs.length) tilesGroup.remove(tileObjs.pop());
  for (const t of layout.tiles) {
    const outer = new THREE.Group();
    outer.position.set(t.T[2], t.T[3], 0);
    outer.rotation.z = Math.atan2(t.T[1], t.T[0]);
    outer.add(new THREE.Mesh(kind.geo, MAT));
    tilesGroup.add(outer);
    tileObjs.push(outer);
  }
  plate.scale.set(layout.size[0] + 16, layout.size[1] + 16, 1);
  frameFor(layout.size);
  applyFlip();
}

function applyFlip() {
  // Turn the whole plate over about its x axis, resting on the tallest point
  const flipped = flipBtn.classList.contains('active');
  const h = kind.mesh.height;
  tilesGroup.rotation.x = flipped ? Math.PI : 0;
  tilesGroup.position.z = flipped ? h : 0;
}

function updateInfo() {
  const n = layout.tiles.length;
  const vol = n * meshStats(kind.mesh).volume;
  const solidVol = n * meshStats(buildSloped(kind.pent, { ...opts, hollow: false })).volume;   // same pins, no cavity
  const bridge = kind.mesh.cavity ? kind.mesh.cavity.bridge : 0;
  const grams = vol / 1000 * PLA_DENSITY;
  const parts = [
    `plate ${layout.size[0].toFixed(0)} × ${layout.size[1].toFixed(0)} mm`,
    `${n} blocks · ${(vol / 1000).toFixed(1)} cm³ ≈ ${grams.toFixed(0)} g PLA at 100% infill`,
  ];
  if (opts.hollow) parts.push(`${((1 - vol / solidVol) * 100).toFixed(0)}% less than solid · longest bridge ≈ ${bridge.toFixed(1)} mm`);
  lblInfo.textContent = parts.join(' · ');
  for (const s of SLIDERS) {
    document.getElementById(`val-${s.key}`).textContent = `${(+opts[s.key]).toFixed(1)}${s.unit ? ' ' + s.unit : ''}`;
    if (s.hollow) document.getElementById(`row-${s.key}`).style.opacity = opts.hollow ? 1 : 0.35;
  }
  layoutSel.disabled = opts.set === 'pair';
  layoutSel.style.opacity = opts.set === 'pair' ? 0.35 : 1;
  document.getElementById('lbl-name').textContent = opts.set === 'pair' ? 'Test pair' : 'Print plate';
  dlBtn.textContent = opts.set === 'pair' ? 'Download test pair OBJ' : 'Download plate OBJ';
  ceilSel.disabled = !opts.hollow;
  ceilSel.style.opacity = opts.hollow ? 1 : 0.35;
}

let pending = false;
function rebuild({ relayout = false } = {}) {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    updateGeometry(kind);
    if (relayout || !layout) updateLayout(); else applyFlip();
    updateInfo();
  });
}

for (const s of SLIDERS) {
  document.getElementById(`sl-${s.key}`).addEventListener('input', e => {
    opts[s.key] = +e.target.value;
    rebuild({ relayout: s.key === 'gap' });
  });
}
pinsBtn.addEventListener('click', () => { opts.pins = !opts.pins; pinsBtn.classList.toggle('active', opts.pins); rebuild({ relayout: true }); });
hollowBtn.addEventListener('click', () => { opts.hollow = !opts.hollow; hollowBtn.classList.toggle('active', opts.hollow); rebuild(); });
ceilSel.value = opts.ceiling;
ceilSel.addEventListener('change', () => { opts.ceiling = ceilSel.value; rebuild(); });
setSel.value = opts.set;
setSel.addEventListener('change', () => { opts.set = setSel.value; rebuild({ relayout: true }); });
layoutSel.value = opts.layout;
layoutSel.addEventListener('change', () => { opts.layout = layoutSel.value; rebuild({ relayout: true }); });
flipBtn.addEventListener('click', () => { flipBtn.classList.toggle('active'); applyFlip(); });

// ── Download: all blocks as separate objects in one OBJ ─────────────────
dlBtn.addEventListener('click', () => {
  const items = layout.tiles.map((t, i) => ({ mesh: transformMesh(kind.mesh, t.T, `${kind.mesh.id}-${i + 1}`) }));
  const url = URL.createObjectURL(new Blob([toOBJ(items)], { type: 'text/plain' }));
  const name = `${opts.set === 'pair' ? 'test-pair-base-shapes' : 'plate-base-shapes-8'}${opts.pins ? '-pins' : ''}${opts.hollow ? '-hollow' : ''}.obj`;
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// ── Play / loop ─────────────────────────────────────────────────────────
function setPlaying(on) {
  controls.autoRotate = on;
  playBtn.innerHTML = on ? PAUSE_ICON : PLAY_ICON;
  playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
}
playBtn.addEventListener('click', () => setPlaying(!controls.autoRotate));
setPlaying(false);
rebuild({ relayout: true });

function frame() {
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
