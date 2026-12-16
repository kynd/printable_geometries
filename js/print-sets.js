// Print sets: everything of one filament colour on one plate, ready to slice.
// Blocks are laid out like the print plate (interlocked as in the tiling);
// parts and water inserts go in rows beside them. All of it fits the
// 256 × 256 mm bed of a Bambu Lab P2S with room to spare.
import { cairoPentagon, printPlate, transformMesh } from './landscape.js';
import { buildTerrain, buildWater } from './terrain.js';
import { buildPart } from './parts.js';

export const BED = 256;          // mm, square
const MARGIN = 10;               // kept clear around the edge of the bed
const GAP = 5;                   // between the things on the plate

// Seeds: copy k of a block uses BLOCK_SEEDS[k], so the first copy is the
// shape the terrain pages show. The water in the blue set uses the same
// seeds as the bowls in the green set, so each insert fits its bowl.
const BLOCK_SEEDS = [3, 5, 7, 9];
// The blue and white sets' waves have their own seeds, so they differ from the yellow set's
const WAVE_SEEDS = { blue: [11, 13, 19, 21], white: [15, 17] };

// item: [what, id, count, seeds (optional), terrain options (optional)]
// The trees in a set: one of each, round and conic (pine), tall and short
const TREES = [['part', 'round-tree-tall', 1], ['part', 'round-tree-short', 1], ['part', 'pine-tall', 1], ['part', 'pine-short', 1]];
export const SETS = [
  { id: 'green', name: 'Green set', color: 0x5d9b4c,
    note: 'Grass-land blocks and their trees.',
    items: [['block', 'plane', 2], ['block', 'rounded-peak', 2], ['block', 'bowl', 2],
      ...TREES, ['part', 'grass', 2]] },
  { id: 'green-2', name: 'Green set 2', color: 0x5d9b4c,
    note: 'Green land with volcanoes.',
    // seeds 7 and 9, so these planes and hills differ from the first green set's
    items: [['block', 'plane', 2, [7, 9]], ['block', 'rounded-peak', 2, [7, 9]], ['block', 'crater-peak', 2, [7, 9]],
      ...TREES, ['part', 'grass', 4]] },
  { id: 'yellow', name: 'Yellow set', color: 0xe2bf45,
    note: 'Dry land and sand dunes.',
    items: [['block', 'plane', 2], ['block', 'rounded-peak', 2], ['block', 'waves', 2],
      ...TREES, ['part', 'grass', 2]] },
  { id: 'blue', name: 'Blue set', color: 0x4a86d0,
    note: 'Ocean waves, calm sea (plain bases), and the water inserts for the green set’s basins.',
    items: [['block', 'waves', 4, WAVE_SEEDS.blue], ['block', 'plane', 2, BLOCK_SEEDS, { holes: false }], ['water', 'bowl', 2]] },
  { id: 'white', name: 'White set', color: 0xf0f0f0,
    note: 'Snow plains, white-capped waves, snowy mountains, snowy trees (the round ones double as smoke) and rocks.',
    items: [['block', 'plane', 2], ['block', 'waves', 2, WAVE_SEEDS.white], ['block', 'pointed-peak', 2],
      ...TREES,
      ['part', 'rock-large', 2], ['part', 'rock-small', 2]] },
  { id: 'red', name: 'Red set', color: 0xcf4436,
    note: 'Volcanic land, with autumn trees and red rocks.',
    // rounded peaks, waves and bowl with their own seeds, so they differ from the other sets'
    items: [['block', 'crater-peak', 2], ['block', 'rounded-peak', 2, [11, 13]], ['block', 'waves', 1, [23]], ['block', 'bowl', 1, [11]],
      ...TREES,
      ['part', 'rock-large', 2], ['part', 'rock-small', 2]] },
];

const bbox = (positions) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of positions) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  return b;
};

// Builds a set: { items: [{ mesh, offset, kind }], size: [w, h], fits }
export function buildSet(id) {
  const set = SETS.find(s => s.id === id);
  const pent = cairoPentagon();
  const blocks = [], loose = [];
  for (const [what, key, count, seeds = BLOCK_SEEDS, extra = {}] of set.items) for (let k = 0; k < count; k++) {
    if (what === 'block') {
      const seed = seeds[k];
      blocks.push(buildTerrain(pent, key, { seed, ...extra }));
    } else if (what === 'water') {
      loose.push({ mesh: buildWater(pent, { seed: BLOCK_SEEDS[k] }).print, kind: 'water' });
    } else {
      loose.push({ mesh: buildPart(key, { seed: k + 1 }), kind: 'part' });
    }
  }

  const items = [];
  // Blocks: the first n places of the 8-block print plate (interlocked, 4 mm apart)
  let top = 0, left = 0, width = 0;
  if (blocks.length) {
    const tiles = printPlate({ gap: 4 }).tiles.slice(0, blocks.length);
    const placed = blocks.map((m, i) => transformMesh(m, tiles[i].T));
    const b = bbox(placed.flatMap(m => m.positions));
    placed.forEach(m => items.push({ mesh: m, offset: [-b[0], -b[1], 0], kind: 'block' }));
    top = b[3] - b[1] + GAP; width = b[2] - b[0];
  }
  // Everything else in rows under the blocks, tallest footprint first
  const rowW = Math.max(width, 150);
  loose.forEach(it => { it.b = bbox(it.mesh.positions); it.w = it.b[2] - it.b[0]; it.h = it.b[3] - it.b[1]; });
  loose.sort((a, b) => b.h - a.h);
  let x = 0, y = top, rowH = 0;
  for (const it of loose) {
    if (x > 0 && x + it.w > rowW) { x = 0; y += rowH + GAP; rowH = 0; }
    items.push({ mesh: it.mesh, offset: [x - it.b[0], y - it.b[1], 0], kind: it.kind });
    x += it.w + GAP; rowH = Math.max(rowH, it.h); width = Math.max(width, x - GAP);
  }
  const height = loose.length ? y + rowH : top - GAP;
  // Centre on the bed's middle (the origin)
  items.forEach(it => { it.offset[0] -= width / 2; it.offset[1] -= height / 2; });
  // names in the OBJ: <set>-<n>-<piece>
  items.forEach((it, i) => { it.mesh = { ...it.mesh, id: `${set.id}-${String(i + 1).padStart(2, '0')}-${it.mesh.id}` }; });
  return { set, items, size: [width, height], fits: width <= BED - 2 * MARGIN && height <= BED - 2 * MARGIN };
}
