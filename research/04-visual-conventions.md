# Visual conventions cheat sheet

The 30-year history of PLI diagrams has produced a small set of nearly-
universal visual conventions plus a few tool-specific quirks. This card
defines what `dock2d` v0 will draw and why.

## 1. Interaction line styles

| Interaction | Color | Stroke | Notes |
|---|---|---|---|
| Hydrogen bond | `#2ecc71` (green) | dashed, 2 px | Olive-green in LIGPLOT; brighter green in Maestro/Rowan. Optionally label with distance in Å. |
| Polar contact (no H angle proven) | `#27ae60` (darker green) | dotted, 1.5 px | Rowan's distinction. Same hue as H-bond, different stroke — reads as "weaker / less certain". |
| Salt bridge | `#e74c3c` (red-orange) ↔ `#3498db` (blue) | dashed, 2.5 px | Two-color line if showing direction; single dashed magenta line is the LIGPLOT/Maestro shorthand. |
| π–π stacking | `#9b59b6` (purple) | dashed with double-line, 2 px | Maestro uses solid lavender; we use double-dash to disambiguate from H-bond. |
| π–cation | `#f39c12` (orange) | dashed with arrow, 2 px | Arrow head points at the ring. |
| Hydrophobic contact | `#95a5a6` (medium gray) | solid, 1.5 px | OR LIGPLOT-style eyelash arc (v0.5). For v0, just a thin gray line. |
| Halogen bond | `#1abc9c` (teal) | dashed, 2 px | Rare; only render when detected. |
| Metal coordination | `#7f8c8d` (slate) | solid + arrow, 2 px | Arrow on the metal side. |
| Generic vdW (catch-all) | `#bdc3c7` (light gray) | dotted, 1 px | Suppress by default; toggle via settings. |

**Why dashed for non-covalent**: 30 years of convention. Solid is for
bonds. Don't fight it.

**Why labels are optional**: LIGPLOT labels every H-bond with a
distance. Maestro/Rowan don't. For v0, label on hover only — keep the
diagram clean by default, surface detail on demand.

## 2. Residue glyphs

Three aesthetics in the field:

| Style | Used by | Look | Verdict for dock2d |
|---|---|---|---|
| **Labeled atomic fragment** | LIGPLOT, PoseView | Mini chemical drawing of the side chain | Too dense for v0. |
| **Colored disk + 3-letter code** | Maestro, MOE, Rowan | `( LYS47 )` filled circle | **YES** — clean, scannable. |
| **Rounded rectangle + 1-letter code** | OEDepict, ProLIF | `[ K47 ]` rounded box | Compact alternative; use for residues outside the binding-site core. |

**v0 plan**: colored disks for in-pocket residues (typically ≤ 12),
rounded rectangles for outer-shell residues (the ≤ 5 Å neighbors that
contribute to the pocket outline). User can drag either.

### Residue color by type

The Maestro palette has become standard:

| Residue type | Members | Fill color | Text color |
|---|---|---|---|
| Acidic | Asp, Glu | `#e74c3c` (red) | white |
| Basic | Lys, Arg, His | `#3498db` (blue) | white |
| Polar | Ser, Thr, Asn, Gln, Cys, Tyr | `#1abc9c` (cyan-teal) | white |
| Hydrophobic | Ala, Val, Leu, Ile, Met, Pro, Phe, Trp | `#2ecc71` (green) | white |
| Glycine | Gly | `#ecf0f1` (off-white) | black |
| Other / non-standard | — | `#95a5a6` (gray) | white |

This matches Maestro and is close to what Rowan, MOE, and PyMOL use.
Discovery Studio uses brighter saturated versions of the same. We
stick with this palette unless a user complains.

### Residue label format

`{3-letter}{seq_num}{chain}` — e.g. `LYS47A`. Chain suffix is
optional and hidden when only one chain is in scope. Single-letter
form `K47A` available as a `compact=true` setting for crowded
diagrams.

## 3. Ligand drawing

- **Atom CPK coloring**: C gray, N blue, O red, S yellow, P orange, halogens green/orange/purple. RDKit-JS draws this by default.
- **Bond styles**: standard chemistry — double bonds as two parallel lines, stereo wedges for chirality, aromatic rings as alternating + inner circle (RDKit default).
- **Atom labels**: heavy-atom-only display. Show carbons only when the connectivity is ambiguous (e.g. allene). RDKit default is fine.
- **Implicit H count badges**: show only for atoms with non-default valence (charged N+, etc.).

## 4. Pocket outline

- Color: `#ecf0f1` fill, `#bdc3c7` stroke at v0.
- Stroke: 1.5 px solid where pocket-defined, 1 px dotted where solvent-exposed.
- Render *under* the ligand and residue glyphs (lowest z).
- Compute from contacts + neighbors within 5 Å (capped 100 residues).

In v0.5: color by electrostatic character (red − / blue + / gray
neutral) using the same residue-type → charge mapping above.

## 5. Solvent exposure halo (deferred to v0.5)

Maestro draws a faint dotted halo behind ligand atoms that face
solvent. Rowan's "ligand surface outline" plays the same role. Recipe:

```
for each ligand atom i:
    if no residue is within 4.5 Å in its solvent-facing direction:
        draw a 4-px dotted circle around atom i in light blue (#a4cae4)
```

Skip in v0; ship in v0.5.

## 6. Distance labels

Three options:

- **Always on** (LIGPLOT). Cluttered.
- **Always off** (Maestro default).
- **On hover** (Rowan, PoseEdit). **Pick this.**

Hover shows a tooltip with: residue name + atom, ligand atom, distance
in Å, angle if H-bond, interaction class.

## 7. Pose switcher (when multiple poses)

Rowan: "this view updates as you switch between poses". Implementation:

- The contacts JSON contains `poses: [{pose_id, contacts: [...], confidence}]`.
- A small toolbar above the diagram with arrows + pose number + confidence.
- Switching pose triggers re-layout (the dummy-atom trick is fast
  enough for live re-layout, ~50 ms per pose).
- Residue glyphs that exist in the new pose retain their dragged
  position if the user moved them; new residues use auto-layout.

## 8. Export styling

- SVG: same as on-screen.
- PNG: 2× DPI for retina.
- PDF (via svg2pdf.js): vector, suitable for *Nature*-format figures.
- All exports include a small monogram in the lower-right:
  `dock2d · {pdb_id} · {ligand_id} · {date}`. Off by setting.

## 9. Dark mode

Default light; auto-flip if `prefers-color-scheme: dark`. Inversion
rule: swap background `#ffffff` ↔ `#1a1a2e`, residue text white ↔
white (no change), pocket outline `#ecf0f1` ↔ `#2c2c44`. Interaction
line colors stay the same — they're already vibrant enough on either
background.

## 10. Accessibility

- Color is *redundant* with stroke pattern (dashed/dotted/solid) — a
  colorblind user still reads H-bond vs hydrophobic vs metal from
  stroke alone.
- Every residue glyph has an `<title>` element for screen readers.
- Keyboard nav: Tab cycles residues, Enter opens the contact detail,
  arrow keys move the focused residue.
