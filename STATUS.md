# STATUS — dock2d v0

**Updated**: 2026-05-27
**Branch**: main
**State**: v0 functional, browser-rendering unverified. Read this
before any large work, mirroring `~/data/vaults/casp/meta_pose/STATUS.md`'s pattern.

## TL;DR

Both ends of the pipe build and pass smoke tests on 4 diverse PDBs.
The SVG renderer has not been seen by human eyes. **Next session:
open it in a browser, fix whatever's ugly.**

## What was built (in chronological order)

### Research (2026-05-24)

Two parallel research agents produced:
- `research/01-history.md` — LIGPLOT 1995 → Rowan 2026 survey
- `research/02-web-stack.md` — RDKit-JS + Vite + SVG stack rationale

Followed by hand-written synthesis:
- `research/03-algorithms.md` — cutoffs cheat sheet across tools
- `research/04-visual-conventions.md` — colors, line styles, glyphs
- `research/05-scope-v0.md` — JSON schema, milestone plan

Key finding driving the implementation: **Greg Landrum's dummy-atom
trick** (RDKit blog, 2025-09-26). Add one dummy atom per contacting
residue, bonded order-zero to the contact ligand atom, then call
`Compute2DCoords`. RDKit's layout engine places the dummies around
the ligand for free. ~10 lines of code instead of a force-directed
solver or PoseView's combinatorial layout.

### Build (2026-05-25 → 2026-05-27)

Hit M1–M4 from `research/05-scope-v0.md` §8. M5 (GH Pages deploy) is
a user action, not done.

| Milestone | What | Status |
|---|---|---|
| M1 | Vite + React 19 + TS scaffold, RDKit-JS WASM lazy loader, hardcoded SMILES render | ✅ |
| M2 | Landrum dummy-atom layout in TS, hardcoded multi-pose fixture (1CBS / REA), pose switcher | ✅ |
| M3 | Backend `server/dock2d_server.py` adapting `smol-gen-show.py`, RDKit MOL block generation, `/api/contacts` HTTP endpoint, Vite proxy | ✅ |
| M4 | Drag-residue with localStorage, hover tooltips via `<title>`, SVG + PNG export, convex-hull pocket outline, dark mode via `prefers-color-scheme` | ✅ |
| M5 | GH Pages deploy + screenshot in README | ⏳ user |

### Code size

```
src/        20 files,  ~1,400 lines TS/TSX
server/      1 file,    ~420 lines Python
research/    6 files,    ~990 lines markdown
README.md, STATUS.md     ~250 lines
```

Production build: 215 KB JS, 4 KB CSS, 67 KB gzipped.

## What's verified

- TypeScript clean (`npx tsc --noEmit`).
- `npm run build` succeeds.
- Backend `/healthz` returns `{"ok": true, "version": "0.1.0"}`.
- Backend `/api/contacts?pdb=X` returns valid `ContactsResponse`
  JSON on **1CBS** (REA, 22 contacts), **1STP** (BTN, 18), **4DFR**
  (MTX, 22), **1HSG** (MK1, 32). Each result has a non-null
  `mol_block` and a sensible class distribution across
  `salt_bridge` / `polar_contact` / `pi_stack` / `hydrophobic` /
  `vdw`.
- Vite dev server proxy `/api/*` → `127.0.0.1:8765` works.
- RDKit Python `MolToPDBBlock → MolToSmiles → AllChem.Compute2DCoords
  → MolToMolBlock` round-trips on real PDB HETATM blocks.

## What's NOT verified

- **Visual rendering of the SVG.** The whole frontend was written
  without a browser. The first action of the next session should be
  `npm run dev` and open it.
- The Landrum dummy-atom trick may produce ugly layouts on
  larger / more flexible ligands (MK1 in 1HSG with 32 contacts is
  the obvious stress test).
- Drag-to-rearrange interaction.
- Hover tooltips (currently SVG `<title>`; may want a richer custom
  tooltip).
- SVG / PNG export round-trip (CSS variables in inline styles may
  not survive XMLSerializer cleanly — likely needs inline color
  values for export).
