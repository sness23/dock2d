# Algorithms cheat sheet — geometric cutoffs and layout strategies

Synthesis card pulled from [01-history.md](01-history.md) and our own
`smol-gen-show.py`. Use this as the single reference when wiring the
detector.

## 1. Geometric cutoffs across tools

Distances in Å; angles in degrees. **Bold** values are what `dock2d` v0
should adopt unless reason emerges to deviate.

| Interaction | LIGPLOT / HBPLUS | PLIP (config.py) | Rowan 2026 | smol-gen-show.py (us, today) | **dock2d v0 pick** |
|---|---|---|---|---|---|
| **H-bond donor–acceptor** | ≤ 3.9 | ≤ 4.1 | ≤ 3.5 | ≤ 3.5 | **≤ 3.5** |
| **H-bond H–acceptor** | ≤ 2.5 | — | ≤ 2.7 | n/a (no H) | **≤ 2.7** (when H present) |
| **H-bond D–H–A angle** | ≥ 90 | ≥ 100 | 120–180 | n/a (no H) | **≥ 120** (when H present) |
| **Hydrophobic C–C** | n/a | ≤ 4.0 | ≤ 4.0 (C/S–hydrophobic only) | ≤ 4.0 | **≤ 4.0** |
| **Salt bridge** | n/a | ≤ 5.5 | "nearby" | ≤ 5.0 | **≤ 5.5** |
| **π-stacking centroid** | n/a | ≤ 5.5, offset ≤ 2.0, ring-plane angle ≤ 30 | not specified | ≤ 5.5, no angle | **≤ 5.5 + plane angle ≤ 30** |
| **π-cation** | n/a | ≤ 6.0 | n/a | n/a | **≤ 6.0** |
| **Halogen bond X···A** | n/a | ≤ 4.0, X angle 165 ± 30, A angle 120 ± 30 | n/a | n/a | **PLIP defaults** |
| **Metal coordination** | n/a | ≤ 3.0 | n/a | n/a | **≤ 3.0** |
| **Polar contact (N/O/S–N/O/S)** | n/a | n/a (covered by H-bond fallback) | yes, distinct class | n/a | **yes, when H-bond fails for lack of H** |
| **Generic vdW (gray label)** | n/a | n/a | yes (catch-all) | bucketed as hydrophobic | **yes, distinct class** |
| **Neighbor expansion for pocket outline** | n/a | n/a | contacts + ≤ 5.0 Å, capped 100 residues | n/a | **same as Rowan** |

**Resolution rule** when a pair could match multiple classes (e.g. a
charged H-bond donor/acceptor that is also within salt-bridge distance):

1. Salt bridge wins over H-bond when both apply (PLIP convention).
2. Specific (H-bond / salt bridge / π / halogen / metal) wins over
   generic (polar / hydrophobic / vdW).
3. Polar contact is the fallback for N/O/S pairs that *would* be
   H-bonds but lack explicit H.
