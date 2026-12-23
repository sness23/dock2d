# `dock2d` v0 scope

What the first shippable version of `dock2d` actually is. Anything not
in this doc is **out of scope for v0** — note it in [99-backlog.md](99-backlog.md)
if it should land later.

## 1. One-sentence definition

> An open-source, MIT-licensed React + RDKit-JS web app that produces a
> Maestro-style 2D protein–ligand interaction diagram from a PDB file
> and a ligand selection, fully in the browser (with a Python backend
> for the geometric detection in v0; pure-browser in v0.5).

## 2. Target user

A docking practitioner (us, our `smol6`/`smol-present` users, anyone
running `meta_pose`) who wants a clean, slide-ready 2D summary of a
single protein–ligand pose. Specifically:

- Drop a PDB or paste a PDB id → diagram in < 5 s.
- Switch between poses (multi-model PDBs / Boltz/Chai ensembles).
- Drag residues to clean up the auto-layout.
- Export to SVG / PNG / PDF for slides and papers.

Not the target user (in v0): people doing virtual screening at scale
(use ProLIF fingerprints), people doing protein–protein interfaces
(use DIMPLOT/PLIP), people who need editable chemistry (use PoseEdit).

## 3. Functional requirements

| # | Requirement | v0 | v0.5 | later |
|---|---|---|---|---|
| F1 | Load PDB by id (fetch from RCSB) | ✅ | | |
| F2 | Load PDB by file upload | ✅ | | |
| F3 | Load mmCIF | | ✅ | |
| F4 | Auto-detect ligand (largest non-water HET) | ✅ | | |
| F5 | Manual ligand selection from a list | ✅ | | |
| F6 | Detect H-bonds, salt bridges, hydrophobic, π-stack | ✅ (backend) | | |
| F7 | Detect halogen, metal, π-cation, polar contact | | ✅ | |
| F8 | RDKit-JS ligand 2D depiction | ✅ | | |
| F9 | Landrum dummy-atom residue placement | ✅ | | |
| F10 | Drag residues to rearrange + persist in localStorage | ✅ | | |
| F11 | Reset layout button | ✅ | | |
| F12 | Pose switcher for multi-pose input | ✅ | | |
| F13 | Hover tooltip with distance / angle / class | ✅ | | |
| F14 | Pocket outline (uniform gray) | ✅ | | |
| F15 | Pocket outline colored by electrostatic | | ✅ | |
| F16 | Solvent-exposure halo | | ✅ | |
| F17 | Export SVG | ✅ | | |
| F18 | Export PNG | ✅ | | |
| F19 | Export PDF (vector) | | ✅ | |
| F20 | Dark mode (prefers-color-scheme) | ✅ | | |
| F21 | Pure-browser detection (drop backend dep) | | ✅ | |
| F22 | Multi-pose ensemble overlay (one diagram, all poses) | | | ✅ |
| F23 | Series-consistent residue placement across complexes | | | ✅ |

## 4. Non-functional requirements

- **First contentful paint** ≤ 1 s (Vite static SPA).
- **Time to diagram** ≤ 5 s on a typical 200-residue PDB once user has
  triggered a fetch (RCSB roundtrip + backend detection + render).
- **WASM cold start** ≤ 2 s for RDKit-JS init, then cached.
- **Repo size** ≤ 50 MB including built assets. (RDKit-JS WASM is the
  only large blob; everything else is < 5 MB.)
- **Browser support**: Chrome 100+, Firefox 100+, Safari 16+. No IE.
- **Mobile**: usable on tablet portrait; phone portrait is not a v0
  priority.

## 5. Architecture

```
                        ┌──────────────────────────┐
   Browser              │  dock2d React SPA        │
   (Vite + React 19)    │  ─ RDKit-JS WASM (lazy)  │
                        │  ─ SVG renderer          │
                        │  ─ pose switcher / drag  │
                        │  ─ export (SVG/PNG/PDF)  │
                        └──────────┬───────────────┘
                                   │ HTTP GET
                                   │ /api/contacts?pdb=1cbs&ligand=REA
                                   ▼
                        ┌──────────────────────────┐
   Backend              │  Python service          │
   (smol6's :8888 or    │  ─ Biopython parser      │
   dedicated Flask)     │  ─ contact detector      │
                        │    (smol-gen-show.py)    │
                        │  ─ JSON response         │
                        └──────────┬───────────────┘
                                   │ RCSB fetch (cached)
                                   ▼
                        ┌──────────────────────────┐
                        │  ~/.cache/dock2d/        │
                        │   {pdbid}.pdb            │
                        │   {pdbid}__{lig}.json    │
                        └──────────────────────────┘
```

## 6. JSON schema (backend → frontend)

