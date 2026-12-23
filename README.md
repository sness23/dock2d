# dock2d

A 2D protein–ligand interaction diagram, in the browser.

> Status: **v0 functional** (2026-05-27). Frontend + backend both build
> and pass end-to-end smoke tests on 1CBS / 1STP / 4DFR / 1HSG.
> Visual rendering not verified by the author in this session (no
> browser available); see [verification](#verification) for what was
> and wasn't checked.

## Quick start

Two processes — backend (Python) and frontend (Vite).

### Backend

```bash
cd server
pip install biopython rdkit  # one-time
python3 dock2d_server.py --port 8765
# → listening on http://127.0.0.1:8765
# → cache: ~/.cache/dock2d
```

Smoke-test it:

```bash
curl -sf 'http://127.0.0.1:8765/healthz'
curl -sf 'http://127.0.0.1:8765/api/contacts?pdb=1cbs' | python3 -m json.tool | head
```

### Frontend

```bash
npm install   # one-time
npm run dev
# → http://localhost:5173/ (or 5174 if 5173 is occupied)
```

Open the URL in a browser. The default view is a hardcoded fixture
(1CBS / retinoic acid) so RDKit-JS, the layout engine, and the SVG
render work without the backend. Type a PDB id (`1stp`, `4dfr`,
`1hsg`, anything) in the input and hit `Load` to drive the backend.

### Production build

```bash
npm run build      # outputs dist/ (static — drop on any web host)
npm run preview    # serves dist/ on http://localhost:4173
```

## What it does

- Fetches a PDB from RCSB on demand (server-side; cached at
  `~/.cache/dock2d`).
- Detects non-covalent contacts using v0 cutoffs (research/03-algorithms.md):
  H-bond ≤ 3.5 Å, hydrophobic ≤ 4.0 Å, salt bridge ≤ 5.5 Å, π-stack
  ≤ 5.5 Å + plane angle ≤ 30°, generic vdW fallback.
- Classifies into Rowan's vocabulary: `hbond`, `polar_contact`,
  `salt_bridge`, `pi_stack`, `pi_cation`, `hydrophobic`, `halogen`,
  `metal`, `vdw`.
- Builds an RDKit MOL block for the ligand from the PDB HETATM/CONECT
  records.
- Lays out a 2D diagram via the [Landrum dummy-atom trick](https://greglandrum.github.io/rdkit-blog/posts/2025-09-26-drawing-interactions-1.html):
  inject one dummy atom per contacting residue, call
  `Compute2DCoords`, RDKit places the dummies around the ligand for
  free.
- Renders to SVG with a Maestro-style palette (acidic red / basic
  blue / polar cyan / hydrophobic green / glycine off-white).
- Lets the user drag residues to clean up the layout; positions
  persist in `localStorage` per `(pdb_id, ligand_resname)`.
- Switches between poses (multi-model PDBs / docking ensembles).
- Exports SVG and PNG.
- Auto-flips to dark mode via `prefers-color-scheme`.

## Architecture

```
                          ┌─────────────────────────┐
   Browser                │  dock2d React SPA       │
   (Vite + React 19)      │  ─ RDKit-JS WASM (CDN)  │
                          │  ─ SVG renderer         │
                          │  ─ pose switcher / drag │
                          │  ─ export SVG / PNG     │
                          └───────────┬─────────────┘
                                      │ /api/contacts?pdb=X
                                      │ (Vite proxy → :8765)
                                      ▼
                          ┌─────────────────────────┐
   Backend                │  dock2d_server.py       │
   (stdlib HTTP +         │  ─ Biopython parser     │
    biopython + rdkit)    │  ─ contact detector     │
                          │  ─ RDKit MOL block      │
                          │  ─ JSON response        │
                          └───────────┬─────────────┘
                                      │ first miss
                                      ▼
                          ┌─────────────────────────┐
                          │  ~/.cache/dock2d/       │
                          │   {pdbid}.pdb           │
                          └─────────────────────────┘
```

## File tree

```
dock2d/
├── README.md                          this file
├── package.json                       Vite + React 19 + RDKit-JS pin
├── tsconfig.json, vite.config.ts
├── index.html
├── src/
│   ├── main.tsx, App.tsx, styles.css
│   ├── types.ts                       JSON schema (mirror of backend dataclasses)
│   ├── components/
│   │   ├── Diagram.tsx                SVG root + drag + export
│   │   ├── Ligand bonds/atoms         drawn inline in Diagram.tsx
│   │   ├── Residue.tsx                colored disk glyph
│   │   ├── ContactLine.tsx            interaction line + hover tooltip
│   │   ├── PoseSwitcher.tsx
│   │   └── PocketOutline.tsx          convex hull + Catmull-Rom smooth
│   ├── lib/
│   │   ├── rdkit.ts                   lazy WASM loader
│   │   ├── layout.ts                  Landrum dummy-atom trick
│   │   ├── colors.ts                  Maestro palette + interaction styles
│   │   └── api.ts                     fetch /api/contacts
│   └── fixtures/1cbs.ts               hardcoded REA / 1CBS demo data
├── server/
│   ├── dock2d_server.py               single-file stdlib HTTP + Biopython + RDKit
│   └── README.md
├── research/                          prior-art survey, design rationale
│   ├── 01-history.md                  LIGPLOT 1995 → Rowan 2026
│   ├── 02-web-stack.md                why RDKit-JS, why Vite, why SVG
│   ├── 03-algorithms.md               geometric cutoffs cheat sheet
│   ├── 04-visual-conventions.md       colors, line styles, glyphs
│   └── 05-scope-v0.md                 schema + milestone plan
└── notes/                             scratch space
```

## Verification

What was checked in the v0 build session (2026-05-25 → 2026-05-27):

- ✅ TypeScript clean (`npx tsc --noEmit`).
- ✅ Production build succeeds: 215 KB JS, 4 KB CSS, 67 KB gzipped.
- ✅ Backend `/healthz` returns `{"ok": true}`.
- ✅ Backend `/api/contacts?pdb=X` returns valid `ContactsResponse`
  JSON on **1CBS, 1STP, 4DFR, 1HSG** (across rapidly different
  ligand styles: retinoic acid, biotin, methotrexate, HIV protease
  inhibitor MK1). Contact counts: 22 / 18 / 22 / 32.
- ✅ Vite dev server proxy `/api/*` → `127.0.0.1:8765` works.
- ✅ Backend correctly classifies into Rowan's vocabulary across all
  five non-vdW classes (`salt_bridge`, `polar_contact`, `pi_stack`,
  `hydrophobic`) plus the catch-all `vdw`.

What was **not** checked (no browser available):

- ⚠️ Visual rendering of the SVG diagram.
- ⚠️ Drag-to-rearrange interaction.
- ⚠️ Hover tooltips.
- ⚠️ SVG / PNG export round-trip.
- ⚠️ Whether RDKit-JS's Compute2DCoords on the Landrum-augmented MOL
  block produces aesthetically acceptable layouts on real PDBs.

Open in a browser and iterate.

## Related

- `~/data/vaults/docs/ANALYSIS-rowan-pli-display-2026-05.md` — the
  Rowan post that triggered this build.
- `~/data/vaults/docs/ARCH-smol6.md` — the 3D companion (Mol\* viewer
  with ChimeraX-style console). Shares cutoff vocabulary with `dock2d`.
- `~/github/sness23/smol6/scripts/smol-gen-show.py` — the ancestor of
  `server/dock2d_server.py`.

## License

MIT (see [05-scope-v0.md §1](research/05-scope-v0.md)).
