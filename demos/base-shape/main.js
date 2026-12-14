import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildBase, cairoPatch, describePentagon, fmtAngle, VARIANTS } from '../../js/landscape.js';
import { toOBJ } from '../../js/printable.js';

const PLAY_ICON  = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><polygon points="1,0 10,6 1,12"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><rect x="0" y="0" width="3.5" height="12"/><rect x="6.5" y="0" width="3.5" height="12"/></svg>';

const canvas  = document.getElementById('canvas');
const playBtn = document.getElementById('play-btn');
const tileBtn = document.getElementById('tile-btn');
const dlBtn   = document.getElementById('dl-btn');
const lblInfo = document.getElementById('lbl-info');
const labels  = document.getElementById('labels');
const W = canvas.width, H = canvas.height;

// ── Geometry (mm, Z up) ─────────────────────────────────────────────────
const params  = new URLSearchParams(location.search);
const variant = VARIANTS[params.get('variant')] ? params.get('variant') : 'base';
const base = buildBase({ edge: 25, variant });
const pent = base.pentagon;
lblInfo.textContent = `${describePentagon(pent)} · ${base.thickness} mm thick`;
document.getElementById('lbl-name').textContent = base.name;
document.title = base.name;

// ── Renderer / scene ────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W, H, false);
renderer.setClearColor(0x000000);

const scene  = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 2000);
camera.position.set(0, 95, 120);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotateSpeed = 0.6;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 30;
controls.maxDistance = 500;
controls.target.set(0, 4, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x202020, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(80, 160, 120);
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 0.8);
rim.position.set(-120, 60, -140);
scene.add(rim);

const zUp = new THREE.Group();
zUp.rotation.x = -Math.PI / 2;
scene.add(zUp);

const plate = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 }));
plate.position.z = -0.05;
zUp.add(plate);
const grid = new THREE.GridHelper(320, 64, 0x2a2a2a, 0x1e1e1e);
grid.rotation.x = Math.PI / 2;
grid.position.z = -0.02;
zUp.add(grid);

function toGeometry(mesh) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions.flat(), 3));
  g.setIndex(mesh.triangles.flat());
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
const geo = toGeometry(base);
const block = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.55, flatShading: true }));
zUp.add(block);
const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x777777 }));
zUp.add(edges);

// Tiling preview: neighbouring copies, dimmed
const tiling = new THREE.Group();
const ghostMat = new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 0.7, flatShading: true });
const patch = cairoPatch(pent);
for (const T of patch.slice(1)) {
  const m = new THREE.Mesh(geo, ghostMat);
  m.position.set(T[2], T[3], 0);
  m.rotation.z = Math.atan2(T[1], T[0]);
  tiling.add(m);
  const e = new THREE.LineSegments(edges.geometry, new THREE.LineBasicMaterial({ color: 0x222222 }));
  e.position.copy(m.position); e.rotation.copy(m.rotation);
  tiling.add(e);
}
tiling.visible = false;
zUp.add(tiling);

tileBtn.addEventListener('click', () => {
  tiling.visible = !tiling.visible;
  tileBtn.classList.toggle('active', tiling.visible);
  labels.style.display = tiling.visible ? 'none' : '';
  if (tiling.visible) { targetGoal.set(patchCenter[0], 4, -patchCenter[1]); distGoal = 360; }
  else { targetGoal.set(0, 4, 0); distGoal = 152; }
});
// Patch centre (mm, Z-up) and smooth camera framing between block and patch
const patchCenter = patch.reduce((s, T) => [s[0] + T[2] / patch.length, s[1] + T[3] / patch.length], [0, 0]);
const targetGoal = new THREE.Vector3(0, 4, 0);
let distGoal = 152;

// ── Dimension labels (edge lengths outside, angles inside) ──────────────
const P = pent.points, n = P.length, t = base.thickness;
const anchors = [];
for (let i = 0; i < n; i++) {
  const a = P[i], b = P[(i + 1) % n];
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, l = Math.hypot(mx, my);
  anchors.push({ text: `${pent.lengths[i].toFixed(2)} mm`, cls: 'dim', p: [mx + mx / l * 5, my + my / l * 5, t] });
  const l2 = Math.hypot(a[0], a[1]);
  anchors.push({ text: fmtAngle(pent.angles[i]), cls: 'dim ang', p: [a[0] - a[0] / l2 * 4.5, a[1] - a[1] / l2 * 4.5, t] });
}
anchors.push({ text: `${base.thickness} mm`, cls: 'dim', p: [P[1][0] * 1.12, P[1][1] * 1.12, t / 2] });
for (const an of anchors) {
  an.el = Object.assign(document.createElement('span'), { className: an.cls, textContent: an.text });
  labels.appendChild(an.el);
}
const tmp = new THREE.Vector3();
function placeLabels() {
  const r = canvas.getBoundingClientRect(), wr = canvas.parentElement.getBoundingClientRect();
  for (const an of anchors) {
    tmp.set(an.p[0], an.p[1], an.p[2]).applyMatrix4(zUp.matrixWorld).project(camera);
    an.el.style.left = `${(tmp.x * 0.5 + 0.5) * r.width + r.left - wr.left}px`;
    an.el.style.top  = `${(-tmp.y * 0.5 + 0.5) * r.height + r.top - wr.top}px`;
  }
}

// ── Download ────────────────────────────────────────────────────────────
dlBtn.addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([toOBJ([{ mesh: base }])], { type: 'text/plain' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${base.id}.obj` });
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

function frame() {
  controls.target.lerp(targetGoal, 0.08);
  const off = camera.position.clone().sub(controls.target);
  off.setLength(off.length() + (distGoal - off.length()) * 0.08);
  if (Math.abs(off.length() - distGoal) > 0.5) camera.position.copy(controls.target).add(off);
  controls.update();
  renderer.render(scene, camera);
  placeLabels();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