```json
{
  "pdb_id": "1cbs",
  "ligand": {
    "resname": "REA",
    "chain": "A",
    "smiles": "CC1=CC(C)=CC(C)=C1...",
    "mol_block": "...\n  RDKit MOL\n..."
  },
  "poses": [
    {
      "pose_id": "model_1",
      "confidence": null,
      "contacts": [
        {
          "ligand_atom_idx": 12,
          "residue": {
            "name": "PHE",
            "seq": 15,
            "chain": "A",
            "atom": "CZ"
          },
          "kind": "hydrophobic",
          "distance": 3.91,
          "angle": null
        },
        {
          "ligand_atom_idx": 4,
          "residue": {"name":"LYS","seq":47,"chain":"A","atom":"NZ"},
          "kind": "polar_contact",
          "distance": 3.12,
          "angle": null
        }
      ],
      "neighbors": [
        {"name":"LEU","seq":19,"chain":"A","distance":4.8}
      ]
    }
  ],
  "meta": {
    "detector": "smol-gen-show.py",
    "detector_version": "0.3.0",
    "cutoffs": {
      "hbond_da": 3.5, "hbond_ha": 2.7, "hbond_angle_min": 120,
      "hydrophobic": 4.0, "salt_bridge": 5.5,
      "pi_stack": 5.5, "pi_stack_angle_max": 30,
      "halogen": 4.0, "metal": 3.0,
      "neighbor_radius": 5.0, "neighbor_max": 100
    }
  }
}
```

`kind` enum: `hbond | polar_contact | salt_bridge | pi_stack | pi_cation | hydrophobic | halogen | metal | vdw`.

`residue.atom` is the protein atom name; for π-stacking and salt
bridges this is a group identifier (`ring` / `charged`).

## 7. Repository layout

```
~/github/sness23/dock2d/
├── README.md                  # top-level overview, screenshots, quick start
├── LICENSE                    # MIT
├── package.json
├── vite.config.ts
├── tsconfig.json
├── index.html
├── public/
│   └── rdkit/                 # RDKit-JS WASM blob (served separately for caching)
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── components/
│   │   ├── LigandLoader.tsx
│   │   ├── Diagram.tsx        # the SVG root
│   │   ├── Ligand.tsx         # RDKit-JS ligand depiction
│   │   ├── Residue.tsx        # residue disk glyph
│   │   ├── ContactLine.tsx
│   │   ├── PocketOutline.tsx
│   │   ├── PoseSwitcher.tsx
│   │   └── ExportMenu.tsx
│   ├── lib/
│   │   ├── rdkit.ts           # lazy-load wrapper
│   │   ├── layout.ts          # dummy-atom trick
│   │   ├── colors.ts          # residue/interaction palette
│   │   └── api.ts             # backend client
│   └── types.ts               # mirror of JSON schema
├── server/                    # OPTIONAL: standalone Python service
│   ├── pyproject.toml
│   ├── dock2d_server/
│   │   ├── app.py             # Flask / FastAPI
│   │   ├── detect.py          # ported from smol-gen-show.py
│   │   └── cache.py
│   └── README.md
├── research/                  # this directory
│   ├── 01-history.md
│   ├── 02-web-stack.md
│   ├── 03-algorithms.md
│   ├── 04-visual-conventions.md
│   └── 05-scope-v0.md
└── notes/                     # in-progress work / spike notes
```

The `server/` directory is optional in v0 — we can use `smol6`'s
existing `:8888` endpoint with a small `/api/contacts` handler added.
Standalone server moves to v0.5 if anyone wants `dock2d` without
`smol6`.

## 8. Milestone breakdown

### M1 — render-only spike (1 day)

- Vite + React + TS scaffold.
- Lazy-load RDKit-JS, draw a hardcoded SMILES.
- Hardcoded JSON contacts → render 4 residue disks + 4 contact lines.
- Goal: see the look in a browser; iterate on visual conventions.

### M2 — Landrum layout + dynamic JSON (1 day)

- Implement dummy-atom layout in TS using RDKit-JS.
- Wire a hardcoded multi-pose JSON.
- Pose switcher works.

### M3 — backend integration (1 day)

- Adapt `smol-gen-show.py` to emit our JSON schema.
- Add `/api/contacts` handler.
- Frontend fetches by PDB id.

### M4 — UX polish (1–2 days)

- Drag residues, persist layout in localStorage.
- Hover tooltips.
- Export SVG + PNG.
- Pocket outline (uniform gray).
- Dark mode.

### M5 — ship (0.5 day)

- README with screenshots.
- GitHub Pages deploy.

**Total estimate: 4–6 working days for a v0 that we'd be willing to
demo against Rowan's web tool.**

## 9. Out of scope explicitly

- Editable chemistry (PoseEdit's killer feature). Pose is read-only.
- Interaction fingerprints / ML features. That's ProLIF's job.
- 3D viewer integration. `smol6` is the 3D viewer; `dock2d` is the 2D
  companion. Link out, don't embed.
- Protein–protein interfaces. v0 is ligand-only.
- Nucleic-acid ligands. v0 is small-molecule only.
- Virtual screening / batch mode. One pose at a time.
- Account system, save/share. Static SPA, layout in localStorage only.
