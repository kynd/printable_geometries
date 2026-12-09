# Printable geometries

3D shapes rendered in the browser and downloadable as OBJ for 3D printing.
Plain static site — no build step. A companion to [Geom](https://github.com/kynd/geom).

## Demos

- **Platonic and Archimedean solids** (`demos/platonic-archimedean/`) — the 5 Platonic and 13 Archimedean solids,
  each fitted inside a 25 mm diameter sphere, with a 2 mm diameter × 2 mm deep hole centred on every face.
  All solids rest on their largest face at z = 0 and can be downloaded one by one or as a single plate (6 × 3 grid, 30 mm pitch).

OBJ files are in millimetres, +Z up; every mesh is closed and manifold.

## Layout

```
index.html                 page
demos/<name>/              self-contained demo (index.html + main.js), embedded via iframe
js/polyhedra.js            vertex sets, convex-hull faces, orientation for printing
js/printable.js            hole carving, plate layout, OBJ export
styles/                    page.css, demo-ui.css (from Geom)
tools/check.mjs            mesh validation (manifold, face counts, wall thickness)
```

## Run locally

```bash
npm run dev      # serves on http://localhost:4321
npm run check    # validates all meshes
```

Any static server works (e.g. `python3 -m http.server`). Opening `index.html` from the file system will not work because of ES modules.

## Deploy

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml` (set Pages source to "GitHub Actions").
