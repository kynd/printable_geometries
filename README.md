# Printable geometries

3D shapes rendered in the browser and downloadable as OBJ for 3D printing.
Plain static site — no build step.

Live site: https://kynd.github.io/printable_geometries/

## Demos

- **Platonic and Archimedean solids** (`demos/platonic-archimedean/`) — the 5 Platonic and 13 Archimedean solids,
  each fitted inside a 25 mm diameter sphere, with a 2 mm diameter × 2 mm deep hole centred on every face.
  All solids rest on their largest face at z = 0 and can be downloaded one by one or as a single plate (6 × 3 grid, 30 mm pitch).

- **Landscape Blocks → Base** (`landscape-blocks/base/`, demo `demos/landscape-base/`) — an 8 mm thick pentagonal tile
  (angles 120°, 90°, 120°, 120°, 90°; four 25 mm edges and one 18.30 mm edge), i.e. the Cairo tiling pentagon, with a tiling preview.

OBJ files are in millimetres, +Z up; every mesh is closed and manifold.

## Layout

```
index.html                 home page
landscape-blocks/base/     Base page
demos/<name>/              self-contained demo (index.html + main.js), embedded via iframe
js/polyhedra.js            vertex sets, convex-hull faces, orientation for printing
js/printable.js            hole carving, plate layout, OBJ export
js/landscape.js            landscape blocks: pentagon base, prism extrusion, Cairo tiling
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
