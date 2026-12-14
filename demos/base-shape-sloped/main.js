import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cairoPentagon, cairoPatch, buildSloped, SLOPE_DEFAULTS } from '../../js/landscape.js';
import { toOBJ } from '../../js/printable.js';

const PLAY_ICON  = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><polygon points="1,0 10,6 1,12"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><rect x="0" y="0" width="3.5" height="12"/><rect x="6.5" y="0" width="3.5" height="12"/></svg>';

const canvas  = document.getElementById('canvas');
const playBtn = document.getElementById('play-btn');
const tileBtn = document.getElementById('tile-btn');
const lblInfo = document.getElementById('lbl-info');
const labels  = document.getElementById('labels');
const panel   = document.getElementById('params');
const W = canvas.width, H = canvas.height;

// ── Parameters and sliders ──────────────────────────────────────────────
const opts = { ...SLOPE_DEFAULTS };
const SLIDERS = [
  { key: 'thickness',   label: 'Corner height', min: 3, max: 12, step: 0.5, unit: 'mm' },
  { key: 'edgeRise',    label: 'Edge rise',     min: 0, max: 10, step: 0.5, unit: 'mm' },
  { key: 'centerRise',  label: 'Centre rise',   min: 0, max: 15, step: 0.5, unit: 'mm' },
  { key: 'edgeCurve',   label: 'Edge curve',    min: 1, max: 6,  step: 0.1, unit: '' },
  { key: 'centerCurve', label: 'Centre curve',  min: 1, max: 6,  step: 0.1, unit: '' },
];
panel.innerHTML = SLIDERS.map(s => `
  <div class="params-row">
    <span class="params-lbl">${s.label}</span>
    <input class="params-sl" id="sl-${s.key}" type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${opts[s.key]}">
    <span class="params-val" id="val-${s.key}"></span>
  </div>`).join('');
const fmt = (s) => `${(+opts[s.key]).toFixed(1)}${s.unit ? ' ' + s.unit : ''}`;

// ── Renderer / scene ────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W, H, false);
renderer.setClearColor(0x000000);

const scene  = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 3000);
camera.position.set(0, 80, 150);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotateSpeed = 0.6;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 30;
controls.maxDistance = 800;
controls.target.set(0, 5, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x202020, 1.0));
const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(70, 120, 90);
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 0.8);
rim.position.set(-120, 60, -140);
scene.add(rim);

const zUp = new THREE.Group();
zUp.rotation.x = -Math.PI / 2;
scene.add(zUp);

const plate = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 }));
plate.position.z = -0.05;
zUp.add(plate);
const grid = new THREE.GridHelper(500, 100, 0x2a2a2a, 0x1e1e1e);
grid.rotation.x = Math.PI / 2;
grid.position.z = -0.02;
zUp.add(grid);

// ── The two blocks, each with its own tiling patch ──────────────────────
const MAT  = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.5 });
const DIMM = new THREE.MeshStandardMaterial({ color: 0x5a5a5a, roughness: 0.6 });
const SPREAD = { single: 27, tiled: 95 };

const kinds = ['base', 'equilateral'].map((variant, k) => {
  const pent = cairoPentagon({ edge: 25, variant });
  const patch = cairoPatch(pent);
  const patchCenter = patch.reduce((s, T) => [s[0] + T[2] / patch.length, s[1] + T[3] / patch.length], [0, 0]);
  const group = new THREE.Group();
  zUp.add(group);
  const geo = new THREE.BufferGeometry();
  const main = new THREE.Mesh(geo, MAT);
  group.add(main);
  const tiles = new THREE.Group();
  for (const T of patch.slice(1)) {
    const m = new THREE.Mesh(geo, DIMM);
    m.position.set(T[2], T[3], 0);
    m.rotation.z = Math.atan2(T[1], T[0]);
    tiles.add(m);
  }
  tiles.visible = false;
  group.add(tiles);
  const label = Object.assign(document.createElement('span'), { className: 'dim name', textContent: variant === 'base' ? 'Base shape' : 'Equilateral' });
  labels.appendChild(label);
  return { variant, pent, patchCenter, group, geo, tiles, label, side: k === 0 ? -1 : 1, mesh: null };
});

