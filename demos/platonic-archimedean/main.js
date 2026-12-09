import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildAll, plateLayout, toOBJ, DEFAULTS } from '../../js/printable.js';

const PLAY_ICON  = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><polygon points="1,0 10,6 1,12"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><rect x="0" y="0" width="3.5" height="12"/><rect x="6.5" y="0" width="3.5" height="12"/></svg>';

const COLS = 6, PITCH = 30;

const canvas  = document.getElementById('canvas');
const playBtn = document.getElementById('play-btn');
const select  = document.getElementById('shape-select');
const dlBtn   = document.getElementById('dl-btn');
const lblName = document.getElementById('lbl-name');
const lblInfo = document.getElementById('lbl-info');
const W = canvas.width, H = canvas.height;

// ── Geometry ────────────────────────────────────────────────────────────
const meshes  = buildAll();
const offsets = plateLayout(meshes, { cols: COLS, pitch: PITCH });
const rows    = Math.ceil(meshes.length / COLS);
const plateW  = (COLS - 1) * PITCH + DEFAULTS.diameter;
const plateD  = (rows - 1) * PITCH + DEFAULTS.diameter;

// ── Renderer / scene (world is Y-up; printable data is Z-up mm) ─────────
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W, H, false);
renderer.setClearColor(0x000000);

const scene  = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 2000);
camera.position.set(0, 200, 290);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotateSpeed = 0.6;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 40;
controls.maxDistance = 600;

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

// Build plate
const plate = new THREE.Mesh(
  new THREE.PlaneGeometry(plateW + 20, plateD + 20),
  new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 })
);
plate.position.z = -0.05;
zUp.add(plate);
const grid = new THREE.GridHelper(Math.max(plateW, plateD) + 20, (Math.max(plateW, plateD) + 20) / 5, 0x2a2a2a, 0x1e1e1e);
grid.rotation.x = Math.PI / 2;
grid.position.z = -0.02;
zUp.add(grid);

const BASE = new THREE.Color(0xd8d8d8), DIM = new THREE.Color(0x5a5a5a), HI = new THREE.Color(0xffffff);
const objs = meshes.map((m, i) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.positions.flat(), 3));
  g.setIndex(m.triangles.flat());
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: BASE.clone(), roughness: 0.55, metalness: 0.0, flatShading: true });
  const mesh = new THREE.Mesh(flat, mat);
  mesh.position.set(...offsets[i]);
  mesh.userData.index = i;
  zUp.add(mesh);
  return mesh;
});

// ── Selection ───────────────────────────────────────────────────────────
select.add(new Option('Plate — all 18', 'plate'));
const groupP = document.createElement('optgroup'); groupP.label = 'Platonic';
const groupA = document.createElement('optgroup'); groupA.label = 'Archimedean';
meshes.forEach((m, i) => (m.family === 'Platonic' ? groupP : groupA).appendChild(new Option(m.name, String(i))));
select.append(groupP, groupA);

const holeTxt = `holes Ø${DEFAULTS.holeRadius * 2} × ${DEFAULTS.holeDepth} mm`;
const targetGoal = new THREE.Vector3();
let selected = 'plate';

function applySelection(val) {
  selected = val;
  select.value = val;
  if (val === 'plate') {
    objs.forEach(o => o.material.color.copy(BASE));
    lblName.textContent = `Plate — ${meshes.length} solids`;
    lblInfo.textContent = `${plateW} × ${plateD} mm · Ø${DEFAULTS.diameter} mm each · ${holeTxt}`;
    targetGoal.set(0, 0, 0);
  } else {
    const i = Number(val), m = meshes[i];
    objs.forEach((o, j) => o.material.color.copy(j === i ? HI : DIM));
    const h = Math.max(...m.vertices.map(p => p[2]));
    lblName.textContent = m.name;
    lblInfo.textContent = `${m.faceList.length} faces · edge ${m.edge.toFixed(2)} mm · height ${h.toFixed(1)} mm · ${holeTxt}`;
    targetGoal.set(offsets[i][0], h / 2, -offsets[i][1]);
  }
}
select.addEventListener('change', () => applySelection(select.value));

// Click (not drag) on a solid selects it; click on empty space selects the plate
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let downAt = null;
canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(objs)[0];
  const val = hit ? String(hit.object.userData.index) : 'plate';
  applySelection(val === selected ? 'plate' : val);
});

// ── Download ────────────────────────────────────────────────────────────
function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
dlBtn.addEventListener('click', () => {
  if (selected === 'plate') {
    download('plate-platonic-archimedean.obj', toOBJ(meshes.map((mesh, i) => ({ mesh, offset: offsets[i] }))));
  } else {
    const m = meshes[Number(selected)];
    download(`${m.id}.obj`, toOBJ([{ mesh: m }]));
  }
});

// ── Play / loop ─────────────────────────────────────────────────────────
function setPlaying(on) {
  controls.autoRotate = on;
  playBtn.innerHTML = on ? PAUSE_ICON : PLAY_ICON;
  playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
}
playBtn.addEventListener('click', () => setPlaying(!controls.autoRotate));
setPlaying(true);
applySelection('plate');

function frame() {
  controls.target.lerp(targetGoal, 0.08);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
