// A print set: every piece of one filament colour, laid out on the P2S bed.
//   ?set=green|yellow|blue|white|red
import * as THREE from 'three';
import { SETS, buildSet, BED } from '../../js/print-sets.js';
import { toOBJ, meshStats } from '../../js/printable.js';
import { setupScene, meshGeometry, download, playButton, barButton, barSep, barSpacer, PLA_DENSITY } from '../../js/demo-common.js';

const params = new URLSearchParams(location.search);
let setId = SETS.some(s => s.id === params.get('set')) ? params.get('set') : SETS[0].id;
const canvas = document.getElementById('canvas');
const bar = document.getElementById('bar');
const lblName = document.getElementById('lbl-name');
const lblInfo = document.getElementById('lbl-info');
document.getElementById('params').style.display = 'none';
const { camera, controls, zUp } = setupScene(canvas);

const sel = Object.assign(document.createElement('select'), { className: 'bar-select' });
sel.setAttribute('aria-label', 'Set');
sel.innerHTML = SETS.map(s => `<option value="${s.id}"${s.id === setId ? ' selected' : ''}>${s.name}</option>`).join('');
bar.appendChild(sel);
barSep(bar);
const dlBtn = barButton(bar, 'Download plate OBJ', { active: true });
barSpacer(bar);
const playBtn = Object.assign(document.createElement('button'), { className: 'play-btn' });
bar.appendChild(playBtn);
playButton(playBtn, controls);

// The bed: 256 × 256 mm, with its outline
const bed = new THREE.Mesh(new THREE.PlaneGeometry(BED, BED), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.95 }));
bed.position.z = -0.05;
zUp.add(bed);
const h = BED / 2;
zUp.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => new THREE.Vector3(x, y, 0))),
  new THREE.LineBasicMaterial({ color: 0x555555 })));

const group = new THREE.Group();
zUp.add(group);
const MAT = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
let current = null;

function show() {
  current = buildSet(setId);
  const { set, items, size } = current;
  group.children.forEach(o => o.geometry.dispose());
  group.clear();
  MAT.color.setHex(set.color);
  for (const it of items) {
    const m = it.mesh;
    const smooth = it.kind === 'part' ? (m.flat ? 0 : m.triangles.length) : (m.smoothTriangles ?? m.triangles.length);
    const o = new THREE.Mesh(meshGeometry(m, smooth), MAT);
    o.position.set(...it.offset);
    group.add(o);
  }
  const grams = items.reduce((s, it) => s + meshStats(it.mesh).volume, 0) / 1000 * PLA_DENSITY;
  lblName.textContent = set.name;
  lblInfo.textContent = `${items.length} pieces · ${size[0].toFixed(0)} × ${size[1].toFixed(0)} mm on the ${BED} × ${BED} mm bed · ≈ ${grams.toFixed(0)} g of PLA`;
}

controls.target.set(0, 0, 10);
camera.position.set(0, 210, 230);
sel.addEventListener('change', () => { setId = sel.value; show(); });
dlBtn.addEventListener('click', () => download(`print-set-${setId}.obj`, toOBJ(current.items.map(it => ({ mesh: it.mesh, offset: it.offset })))));
show();
