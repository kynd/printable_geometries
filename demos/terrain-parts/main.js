// Parts for the terrain sockets, each on a peg.
//   default      trees, pines, grass and rocks
//   ?set=smoke   the crater peak's smoke
import * as THREE from 'three';
import { PARTS as ALL_PARTS, buildPart, PEG } from '../../js/parts.js';
import { HOLE } from '../../js/terrain.js';
import { toOBJ, meshStats } from '../../js/printable.js';
import { setupScene, meshGeometry, download, playButton, barButton, barSep, barSpacer, PLA_DENSITY } from '../../js/demo-common.js';

const SET = new URLSearchParams(location.search).get('set') === 'smoke' ? 'smoke' : 'ground';
const PARTS = ALL_PARTS.filter(p => (p.set || 'ground') === SET);
const canvas = document.getElementById('canvas');
const bar = document.getElementById('bar');
const lblName = document.getElementById('lbl-name');
const lblInfo = document.getElementById('lbl-info');
document.getElementById('params').style.display = 'none';
const { camera, controls, zUp } = setupScene(canvas);

const opts = { seed: 1, supportFree: true };
let selected = 0;

const sel = Object.assign(document.createElement('select'), { className: 'bar-select' });
sel.setAttribute('aria-label', 'Part');
sel.innerHTML = PARTS.map((p, i) => `<option value="${i}">${p.name}</option>`).join('');
bar.appendChild(sel);
const dlOne = barButton(bar, 'Download part OBJ', { active: true });
const dlAll = barButton(bar, 'Download all (one plate)', { active: true });
barSep(bar);
const seedBtn = barButton(bar, 'New shapes');
const sfBtn = barButton(bar, 'Support-free undersides', { active: true });
barSpacer(bar);
const playBtn = Object.assign(document.createElement('button'), { className: 'play-btn' });
bar.appendChild(playBtn);
playButton(playBtn, controls);

const MAT = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.55 });
const SEL_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: 0x303030 });
const items = PARTS.map(() => ({ mesh: null, obj: new THREE.Mesh(new THREE.BufferGeometry(), MAT), x: 0 }));
items.forEach(it => zUp.add(it.obj));
function build() {
  let x = 0;
  const widths = [];
  items.forEach((it, i) => {
    it.mesh = buildPart(PARTS[i].id, { seed: opts.seed, supportFree: opts.supportFree });
    meshGeometry(it.mesh, it.mesh.flat ? 0 : it.mesh.triangles.length, it.obj.geometry);
    const xs = it.mesh.positions.map(p => p[0]);
    widths.push(Math.max(...xs) - Math.min(...xs));
  });
  // lay out in a row, 4 mm apart (also the layout of the plate download)
  const total = widths.reduce((s, w) => s + w, 0) + 4 * (items.length - 1);
  x = -total / 2;
  items.forEach((it, i) => { it.x = x + widths[i] / 2; x += widths[i] + 4; it.obj.position.set(it.x, 0, 0); });
  highlight();
}

function highlight() {
  items.forEach((it, i) => { it.obj.material = i === selected ? SEL_MAT : MAT; });
  const m = items[selected].mesh;
  const xs = m.positions.map(p => p[0]), ys = m.positions.map(p => p[1]);
  lblName.textContent = PARTS[selected].name;
  lblInfo.textContent = `${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} × ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} × ${m.height.toFixed(1)} mm`
    + ` · peg ⌀${(PEG.r * 2).toFixed(1)} × ${PEG.len.toFixed(1)} mm for a ⌀${HOLE.r * 2} × ${HOLE.depth} mm socket`
    + ` · ≈ ${(meshStats(m).volume / 1000 * PLA_DENSITY).toFixed(2)} g`;
}

controls.target.set(0, 10, 0);
camera.position.set(0, 90, 150);

sel.addEventListener('change', () => { selected = +sel.value; highlight(); });
seedBtn.addEventListener('click', () => { opts.seed += 1; build(); });
sfBtn.addEventListener('click', () => { opts.supportFree = !opts.supportFree; sfBtn.classList.toggle('active', opts.supportFree); build(); });
const suffix = () => opts.supportFree ? '' : '-supports';
dlOne.addEventListener('click', () => {
  const m = items[selected].mesh;
  download(`${m.id}${suffix()}.obj`, toOBJ([{ mesh: m }]));
});
dlAll.addEventListener('click', () => {
  download(`${SET === 'smoke' ? 'smoke-parts' : 'terrain-parts'}-${opts.seed}${suffix()}.obj`, toOBJ(items.map(it => ({ mesh: it.mesh, offset: [it.x, 0, 0] }))));
});

// click a part to select it
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(items.map(it => it.obj))[0];
  if (hit) { selected = items.findIndex(it => it.obj === hit.object); sel.value = selected; highlight(); }
});

build();
