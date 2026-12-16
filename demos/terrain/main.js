// Terrain demo: one terrain kind on the base shape.
//   ?kind=plane|bowl|waves|rounded-peak|crater-peak|pointed-peak   which terrain
//   ?example                              start with the parts / water shown
//   ?part=<id>                            the part shown in the sockets (default per kind)
import * as THREE from 'three';
import { cairoPentagon } from '../../js/landscape.js';
import { TERRAINS, terrainDefaults, buildTerrain, buildWater, HOLE } from '../../js/terrain.js';
import { buildPart, PARTS, PEG } from '../../js/parts.js';
import { toOBJ, meshStats } from '../../js/printable.js';
import { setupScene, meshGeometry, sliders, download, playButton, barButton, barSep, barSpacer, PLA_DENSITY } from '../../js/demo-common.js';

const params = new URLSearchParams(location.search);
const kind = TERRAINS[params.get('kind')] ? params.get('kind') : 'rounded-peak';
const T = TERRAINS[kind];
const hasParts = !!T.holes, hasWater = kind === 'bowl';

// Parts shown in the sockets in the examples
const EXAMPLE_PARTS = {
  plane: ['pine-tall', 'round-tree-short', 'rock-small'],
  'rounded-peak':  ['round-tree-short', 'pine-short', 'pine-tall'],
  'crater-peak': ['smoke-tall'],
};
if (PARTS.some(p => p.id === params.get('part'))) EXAMPLE_PARTS[kind] = [params.get('part')];

const canvas = document.getElementById('canvas');
const bar = document.getElementById('bar');
const lblName = document.getElementById('lbl-name');
const lblInfo = document.getElementById('lbl-info');
const { camera, controls, zUp } = setupScene(canvas);

// ── Options and controls ────────────────────────────────────────────────
const opts = terrainDefaults(kind);
let showExtras = params.has('example');

const dlBtn = barButton(bar, 'Download OBJ', { active: true });
const dlWater = hasWater ? barButton(bar, 'Download water', { active: true }) : null;
barSep(bar);
const seedBtn = barButton(bar, 'New shape');
const holesBtn = hasParts ? barButton(bar, 'Holes', { active: opts.holes }) : null;
const extrasBtn = (hasParts || hasWater) ? barButton(bar, hasWater ? 'Show water' : 'Show parts', { active: showExtras }) : null;
const pinsBtn = barButton(bar, 'Alignment pins', { active: opts.pins });
const hollowBtn = barButton(bar, 'Hollow underside', { active: opts.hollow });
const flipBtn = barButton(bar, 'Show underside');
barSpacer(bar);
const playBtn = Object.assign(document.createElement('button'), { className: 'play-btn' });
bar.appendChild(playBtn);
playButton(playBtn, controls);

const SPECS = [
  ...T.params,
  { key: 'wall', label: 'Wall', min: 0.8, max: 4, step: 0.1, unit: 'mm', hollow: true },
  { key: 'roof', label: 'Roof', min: 0.8, max: 4, step: 0.1, unit: 'mm', hollow: true },
];
const ui = sliders(document.getElementById('params'), SPECS, opts, () => rebuild());

// ── Scene objects ───────────────────────────────────────────────────────
const MAT = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.55, side: THREE.DoubleSide });
const PART_MAT = new THREE.MeshStandardMaterial({ color: 0xbfc7b8, roughness: 0.6 });
const PART_MATS = {
  'smoke-tall': new THREE.MeshStandardMaterial({ color: 0xffc89a, emissive: 0xff7a2a, emissiveIntensity: 0.55, roughness: 0.7 }),   // glowing
  'smoke-short': new THREE.MeshStandardMaterial({ color: 0xb4b4b4, roughness: 0.9 }),
};
const WATER_MAT = new THREE.MeshStandardMaterial({ color: 0x6fa8dc, roughness: 0.15, transparent: true, opacity: 0.85 });
const tiles = [0].map(() => {
  const pent = cairoPentagon();
  const C = pent.points.reduce((s, p) => [s[0] + p[0] / 5, s[1] + p[1] / 5], [0, 0]);
  const outer = new THREE.Group();
  const inner = new THREE.Group();                 // pentagon centred
  inner.position.set(-C[0], -C[1], 0);
  outer.add(inner);
  zUp.add(outer);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), MAT);
  inner.add(mesh);
  const extras = new THREE.Group();
  inner.add(extras);
  // seed offset 1 keeps the shapes these pages have always shown
  return { pent, outer, inner, mesh, extras, seedOffset: 1, terrain: null, water: null };
});

