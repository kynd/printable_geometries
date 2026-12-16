# Printable Shapes

3D-printable solids and landscape blocks, previewed in the browser, downloadable as OBJ. Static site, no build step.

Live site: https://kynd.github.io/printable_shapes/

## Demos

- **Platonic and Archimedean solids** (`demos/platonic-archimedean/`) — the 5 Platonic and 13 Archimedean solids,
  each fitted inside a 25 mm diameter sphere, with a 2 mm diameter × 2 mm deep hole centred on every face.
  All solids rest on their largest face at z = 0 and can be downloaded one by one or as a single plate (6 × 3 grid, 30 mm pitch).

- **Landscape Blocks → Base Shape** (`landscape-blocks/base-shape/`, demo `demos/base-shape/`) — a 7 mm thick pentagonal tile
  with all five edges 25 mm and angles 131.4°, 90°, 114.3°, 114.3°, 90° (an equilateral Cairo tiling pentagon);
  the demo previews a 16-tile patch. A second demo (`demos/base-shape-tiling/`) draws the tiling from above, black lines on white.
  A third demo (`demos/base-shape-sloped/`) gives it a curved top
  (edges rise to their midpoints, the surface rises to the centre, zero slope at both ends of each curve; one smooth
  height field with zero slope across every edge, so tiles join smoothly) with sliders and OBJ export.
  A fourth demo (`demos/base-shape-plate/`) exports a print plate: 8 blocks as two tiling clusters with a set gap, interlocked (or side by side),
  optionally hollow underneath (45° support-free cavity with a central pillar; about a third less material).
  With `?set=pair` (or the menu) it exports a test pair instead: two neighbouring blocks, joining sides facing each other.

- **Alignment pins** (`demos/base-shape-pins/`, top view `demos/base-shape-pins-top/`, on the Base Shape page) — on every
  side, at the bottom, a ⌀2.4 mm pin (2 mm + dome) just right of the midpoint, touching a socket
  just left of it that is 0.2 mm larger all round (slip fit for FDM, e.g. Bambu Lab P2S). The socket has a round top
  with 0.2 mm headroom; only a 2.4 mm cap of it is steeper than 45°, a span printed as a bridge, so no supports
  (also available: round with a flat ceiling, or a 45° cone). Neighbours see a shared side the other way round, so pins meet sockets. Used by default on the print plate and the terrains (`js/pins.js`).

- **Flat hexagon** (`demos/flat-hexagon/`, on the Base Shape page) — a flat regular hexagon, 25 mm sides × 5 mm by default, with the same ⌀2.4 mm alignment pins and sockets.
- **Landscape Blocks → terrains** (`landscape-blocks/{plane,bowl,waves,rounded-peak,crater-peak,pointed-peak}/`, one shared demo `demos/terrain/?kind=plane|lake|dune|hill|volcano|mountain` — the code keeps the original names) —
  terrain tiles on both pentagons that keep the sloped Base Shape's edges exactly (same heights, zero slope across every edge),
  so any terrain tile joins any other. The terrain is added inside, faded in from the edges, and shaped with seeded noise
  (`New shape` draws new noise). All can be hollow underneath, as on the print plate.
  - **Plane** — the base surface with three ⌀2.8 mm × 4 mm sockets spread 16 mm apart and 8 mm from the edge, so parts up to ⌀15 mm never touch.
  - **Bowl** (lake) — a smooth bowl with a softly uneven shore, plus a separate water insert: flat on top at the water level, the basin's
    shape underneath (0.3 mm clearance), downloaded upside down to print flat side down.
  - **Waves** (dune) — a few long, smooth skewed waves that read as dunes or sea.
  - **Rounded Peak** (hill) — a rounded rise with one socket on top.
  - **Crater Peak** (volcano) — a cone (between the rounded and pointed peaks in height) with low-frequency gullies, a crater, and a socket in it for a smoke part
    (tall or short, the same shapes as the round trees, shown glowing; `demos/terrain-parts/?set=smoke`).
  - **Pointed Peak** (mountain) — a big low-poly peak: pyramids of flat faces meeting in sharp ridges, ridged noise on the lower slopes, and a curved foot at the edges.
- **Print Sets** (`landscape-blocks/print-sets/`, demo `demos/print-set/?set=green|green-2|yellow|blue|white|red`) — one plate per filament colour for the 256 × 256 mm P2S bed: green (planes, hills, basins, round and conic trees, grass), green 2 (planes, hills, volcanoes, trees, grass), yellow (planes, hills, dunes, round and conic trees, grass), blue (waves, plain bases and the basins' water inserts), white (planes, waves, mountains, snowy round and conic trees that double as smoke, rocks), red (volcanoes, hills, a dune, a lake, round and conic trees, rocks). Laid out in `js/print-sets.js`.
  - `?example` shows the sockets planted with parts, or the lake filled with water.
- **Options** (`landscape-blocks/options/`, demo `demos/terrain-parts/`) — the parts that plug into the sockets, and examples of them on a plane, a rounded peak and a crater peak: round trees (a big round head on a stem, lumpier towards the bottom), pines (tall and short), grass and rocks
  (small and large) on ⌀2.4 mm × 3.5 mm pegs for the ⌀2.8 mm sockets (the same sizes as the alignment pins and their sockets), printed peg-down; optionally limited to 45° overhangs.

OBJ files are in millimetres, +Z up; every mesh is closed and manifold.

## Layout

```
index.html                 home page
landscape-blocks/<name>/    Landscape Blocks pages (base-shape, plane, bowl, waves, rounded-peak, crater-peak, pointed-peak, options, print-sets)
demos/<name>/              self-contained demo (index.html + main.js), embedded via iframe
js/polyhedra.js            vertex sets, convex-hull faces, orientation for printing
js/printable.js            hole carving, plate layout, OBJ export
js/landscape.js            landscape blocks: base shape, prism extrusion, Cairo tiling patch, sloped top, hollow underside
js/terrain.js              terrain tiles (plane, lake + water, dune, hill, volcano, mountain) on the sloped base
js/parts.js                pegged parts for the terrain sockets
js/noise.js                seeded Perlin noise, fractal and ridged sums
js/pins.js                 alignment pins and sockets on the block sides (walls, bottom, cavity)
js/demo-common.js          shared scene / slider / download helpers for the terrain demos
js/vendor/                 Delaunator (ISC) and robust-predicates (Unlicense), used to mesh the terrain tops
js/site.js                 shared topbar + collapsible sidebar navigation (edit NAV here)
styles/                    page.css (page layout), demo-ui.css (demo controls)
tools/check.mjs            mesh validation (manifold, face counts, wall thickness)
```

## Run locally

```bash
npm run dev      # serves on http://localhost:4321
npm run check    # validates all meshes
```

Any static server works (e.g. `python3 -m http.server`). Opening `index.html` from the file system will not work because of ES modules.

## Deploy

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.

## Licence

[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): free to share and adapt, with attribution, for non-commercial use, under the same licence. See `LICENSE`. The files in `js/vendor/` keep their own licences.
