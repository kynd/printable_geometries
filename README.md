# Printable geometries

3D shapes rendered in the browser and downloadable as OBJ for 3D printing.
Plain static site — no build step.

Live site: https://kynd.github.io/printable_geometries/

## Demos

- **Platonic and Archimedean solids** (`demos/platonic-archimedean/`) — the 5 Platonic and 13 Archimedean solids,
  each fitted inside a 25 mm diameter sphere, with a 2 mm diameter × 2 mm deep hole centred on every face.
  All solids rest on their largest face at z = 0 and can be downloaded one by one or as a single plate (6 × 3 grid, 30 mm pitch).

- **Landscape Blocks → Base Shape** (`landscape-blocks/base-shape/`, demo `demos/base-shape/`) — a 7 mm thick pentagonal tile:
  from a 120° point go 25 mm down each side, turn 90°, go 25 mm, join the ends (18.30 mm). It is the Cairo tiling pentagon;
  the demo previews a 16-tile patch. A second demo (`demos/base-shape-tiling/`) draws the tiling from above, black lines on white.
  Both demos take `?variant=equilateral` for the equilateral version (all edges 25 mm; angles 131.4°, 90°, 114.3°, 114.3°, 90°),
  shown as a second pair of demos on the same page. A third demo (`demos/base-shape-sloped/`) gives both pentagons a curved top
  (edges rise to their midpoints, the surface rises to the centre, zero slope at both ends of each curve; one smooth
  height field with zero slope across every edge, so tiles join smoothly) with sliders and OBJ export.
  A fourth demo (`demos/base-shape-plate/`) exports a print plate: 4 of each pentagon nested as tiling clusters with a set gap, the two clusters interlocked (or side by side),
  optionally hollow underneath (45° support-free cavity with a central pillar; about a third less material).

OBJ files are in millimetres, +Z up; every mesh is closed and manifold.

## Layout

```
index.html                 home page
landscape-blocks/base-shape/  Base Shape page
demos/<name>/              self-contained demo (index.html + main.js), embedded via iframe
js/polyhedra.js            vertex sets, convex-hull faces, orientation for printing
js/printable.js            hole carving, plate layout, OBJ export
js/landscape.js            landscape blocks: base shape, prism extrusion, Cairo tiling patch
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