const partCache = new Map();
function partGeometry(id) {
  if (!partCache.has(id)) {
    const m = buildPart(id, { seed: 3 });
    partCache.set(id, meshGeometry(m, m.flat ? 0 : m.triangles.length));
  }
  return partCache.get(id);
}

function build(t) {
  const o = { ...opts, seed: opts.seed * 2 + t.seedOffset };
  t.terrain = buildTerrain(t.pent, kind, o);
  meshGeometry(t.terrain, t.terrain.smoothTriangles, t.mesh.geometry);
  t.extras.clear();
  t.water = null;
  if (hasWater) {
    t.water = buildWater(t.pent, o);
    if (t.water && showExtras) {
      const w = new THREE.Mesh(meshGeometry(t.water.placed, t.water.placed.topTriangles), WATER_MAT);
      t.extras.add(w);
    }
  }
  if (hasParts && showExtras) {
    t.terrain.sockets.forEach((s, k) => {
      const id = EXAMPLE_PARTS[kind][k % EXAMPLE_PARTS[kind].length];
      const m = new THREE.Mesh(partGeometry(id), PART_MATS[id] || PART_MAT);
      m.position.set(s.x, s.y, s.floor + (HOLE.depth - PEG.len));
      m.rotation.z = k * 2.1;
      t.extras.add(m);
    });
  }
}

function applyFlip() {
  const flipped = flipBtn.classList.contains('active');
  const h = Math.max(...tiles.map(t => t.terrain.height));
  for (const t of tiles) {
    t.outer.rotation.x = flipped ? Math.PI : 0;
    t.outer.position.z = flipped ? h : 0;
    t.extras.visible = !flipped;
  }
}

let framed = false;
function frameCamera() {
  // fit everything (tiles and any parts) in view
  const box = new THREE.Box3();
  tiles.forEach(t => box.expandByObject(t.outer));
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const r = 0.5 * Math.hypot(size.x, size.y, size.z);
  const dist = r / Math.sin(15 * Math.PI / 180) * 0.92;
  controls.target.copy(c);
  camera.position.set(c.x, c.y + dist * 0.5, c.z + dist * 0.866);
  framed = true;
}

function updateInfo() {
  lblName.textContent = T.name;
  const bits = tiles.map(t => {
    const vol = meshStats(t.terrain).volume;
    let s = `${t.terrain.height.toFixed(1)} mm tall, ≈ ${(vol / 1000 * PLA_DENSITY).toFixed(1)} g`;
    if (t.terrain.cavity) s += `, bridge ≈ ${t.terrain.cavity.bridge.toFixed(1)} mm`;
    if (t.water) s += `, water ${t.water.area.toFixed(0)} mm² at ${t.water.level.toFixed(1)} mm`;
    return s;
  });
  lblInfo.textContent = bits.join(' · ');
  SPECS.forEach(s => { if (s.hollow) ui.row(s.key).style.opacity = opts.hollow ? 1 : 0.35; });
}

let pending = false;
function rebuild() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    tiles.forEach(build);
    applyFlip();
    if (!framed) frameCamera();
    updateInfo();
  });
}

seedBtn.addEventListener('click', () => { opts.seed += 1; rebuild(); });
holesBtn?.addEventListener('click', () => { opts.holes = !opts.holes; holesBtn.classList.toggle('active', opts.holes); rebuild(); });
extrasBtn?.addEventListener('click', () => { showExtras = !showExtras; extrasBtn.classList.toggle('active', showExtras); rebuild(); });
pinsBtn.addEventListener('click', () => { opts.pins = !opts.pins; pinsBtn.classList.toggle('active', opts.pins); rebuild(); });
hollowBtn.addEventListener('click', () => { opts.hollow = !opts.hollow; hollowBtn.classList.toggle('active', opts.hollow); rebuild(); });
flipBtn.addEventListener('click', () => { flipBtn.classList.toggle('active'); applyFlip(); });

const [tile] = tiles;
dlBtn.addEventListener('click', () => download(`${tile.terrain.id}.obj`, toOBJ([{ mesh: tile.terrain }])));
dlWater?.addEventListener('click', () => {
  if (tile.water) download(`${tile.water.print.id}.obj`, toOBJ([{ mesh: tile.water.print }]));
});

rebuild();
