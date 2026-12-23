# `dock2d` — Web Stack Research Report

> Source: research agent run 2026-05-24.
> A 2D protein–ligand interaction diagram viewer in the browser. Target
> output: Maestro/Rowan-style — ligand 2D drawing surrounded by residue
> glyphs and contact lines. Below is a survey of viable libraries,
> followed by a recommended v0 stack.

---

## 1. 2D ligand depiction in the browser

| Library | npm | License | Output | Pre-computed 2D coords? | Weight |
|---|---|---|---|---|---|
| **RDKit-JS** | `@rdkit/rdkit` | BSD-3-Clause | SVG + Canvas | Yes (mol block) or compute from SMILES | ~4.8 MB unpacked, ~1.4 MB gz WASM |
| **OpenChemLib JS** | `openchemlib` | BSD-3-Clause | SVG + Canvas | Yes (IDCode/MOL); auto-layout from SMILES | Core ~700 kB, "minimal" ~half |
| **SmilesDrawer** | `smiles-drawer` | MIT | Canvas (SVG optional in 2.x) | No — SMILES-only; computes its own coords | ~150 kB min |
| **ChemDoodle Web** | `chemdoodle` | Commercial (GPLv3 dual) | Canvas/WebGL | Yes | Heavy, license-encumbered |
| **Kekule.js** | `kekule` | MIT | Canvas default; SVG/VML opt | Yes | ~1 MB |
| **3Dmol.js 2D** | `3dmol` | BSD | No 2D depiction; pure 3D WebGL | N/A | Not viable |
| **PDBe ligand-env** | (web component) | Apache-2.0 | SVG, includes interactions | Yes (uses PDBe API JSON) | Higher-level — already does what we want |

**Discussion.** RDKit-JS is the obvious default for `dock2d` because it gives the *same* `Compute2DCoords` algorithm the Python backend uses. The `Compute2DCoords` step is the single biggest determinant of diagram quality, and matching the backend means a docked pose generated server-side will render identically to one drawn live. The ~1.4 MB gzipped WASM payload is acceptable for a domain-specific tool — Mol* is ~5 MB+, AlphaFold viewers similar. Lazy-load it on first use and cache via a service worker; users will tolerate one ~2 s cold start.

