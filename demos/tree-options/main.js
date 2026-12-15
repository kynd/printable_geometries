// Shape options for the round trees / smoke, side by side: one column per
// option, tall and short side by side. Colour as tree, smoke or plain print.
import * as THREE from 'three';
import { buildPart, TREE_STYLES, PEG } from '../../js/parts.js';
import { toOBJ } from '../../js/printable.js';
import { setupScene, meshGeometry, download, playButton, barButton, barSep, barSpacer } from '../../js/demo-common.js';

const canvas = document.getElementById('canvas');
const bar = document.getElementById('bar');
const labels = document.getElementById('labels');
document.getElementById('params').style.display = 'none';
document.getElementById('lbl-name').textContent = 'Tree / smoke shape options';
document.getElementById('lbl-info').textContent = 'tall and short of each, side by side';
const { camera, controls, zUp, renderer } = setupScene(canvas);

const LOOKS = {
  tree:  new THREE.MeshStandardMaterial({ color: 0x6fae5a, roughness: 0.75 }),
  smoke: new THREE.MeshStandardMaterial({ color: 0xffc89a, emissive: 0xff7a2a, emissiveIntensity: 0.55, roughness: 0.7 }),
  grey:  new THREE.MeshStandardMaterial({ color: 0xb4b4b4, roughness: 0.9 }),
  print: new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.55 }),
};
const params = new URLSearchParams(location.search);
let look = LOOKS[params.get('look')] ? params.get('look') : 'tree';
let seed = 1;

const lookSel = Object.assign(document.createElement('select'), { className: 'bar-select' });
lookSel.setAttribute('aria-label', 'Colour');
lookSel.innerHTML = [['tree', 'As tree'], ['smoke', 'As glowing smoke'], ['grey', 'As grey smoke'], ['print', 'Plain print']]
  .map(([v, n]) => `<option value="${v}"${v === look ? ' selected' : ''}>${n}</option>`).join('');
bar.appendChild(lookSel);
barSep(bar);
const seedBtn = barButton(bar, 'New shapes');
const dlBtn = barButton(bar, 'Download all options (OBJ)', { active: true });
barSpacer(bar);
const playBtn = Object.assign(document.createElement('button'), { className: 'play-btn' });
bar.appendChild(playBtn);
playButton(playBtn, controls);

const GAP = 34, PAIR = 8;   // columns apart; tall and short side by side
const items = [];
TREE_STYLES.forEach((s, i) => ['round-tree-tall', 'round-tree-short'].forEach((id, row) => {
  const obj = new THREE.Mesh(new THREE.BufferGeometry(), LOOKS[look]);
  const x = (i - (TREE_STYLES.length - 1) / 2) * GAP + (row ? PAIR : -PAIR), y = 0;
  obj.position.set(x, y, -PEG.len);   // the peg goes below the ground
  zUp.add(obj);
  items.push({ style: s.id, id, obj, x, y, mesh: null });
}));
const tags = TREE_STYLES.map((s, i) => {
  const el = Object.assign(document.createElement('div'), { className: 'dim name', textContent: s.name });
  labels.appendChild(el);
  return { el, x: (i - (TREE_STYLES.length - 1) / 2) * GAP };
});

function build() {
  for (const it of items) {
    it.mesh = buildPart(it.id, { seed, style: it.style });
    meshGeometry(it.mesh, it.mesh.triangles.length, it.obj.geometry);
  }
}
build();

const v = new THREE.Vector3();
function place() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (const t of tags) {
    v.set(t.x, 0, -7).applyMatrix4(zUp.matrixWorld).project(camera);   // just below the front row
    t.el.style.left = `${(v.x + 1) / 2 * w}px`;
    t.el.style.top = `${(1 - v.y) / 2 * h}px`;
  }
  requestAnimationFrame(place);
}
requestAnimationFrame(place);

controls.target.set(0, 12, 0);
camera.position.set(0, 45, 215);

lookSel.addEventListener('change', () => { look = lookSel.value; items.forEach(it => { it.obj.material = LOOKS[look]; }); });
seedBtn.addEventListener('click', () => { seed += 1; build(); });
dlBtn.addEventListener('click', () => download(`tree-smoke-options-${seed}.obj`,
  toOBJ(items.map(it => ({ mesh: it.mesh, offset: [it.x, it.y, 0] })))));
