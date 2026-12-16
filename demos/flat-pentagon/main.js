// Flat pentagon with alignment pins: 20 mm sides, 6 mm thick by default.
import * as THREE from 'three';
import { buildFlat, FLAT_DEFAULTS } from '../../js/landscape.js';
import { toOBJ, meshStats } from '../../js/printable.js';
import { setupScene, meshGeometry, download, playButton, barButton, barSep, barSpacer, sliders, PLA_DENSITY } from '../../js/demo-common.js';

const canvas = document.getElementById('canvas');
const bar = document.getElementById('bar');
const lblName = document.getElementById('lbl-name');
const lblInfo = document.getElementById('lbl-info');
const { camera, controls, zUp } = setupScene(canvas);

const opts = { ...FLAT_DEFAULTS };
const dlBtn = barButton(bar, 'Download OBJ', { active: true });
barSep(bar);
const pinsBtn = barButton(bar, 'Alignment pins', { active: opts.pins });
const hollowBtn = barButton(bar, 'Hollow underside', { active: opts.hollow });
const flipBtn = barButton(bar, 'Show underside');
barSpacer(bar);
const playBtn = Object.assign(document.createElement('button'), { className: 'play-btn' });
bar.appendChild(playBtn);
playButton(playBtn, controls);
sliders(document.getElementById('params'), [
  { key: 'edge', label: 'Side', min: 15, max: 30, step: 1, unit: 'mm' },
  { key: 'thickness', label: 'Thickness', min: 4, max: 10, step: 0.5, unit: 'mm' },
], opts, () => rebuild());

const MAT = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.55, side: THREE.DoubleSide });
const holder = new THREE.Group();
zUp.add(holder);
const obj = new THREE.Mesh(new THREE.BufferGeometry(), MAT);
holder.add(obj);
let mesh = null;

function rebuild() {
  mesh = buildFlat(opts);
  meshGeometry(mesh, mesh.smoothTriangles ?? 0, obj.geometry);
  const P = mesh.pent.points, C = P.reduce((s, p) => [s[0] + p[0] / 5, s[1] + p[1] / 5], [0, 0]);
  obj.position.set(-C[0], -C[1], 0);
  const st = meshStats(mesh);
  lblName.textContent = 'Flat pentagon';
  lblInfo.textContent = `${opts.edge} mm sides · ${opts.thickness} mm thick${opts.pins ? ' · ⌀2.4 mm pins, ⌀2.8 mm sockets' : ''} · ≈ ${(st.volume / 1000 * PLA_DENSITY).toFixed(1)} g of PLA`;
  applyFlip();
}
function applyFlip() {
  const f = flipBtn.classList.contains('active');
  holder.rotation.x = f ? Math.PI : 0;
  holder.position.z = f ? opts.thickness : 0;
}

controls.target.set(0, 3, 0);
camera.position.set(0, 55, 85);
pinsBtn.addEventListener('click', () => { opts.pins = !opts.pins; pinsBtn.classList.toggle('active', opts.pins); rebuild(); });
hollowBtn.addEventListener('click', () => { opts.hollow = !opts.hollow; hollowBtn.classList.toggle('active', opts.hollow); rebuild(); });
flipBtn.addEventListener('click', () => { flipBtn.classList.toggle('active'); applyFlip(); });
dlBtn.addEventListener('click', () => download(`${mesh.id}.obj`, toOBJ([{ mesh }])));
rebuild();