4. Hydrophobic is C/S to hydrophobic side-chain atoms (Rowan's
   tightening, vs PLIP's any-C-to-any-C).
5. Anything left over with heavy-atom distance ≤ 4.5 Å is a generic
   vdW contact (gray label).

## 2. Hydrogen handling — the central honesty question

Most deposited PDBs have **no hydrogens**. This forces an architectural
choice:

| Option | Pro | Con |
|---|---|---|
| **A.** Require explicit H. Refuse to render H-bonds otherwise. | Strictest, matches Rowan. | Most user files won't have H. Tool feels broken. |
| **B.** Add H with `reduce` or RDKit `AddHs` server-side. Then apply angle check. | Best of both worlds. | Extra dep; can be slow on big proteins. |
| **C.** Skip angle check when no H. Label as "polar contact" not "H-bond". | Honest about what we know. | Loses the angle filter — false positives on linear N–N pairs etc. |

**v0 decision: A on the input side, C as the fallback.** If H present,
do the full geometric check and label as H-bond. If H absent, run the
heavy-atom distance check and label as **polar contact** (Rowan's
class). Never silently claim "H-bond" without the angle evidence.

If users complain about losing H-bond detection, add option B
(server-side H placement via `reduce` or RDKit) in v0.5.

## 3. Layout strategies — five options, ranked by effort

The 2D layout problem: ligand drawn cleanly in the center, residue
glyphs around it, contact lines without crossings.

### Option 1: Landrum dummy-atom trick (CHOSEN for v0)

From Greg Landrum's [2025-09-26 RDKit blog post](https://greglandrum.github.io/rdkit-blog/posts/2025-09-26-drawing-interactions-1.html).

```
for each contact (ligand_atom_idx, residue_label):
    add a dummy atom D to the editable ligand mol
    add a zero-order bond from ligand_atom_idx to D
    tag D with residue_label as a property

mol.Compute2DCoords()
# RDKit now lays out the ligand AND positions the dummies
# around the periphery, free of crossings, deterministically.
```

**Pros**: ~10 lines of code; reuses RDKit's mature layout engine;
deterministic; matches what RDKit users already do for SAR diagrams.
**Cons**: residues are placed by chemistry rules, not by 3D pocket
geometry. For very flat ligands with crowded pockets, may need a post
pass.

### Option 2: Angular projection from 3D contact atom

Compute the 2D angle of each contact ligand atom relative to the
ligand 2D centroid (after `Compute2DCoords`). Place the residue glyph
on a ring of radius R at that angle. Resolve overlaps with 1D sweep
along the ring.

**Pros**: preserves spatial intuition — "the residue on top of the
ligand in 3D" appears at the top of the 2D diagram. **Cons**: depends
on the 3D pose orientation; can crowd one side of the diagram if the
pocket is asymmetric.

Use as a *fallback* when Option 1 produces unaesthetic crowding.

### Option 3: PoseView-style combinatorial search

Stierand 2006's actual algorithm: enumerate placements, score by
total edge length + crossing count, pick the minimum. Branch-and-bound
prunes the search.

**Pros**: best-quality layouts. **Cons**: complex code; PoseView is
not OSS so we'd re-derive from the paper.

Defer indefinitely. Only matters if Options 1+2 don't ship.

### Option 4: cola.js force-directed with overlap avoidance

[WebCola](https://github.com/tgdwyer/WebCola) with
`avoidOverlaps(true)`. Treat ligand atoms as fixed anchors, residues
as nodes, contacts as edges, run until settled.

**Pros**: handles arbitrarily messy pockets. **Cons**: animation can
feel jittery; "fluttering" residues annoy users. Adds ~150 kB dep.

Add only if Option 1 fails for a real use case.

### Option 5: User drag-to-rearrange

After any auto-layout, every residue glyph is draggable along an arc
(constrained or free). User positions persist per `(pdb_id, ligand_id)`
in `localStorage`.

**Pros**: solves the "ugly auto-layout" problem by handing the user
the eraser. Rowan and PoseEdit both ship this. **Cons**: needs
persistence + a clear "reset layout" button.

**v0 plan: ship Options 1 + 5.** Option 2 as a one-line fallback if
Option 1 returns crossings; Options 3 and 4 are research projects.

## 4. Pocket outline — the Maestro/Rowan trick

Maestro and Rowan both draw a smoothed continuous curve around the
ligand showing the binding-pocket boundary. Recipe:

```
1. Take ligand 2D atom positions.
2. Compute a buffered polygon (Minkowski sum with disk of radius r ~ 1.5×bond_length).
3. Smooth to a spline (Catmull-Rom or Chaikin).
4. For each segment of the spline:
     - if the closest residue is solvent-exposed:  thin / dotted line
     - if charged residue dominates:                color by sign (red − / blue +)
     - else:                                        gray
5. Render under the residue glyphs.
```

The data Rowan uses for "what residue dominates this segment" is the
neighbor expansion: contacts + all residues within 5 Å, capped at 100.
Same data we'll already have.

**v0 plan**: implement step 1–3 with uniform gray. Color-coding by
solvent exposure and residue type lands in v0.5.

## 5. Cross-references

- [01-history.md](01-history.md) — tool survey with paper citations.
- [02-web-stack.md](02-web-stack.md) — RDKit-JS, React stack picks.
- [04-visual-conventions.md](04-visual-conventions.md) — colors, line styles.
- [05-scope-v0.md](05-scope-v0.md) — what we actually build first.
- `~/github/sness23/smol6/scripts/smol-gen-show.py` — existing Biopython
  detector; reuse with cutoff changes per the table above.
- [PLIP `config.py`](https://github.com/pharmai/plip/blob/master/plip/basic/config.py) — authoritative source for the values quoted here.