- Dark-mode handoff in PNG export (the export reads the live CSS
  variable; should test light + dark).

## Open issues

1. **RDKit's PDB→SMILES is wrong for retinoic acid.** The CONECT
   records in 1CBS are incomplete; RDKit infers bond orders poorly
   and produces an aliphatic SMILES (`CC(CCCC(C)CC(O)O)…`) instead
   of the correct polyene. The MOL block geometry is fine because
   it's anchored to PDB coords, but downstream tools using the SMILES
   string would be misled. Fix options: (a) look up CCD entry by
   resname and use its canonical SMILES; (b) accept and document
   the limitation.
2. **Atom index alignment.** Backend orders ligand atoms by PDB
   HETATM line order; frontend gets the same order via the MOL block.
   This works **only if** the HETATM block has no H atoms (we strip
   them) and no atom reordering during RDKit sanitize. Not yet
   tested on a ligand that triggers reordering — watch for
   off-by-one bugs in `ligand_atom_idx`.
3. **No `pi_cation`, `halogen`, `metal` detection in backend yet.**
   Frontend has styles for them (`colors.ts`) and types in
   `types.ts`, but the detector skips them. Add when needed.
4. **`pi_stack` plane-angle check uses a rough best-fit normal**
   from three atoms (centroid + two ring atoms). Should use
   true least-squares plane fit if anyone trusts the angle value.

## Next session: opening playbook

```bash
cd ~/github/sness23/dock2d

# T1: backend
cd server && python3 dock2d_server.py --port 8765
# Smoke:  curl 'http://127.0.0.1:8765/api/contacts?pdb=1cbs' | python3 -m json.tool | head

# T2: frontend
npm run dev
# Open http://localhost:5173/ (or 5174 if smol6 is on 5173).
# Default view is the 1CBS fixture (no backend needed).
# Type "1stp" or "4dfr" or "1hsg" to drive the backend.
```

**First three things to check**:
1. Does the fixture render at all? If not, the bug is in
   `lib/layout.ts` (the V2000 MOL block surgery) or `lib/rdkit.ts`
   (the WASM init).
2. Are residue disks placed sensibly around the ligand? If they
   stack on top of each other, the dummy-atom trick failed and we
   need fallback Option 2 (radial post-processing in
   `research/03-algorithms.md` §3).
3. Are contact lines color-coded distinctly? If H-bond and polar
   contact look identical, tweak `lib/colors.ts`.

## Roadmap

### v0.5 — once visual is dialed in

- Pure-browser interaction detection (port `detect()` from Python
  to TypeScript, ~250 LOC). Drops the backend dep; whole app
  becomes static-hostable.
- mmCIF support (currently PDB-only).
- `pi_cation`, `halogen`, `metal` detection in the backend.
- Pocket outline colored by electrostatic character (red − /
  blue + / gray neutral) using residue-type → charge mapping.
- Solvent-exposure halo behind ligand atoms.
- Vector PDF export via svg2pdf.js (for publication figures).

### v1 — bigger swings

- Multi-pose ensemble overlay in a single diagram.
- Series-consistent residue placement across a ligand series
  (MOE/LigPlot+ 2011's contribution).
- Editable mode (PoseEdit-style: drag residues, add/remove
  contacts, save back to JSON).
- Embed mode: a `<dock2d />` web component consumable by
  plinderp / doi.bio per-PDB pages.

## Cross-references

- `~/data/vaults/docs/ARCH-dock2d.md` — formal architecture doc in
  the docs vault.
- `~/data/vaults/docs/ANALYSIS-rowan-pli-display-2026-05.md` — the
  trigger; Rowan's blog post writeup.
- `~/github/sness23/smol6/scripts/smol-gen-show.py` — ancestor of
  `server/dock2d_server.py`. Both share cutoff vocabulary.
- Greg Landrum's recipe:
  <https://greglandrum.github.io/rdkit-blog/posts/2025-09-26-drawing-interactions-1.html>