function rebuild() {
  for (const k of kinds) {
    k.mesh = buildSloped(k.pent, opts);
    // Display: smooth normals on the curved top, flat normals on walls and bottom
    const pos = k.mesh.positions, tris = k.mesh.triangles;
    const top = new THREE.BufferGeometry();
    top.setAttribute('position', new THREE.Float32BufferAttribute(pos.flat(), 3));
    top.setIndex(tris.slice(0, k.mesh.topTriangles).flat());
    top.computeVertexNormals();
    const topFlat = top.toNonIndexed();
    const rest = new THREE.BufferGeometry();
    rest.setAttribute('position', new THREE.Float32BufferAttribute(tris.slice(k.mesh.topTriangles).flat().flatMap(i => pos[i]), 3));
    rest.computeVertexNormals();
    const P = new Float32Array([...topFlat.attributes.position.array, ...rest.attributes.position.array]);
    const N = new Float32Array([...topFlat.attributes.normal.array, ...rest.attributes.normal.array]);
    k.geo.setIndex(null);
    k.geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    k.geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    [top, topFlat, rest].forEach(g => g.dispose());
    k.geo.computeBoundingSphere();
  }
  const top = opts.thickness + Math.max(opts.edgeRise, opts.centerRise);
  lblInfo.textContent = `corners ${opts.thickness} mm · edge midpoints ${opts.thickness + opts.edgeRise} mm · centre ${opts.thickness + opts.centerRise} mm · max ${top} mm`;
  for (const s of SLIDERS) document.getElementById(`val-${s.key}`).textContent = fmt(s);
}

function layout() {
  const tiled = tileBtn.classList.contains('active');
  for (const k of kinds) {
    const x = k.side * (tiled ? SPREAD.tiled : SPREAD.single);
    const c = tiled ? k.patchCenter : [0, 0];
    k.group.position.set(x - c[0], -c[1], 0);
    k.tiles.visible = tiled;
  }
  distGoal = tiled ? 430 : 175;
}

for (const s of SLIDERS) {
  document.getElementById(`sl-${s.key}`).addEventListener('input', e => { opts[s.key] = +e.target.value; rebuild(); });
}
tileBtn.addEventListener('click', () => { tileBtn.classList.toggle('active'); layout(); });

// ── Labels under each block ─────────────────────────────────────────────
const tmp = new THREE.Vector3();
function placeLabels() {
  const r = canvas.getBoundingClientRect(), wr = canvas.parentElement.getBoundingClientRect();
  for (const k of kinds) {
    const c = tileBtn.classList.contains('active') ? k.patchCenter : [0, 0];
    tmp.set(k.group.position.x + c[0], k.group.position.y + c[1] - 26, 0).applyMatrix4(zUp.matrixWorld).project(camera);
    k.label.style.left = `${(tmp.x * 0.5 + 0.5) * r.width + r.left - wr.left}px`;
    k.label.style.top  = `${(-tmp.y * 0.5 + 0.5) * r.height + r.top - wr.top}px`;
    k.label.style.display = tileBtn.classList.contains('active') ? 'none' : '';
  }
}

// ── Download ────────────────────────────────────────────────────────────
function download(k) {
  const url = URL.createObjectURL(new Blob([toOBJ([{ mesh: k.mesh }])], { type: 'text/plain' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${k.mesh.id}.obj` });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.getElementById('dl-base').addEventListener('click', () => download(kinds[0]));
document.getElementById('dl-eq').addEventListener('click', () => download(kinds[1]));

// ── Play / loop ─────────────────────────────────────────────────────────
function setPlaying(on) {
  controls.autoRotate = on;
  playBtn.innerHTML = on ? PAUSE_ICON : PLAY_ICON;
  playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
}
playBtn.addEventListener('click', () => setPlaying(!controls.autoRotate));
setPlaying(false);

let distGoal = 175;
rebuild();
layout();

function frame() {
  const off = camera.position.clone().sub(controls.target);
  off.setLength(off.length() + (distGoal - off.length()) * 0.08);
  if (Math.abs(off.length() - distGoal) > 0.5) camera.position.copy(controls.target).add(off);
  controls.update();
  renderer.render(scene, camera);
  placeLabels();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
