// Top view of the base shape tiled in the Cairo pattern: black lines on white.
import { cairoPentagon, cairoTiles, applyT } from '../../js/landscape.js';

const svg = document.getElementById('view');
const pent = cairoPentagon({ edge: 25 });

// Visible area in mm (16:9), centred on the origin; y flipped so +y is up
const VW = 300, VH = VW * 9 / 16;
svg.setAttribute('viewBox', `${-VW / 2} ${-VH / 2} ${VW} ${VH}`);

// Enough clusters to cover the view: lattice spans ~61 mm per step
const cells = [];
for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) cells.push([i, j]);
const reach = Math.hypot(VW, VH) / 2 + 40;
const tiles = cairoTiles(pent, cells).filter(T => Math.hypot(T[2], T[3]) < reach);

svg.innerHTML = tiles.map(T => {
  const pts = pent.points.map(p => applyT(T, p)).map(([x, y]) => `${x.toFixed(3)},${(-y).toFixed(3)}`);
  return `<polygon points="${pts.join(' ')}"/>`;
}).join('');

document.getElementById('lbl-info').textContent =
  `edges 25 × 4, ${pent.lengths[2].toFixed(2)} × 1 mm · angles 120° 90° 120° 120° 90° · view ${VW} mm wide`;
