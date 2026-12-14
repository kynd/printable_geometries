// Shared bits for the terrain demos: scene, mesh → geometry, sliders, download, play button.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const PLAY_ICON  = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><polygon points="1,0 10,6 1,12"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 10 12" fill="currentColor" width="14" height="14"><rect x="0" y="0" width="3.5" height="12"/><rect x="6.5" y="0" width="3.5" height="12"/></svg>';
export const PLA_DENSITY = 1.24; // g/cm³

export function setupScene(canvas) {
  const W = canvas.width, H = canvas.height;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 1, 3000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.autoRotateSpeed = 0.5;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 30;
  controls.maxDistance = 900;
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
  const grid = new THREE.GridHelper(400, 80, 0x2a2a2a, 0x1e1e1e);
  grid.rotation.x = Math.PI / 2;
  grid.position.z = -0.1;
  zUp.add(grid);
  const frame = () => { controls.update(); renderer.render(scene, camera); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  return { renderer, scene, camera, controls, zUp };
}

// Mesh → BufferGeometry. Triangles before `smoothUpTo` get smooth normals,
// the rest flat ones (walls, hole sides, faceted rocks).
export function meshGeometry(mesh, smoothUpTo = mesh.triangles.length, geo = new THREE.BufferGeometry()) {
  const pos = mesh.positions, tris = mesh.triangles;
  const smooth = new THREE.BufferGeometry();
  smooth.setAttribute('position', new THREE.Float32BufferAttribute(pos.flat(), 3));
  smooth.setIndex(tris.slice(0, smoothUpTo).flat());
  smooth.computeVertexNormals();
  const sFlat = smooth.toNonIndexed();
  const rest = new THREE.BufferGeometry();
  rest.setAttribute('position', new THREE.Float32BufferAttribute(tris.slice(smoothUpTo).flat().flatMap(i => pos[i]), 3));
  rest.computeVertexNormals();
  geo.setIndex(null);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...sFlat.attributes.position.array, ...rest.attributes.position.array]), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([...sFlat.attributes.normal.array, ...rest.attributes.normal.array]), 3));
  geo.computeBoundingSphere();
  [smooth, sFlat, rest].forEach(g => g.dispose());
  return geo;
}

export function sliders(panel, specs, opts, onInput) {
  panel.innerHTML = specs.map(s => `
    <div class="params-row" id="row-${s.key}">
      <span class="params-lbl">${s.label}</span>
      <input class="params-sl" id="sl-${s.key}" type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${opts[s.key]}">
      <span class="params-val" id="val-${s.key}"></span>
    </div>`).join('');
  const show = () => specs.forEach(s => {
    const v = +opts[s.key];
    document.getElementById(`val-${s.key}`).textContent = `${s.step >= 1 ? v.toFixed(0) : v.toFixed(s.step < 0.1 ? 2 : 1)}${s.unit ? (s.unit === '°' ? '°' : ' ' + s.unit) : ''}`;
  });
  specs.forEach(s => document.getElementById(`sl-${s.key}`).addEventListener('input', e => { opts[s.key] = +e.target.value; show(); onInput(s); }));
  show();
  return { show, row: (key) => document.getElementById(`row-${key}`) };
}

export function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function playButton(btn, controls) {
  const set = (on) => {
    controls.autoRotate = on;
    btn.innerHTML = on ? PAUSE_ICON : PLAY_ICON;
    btn.setAttribute('aria-label', on ? 'Pause' : 'Play');
  };
  btn.addEventListener('click', () => set(!controls.autoRotate));
  set(false);
}

// Small helpers for the control bar
export function barButton(bar, label, { active = false, id } = {}) {
  const b = Object.assign(document.createElement('button'), { className: 'bar-btn' + (active ? ' active' : ''), textContent: label });
  if (id) b.id = id;
  bar.appendChild(b);
  return b;
}
export const barSep = (bar) => { const d = document.createElement('div'); d.className = 'bar-sep'; bar.appendChild(d); };
export const barSpacer = (bar) => { const d = document.createElement('div'); d.className = 'ctrl-bar-spacer'; bar.appendChild(d); };