OpenChemLib is the right *fallback*: 10x smaller, pure JS, BSD, and ships a real 2D layout engine ([Actelion/openchemlib](https://github.com/Actelion/openchemlib)). Use it if WASM is a problem (CSP-restricted hosts, mobile).

SmilesDrawer ([reymond-group/smilesDrawer](https://github.com/reymond-group/smilesDrawer)) is small and pretty but only consumes SMILES — it discards any pose-specific 2D coords. Wrong tool for a docking viewer.

PDBe's [`ligand-env`](https://github.com/PDBeurope/ligand-env) is the only library that *already* renders a 2D ligand surrounded by interactions. It's tightly coupled to PDBe's Arpeggio JSON schema, but the JSON shape is public — worth studying as a reference implementation and possibly using directly for PDB-deposited ligands.

**Pick: RDKit-JS** for v0. The 1.4 MB hit is a one-time download for a tool whose only job is chemistry rendering; the layout-consistency win with our Python pipeline is decisive. Greg Landrum's own walkthrough — [Drawing simple protein–ligand interaction diagrams with the RDKit](https://greglandrum.github.io/rdkit-blog/posts/2025-09-26-drawing-interactions-1.html) — uses a clever trick: add a dummy atom per interacting residue, bonded with order-zero to the contact ligand atom, then call `Compute2DCoords`. The layout engine then *positions the residues for you*. This is the cheapest possible route to a Maestro-quality layout and we can do it client-side with RDKit-JS.

References: [@rdkit/rdkit on npm](https://www.npmjs.com/package/@rdkit/rdkit), [rdkit-js docs](https://rdkit.github.io/rdkit-js/), [openchemlib npm](https://www.npmjs.com/package/openchemlib/v/6.0.0), [Kekule.js](https://github.com/partridgejiang/Kekule.js).

---

## 2. PDB / mmCIF parsing in the browser

| Option | Verdict |
|---|---|
| **Mol\* (`molstar`)** | Battle-tested but heavy. `mol-model-formats` is importable separately and tree-shakes reasonably, but you still pull in ~1–2 MB for parsers + dependencies. |
| **NGL parsers (`ngl`)** | Lighter than Mol\* but parsers are not cleanly separated from the viewer. Tree-shaking partial. |
| **gemmi.js (WASM)** | Bindings exist at [project-gemmi/wasm](https://github.com/project-gemmi/wasm) but no maintained npm package as of 2026. Powerful but requires hand-rolled glue. |
| **Roll our own ATOM/HETATM parser** | ~50 LOC. PDB is column-anchored ASCII. Works for >99% of what `dock2d` needs (residue id, atom name, x/y/z). Fails on mmCIF and large PDBs (>99,999 atoms) — but the *backend* can do CIF→PDB if needed. |
| **Backend Python (smol-gen-show.py)** | Reuses proven Biopython logic. Emits a contacts JSON already designed for this purpose. |

**Pick: backend Python.** `dock2d`'s value is in the *diagram*, not the parser. Reusing `smol-gen-show.py` means we ship today and stay consistent with whatever interaction cutoffs the team already validated. The cost is one HTTP roundtrip and a server dependency, but `smol6` already runs on `:8888`, so this is zero new infrastructure.

For a **future "static-hostable" mode**, port the parser+detector to TypeScript (~250 LOC total) — the rules are simple geometry. Don't do it in v0.

---

## 3. Interaction detection in the browser

There is **no maintained JS port of PLIP, Arpeggio, or LIGPLOT**. PLIP itself ([pharmai/plip](https://github.com/pharmai/plip)) is Python; its "browser" view uses JSmol for 3D, not native JS detection. Arpeggio is Python. LigPlot+ is Java.

The geometric rules are well-defined and short:
- H-bond: donor–acceptor distance ≤ 3.5 Å, D–H···A angle ≥ 120°
- Hydrophobic: carbon–carbon distance ≤ 4.0 Å (Rowan's published cutoff)
- π-stacking: ring-centroid distance 4.5–5.5 Å, plane angle <30° or ~90°
- Salt bridge: charged-atom distance ≤ 5.5 Å
- Halogen bond: X···A ≤ 4.0 Å with directional constraint

Total port: ~200–300 LOC TypeScript. **Defer to v0.5.** For v0, run detection in Python and ship JSON.

**Tradeoff:** in-browser detection enables static hosting (Pages/Netlify) and zero server costs — important if `dock2d` is ever embedded in someone else's site. Worth doing eventually. Just not v0.

References: [PLIP 2025](https://academic.oup.com/nar/article/53/W1/W463/8128215), [PLIP source](https://github.com/pharmai/plip).

---

## 4. Layout and rendering

**Ligand atom layout:** `RDKit.get_mol(molblock).get_svg()` produces the ligand. We parse the SVG and steal the atom-center coordinates from `<text>` elements, or use `get_new_coords()` for the angstrom-space positions.

**Residue glyph layout — three escalating strategies:**

1. **Landrum's dummy-atom trick** (default): add a zero-order bond from each contact atom to a fake atom representing the residue; let RDKit's `Compute2DCoords` place it. Free, deterministic, looks correct.
2. **Radial post-processing**: take RDKit's ligand layout, compute the centroid of each residue's contact atoms, push each residue outward along that ray to a fixed radius, then resolve glyph overlap with simple 1D sweep along the circle.
3. **Force-directed** (only if 1+2 produce overlaps for messy ligands):
   - **D3-force**: industry standard, no overlap constraint built in.
   - **react-force-graph**: D3-force wrapper, more than we need.
   - **cola.js / WebCola** ([tgdwyer/WebCola](https://github.com/tgdwyer/WebCola)): constraint-based, `avoidOverlaps(true)` does exactly what we need, and there is a [react-cola](https://github.com/cawfree/react-cola) wrapper. Best fit if we go force-directed.
   - **dagre**: DAG layouts, irrelevant.

For typical scales (1 ligand + 5–20 residues + ~10 contact lines), strategies 1 and 2 will work without a force engine. Add cola.js only when needed.

**SVG vs Canvas vs WebGL:** at this scale (~50 elements), **SVG wins** on every axis: easy export, native React reconciliation, hit-testing for free, vector-perfect zoom, accessible to CSS, trivial to add tooltips. Canvas and WebGL only matter at thousands of elements.

---

## 5. React patterns

**Vite + React + TypeScript** — strongly preferred over Next.js for a small open-source viewer. Next.js's SSR, routing, and middleware are dead weight here; `dock2d` is a single-page viewer that should deploy to GitHub Pages as static files. Vite dev server starts in ~300 ms vs 2–8 s for Next, the build output is plain `dist/`, and React 19 is fully supported. RDKit-JS is loaded via dynamic import (the WASM init has to be browser-side anyway, so SSR would be a liability).

**Drag-to-rearrange residue glyphs:** **dnd-kit** ([clauderic/dnd-kit](https://github.com/clauderic/dnd-kit)) is the modern answer — TypeScript, accessible, framework-agnostic core, works on SVG via custom sensors. `react-draggable` is older and HTML-only. Hand-rolling pointer events on SVG `<g>` elements is also viable and ~30 LOC if dnd-kit feels heavy; we drag by listening on `pointerdown`/`pointermove` and update a position in state.

For v0 I'd hand-roll: the interaction is "drag one circle along the ring of residues," and dnd-kit's sortable/droppable mental model doesn't quite fit free-form 2D dragging. Use dnd-kit if we later add list-style residue panels.

**Export:**
- **SVG**: trivial — `new XMLSerializer().serializeToString(svgEl)` → blob download.
- **PNG**: `html-to-image` is the cleanest path (drawImage'ing serialized SVG into a canvas, then `toBlob()`). Avoids `html2canvas`'s well-known quirks.
- **PDF**: [svg2pdf.js](https://github.com/yWorks/svg2pdf.js) + `jsPDF` — produces real vector PDF (not a rasterized image), which matters for publication figures.

---

## 6. Inspiration: how existing tools render

**Rowan's `labs.rowansci.com/interaction-diagram`** — page is behind auth/JS render so I could not introspect network requests directly (WebFetch denied; the public site description in search results confirms it's part of the Rowan Labs SPA at [labs.rowansci.com](https://labs.rowansci.com/)). What is publicly visible from product copy and the [Rowan blog](https://rowansci.substack.com/) is that Rowan's frontend is a React SPA with a custom 2D diagram component; their cutoff values (3.5 Å H-bond, 4.0 Å hydrophobic, etc.) are documented in their interaction-diagram blog post. We can match the conventions without reverse-engineering the bundle.

**PDBe** — uses the [PDBe `ligand-env`](https://github.com/PDBeurope/ligand-env) web component, which renders SVG. Underlying chemistry is RDKit (server-side compute, client-side render). Interaction data comes from **Arpeggio** as JSON. The "consistent orientation across PDB entries" is achieved by canonicalising the ligand template. This is the closest open-source reference to what `dock2d` should produce — worth reading the source.

**OEDepict (OpenEye)** — closed source, but the visual conventions are: ligand atom labels in colored bubbles (CPK), bond stereo wedges, residue tags as labeled rounded rectangles with one-letter code + number, dashed line styles per interaction type (green = H-bond, magenta = π-stack, grey = hydrophobic, dashed = polar contact).

**Maestro** — visual conventions to copy: (a) residues as colored disks with three-letter code + number; (b) contact lines styled per interaction (solid arrow for H-bond donor, dashed for π, etc.); (c) solvent-exposure halo behind ligand atoms; (d) ligand kept in canonical pose (largest ring horizontal). Skip the halo for v0.

References: [PDBe ligand-env GitHub](https://github.com/PDBeurope/ligand-env), [PDBe ligand pages overview](https://www.ebi.ac.uk/pdbe/news/pdbe-team-introduces-novel-ligand-pages-revamped-pdbechem-service), [PandaMap (similar OSS effort)](https://github.com/pritampanda15/PandaMap), [LeView paper](https://jcheminf.biomedcentral.com/articles/10.1186/1758-2946-5-40).

---

## 7. Recommended stack for `dock2d` v0

```
Frontend:             Vite + React 19 + TypeScript
2D ligand depiction:  RDKit-JS (@rdkit/rdkit), lazy-loaded WASM
Layout strategy:      Landrum dummy-atom trick → Compute2DCoords
                      (fallback: radial post-process + cola.js if overlap)
PDB parsing:          Backend Python (reuse smol-gen-show.py) → JSON
Interaction detect:   Backend Python (reuse smol-gen-show.py) → same JSON
Rendering:            SVG with custom React components
Drag-to-rearrange:    Hand-rolled pointer events on SVG <g>
                      (upgrade to dnd-kit when we add list panels)
Export:               SVG native; PNG via html-to-image; PDF via svg2pdf.js
Deploy:               Static frontend on GitHub Pages
                      Backend on smol6's existing :8888 (or tiny Flask)
```

**Justifications:**

- **Vite over Next.js**: zero SSR value here; dev server is an order of magnitude faster; build output is GH-Pages-ready static. Next.js would force us into a Node host for no gain.
- **RDKit-JS over OpenChemLib**: layout consistency with the Python backend is the single most important quality lever for a docking diagram; matching `Compute2DCoords` byte-for-byte means no surprises. Accept the 1.4 MB gz WASM cost.
- **Landrum dummy-atom trick**: leverages a layout engine we already have for free; ~10 lines of code. No need for a force engine on day one.
- **Backend Python for parsing + detection**: we already have validated code in `smol-gen-show.py`. Re-implementing in TS is a v0.5 project, not a v0 blocker. Keeps cutoffs identical between batch CLI output and the live viewer.
- **SVG rendering with React**: at this scale (<100 elements) React-managed SVG is the simplest, most exportable, most accessible option. Canvas would be premature optimization.
- **Hand-rolled drag**: free-form 2D dragging of a few circles doesn't justify a dependency. Add dnd-kit if/when we add sortable side panels.
- **Export path**: SVG is the source of truth — PNG via canvg/html-to-image and PDF via svg2pdf.js are both ~10 lines of glue. svg2pdf gives vector PDFs, which is what reviewers want.
- **Deploy**: static SPA on `dock2d.github.io`, backend at `smol6:8888/api/contacts`. CORS-enable the endpoint. When `dock2d` v0.5 ports detection to TS, the backend dependency disappears and the whole thing becomes static-hostable.

---

## Sources

- [@rdkit/rdkit on npm](https://www.npmjs.com/package/@rdkit/rdkit)
- [rdkit-js GitHub](https://github.com/rdkit/rdkit-js) and [rdkit-js docs](https://rdkit.github.io/rdkit-js/)
- [MinimalLib README](https://github.com/rdkit/rdkit/blob/master/Code/MinimalLib/README.md)
- [Drawing protein–ligand interaction diagrams with RDKit (Landrum, 2025)](https://greglandrum.github.io/rdkit-blog/posts/2025-09-26-drawing-interactions-1.html)
- [openchemlib on npm](https://www.npmjs.com/package/openchemlib/v/6.0.0), [Actelion/openchemlib GitHub](https://github.com/Actelion/openchemlib)
- [smiles-drawer on npm](https://www.npmjs.com/package/smiles-drawer), [reymond-group/smilesDrawer](https://github.com/reymond-group/smilesDrawer)
- [Kekule.js GitHub](https://github.com/partridgejiang/Kekule.js), [kekule on npm](https://www.npmjs.com/package/kekule)
- [molstar on npm](https://www.npmjs.com/package/molstar), [molstar GitHub](https://github.com/molstar/molstar)
- [ngl on npm](https://www.npmjs.com/package/ngl)
- [gemmi WASM bindings](https://github.com/project-gemmi/wasm), [GEMMI tools in WebAssembly](https://project-gemmi.github.io/wasm/)
- [PLIP GitHub (pharmai/plip)](https://github.com/pharmai/plip), [PLIP 2025 paper (NAR)](https://academic.oup.com/nar/article/53/W1/W463/8128215)
- [PDBe ligand-env GitHub](https://github.com/PDBeurope/ligand-env), [PDBe ligand pages overview](https://www.ebi.ac.uk/pdbe/news/pdbe-team-introduces-novel-ligand-pages-revamped-pdbechem-service)
- [LeView paper](https://jcheminf.biomedcentral.com/articles/10.1186/1758-2946-5-40), [LigPlot+](https://www.ebi.ac.uk/thornton-srv/software/LigPlus/)
- [WebCola](https://github.com/tgdwyer/WebCola), [react-cola](https://github.com/cawfree/react-cola)
- [dnd-kit GitHub](https://github.com/clauderic/dnd-kit), [dnd-kit docs](https://docs.dndkit.com/)
- [svg2pdf.js GitHub](https://github.com/yWorks/svg2pdf.js/)
- [3Dmol.js GitHub](https://github.com/3dmol/3Dmol.js) (confirmed: no 2D mode)
- [Rowan Labs](https://labs.rowansci.com/), [Rowan blog](https://rowansci.substack.com/)
- [Vite vs Next.js 2026 comparison](https://dev.to/shadcndeck_dev/nextjs-vs-vite-choosing-the-right-tool-in-2026-38hp)
- [PandaMap (similar OSS effort)](https://github.com/pritampanda15/PandaMap)
