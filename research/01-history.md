# 2D Protein–Ligand Interaction Diagrams: A Survey for `dock2d`

> Source: research agent run 2026-05-24.
> Scope: history, current tools, algorithms, conventions, licensing,
> and the 2024–2026 landscape for browser-based PLI diagrams.

## 1. The Founding Tools (UCL / EBI / Thornton lineage)

### LIGPLOT (1995)
Wallace, Laskowski & Thornton, *Protein Engineering* 8:127-134. Originally written in Fortran at UCL; takes a PDB file plus the output of HBPLUS, emits a PostScript schematic of the binding site. The 2D ligand drawing was *not* generated from connectivity — it is a projection of the 3D ligand onto a plane, then post-processed for clarity. Hydrogen bonds are dashed olive-green lines labeled with the donor–acceptor distance; hydrophobic contacts are the iconic *brick-red spoked arcs* ("eyelashes" / "spiked combs"), with spokes from arc to atom indicating contact partners. Residues entirely in hydrophobic contact are drawn as a labeled arc only; H-bonding residues are drawn as a short 2D fragment of the backbone with side-chain atom names. Cited >18k times. ([Protein Eng paper](https://academic.oup.com/peds/article-abstract/8/2/127/1561050); [pubmed](https://pubmed.ncbi.nlm.nih.gov/7630882/); [LIGPLOT symbols reference](https://www.esrf.fr/exp_facilities/px_soft/LigNucPlot/manual/examples/symbols.html))

### HBPLUS (1994)
McDonald, Naylor, Jones & Thornton, *J Mol Biol* 238:777-793. The H-bond engine LIGPLOT depends on. Adds missing H atoms, then applies geometric criteria (default D–A ≤ 3.9 Å, H–A ≤ 2.5 Å, D–H–A ≥ 90°, H–A–AA ≥ 90°). Distributed free for academics from EBI. ([EBI HBPLUS page](https://www.ebi.ac.uk/thornton-srv/software/HBPLUS/))

### NUCPLOT (1997) and DIMPLOT
Luscombe & Laskowski, *NAR* 25:4940. Same idea applied to protein–DNA/RNA; PostScript output. DIMPLOT (bundled with LigPlot+) renders protein–protein interfaces using the same conventions. ([NUCPLOT EBI page](https://www.ebi.ac.uk/thornton-srv/software/NUCPLOT/))

### LigPlot+ (2011)
Laskowski & Swindells, *J Chem Inf Model* 51:2778-2786. Java rewrite at EBI with a Swing GUI that supports click-and-drag editing, multiple-ligand alignment (panel of related complexes side-by-side with consistent residue placement — a direct response to MOE's 2007 paper), and direct connection to PDBsum. Still distributed (v2.3 as of last update at the EBI site) but the Swing app is essentially in maintenance mode and there has been no follow-up paper since. Academic free with annual re-license; commercial via Mark Swindells / Ebisu Ltd. ([J Chem Inf Model paper](https://pubs.acs.org/doi/10.1021/ci200227u); [EBI LigPlot+ download](https://www.ebi.ac.uk/thornton-srv/software/LigPlus/); [academic licence page](https://www.ebi.ac.uk/thornton-srv/software/LigPlus/applicence.html))

## 2. PoseView / PoseEdit (Hamburg / Rarey)

### PoseView (2006)
Stierand, Maass & Rarey, *Bioinformatics* 22:1710-1716. Aesthetically the cleanest classical tool. The ligand is drawn from connectivity (proper 2D depiction, not a 3D projection), residues are amino-acid 2D sketches placed around it. The layout problem is solved as a **combinatorial optimization** that searches for an intersection-free arrangement of interactions; ~74 % of complexes are rendered overlap-free at ~0.14 s/structure. Hydrophobic contacts are shown as smooth spline curves outlining lipophilic portions of the ligand (a deliberate departure from LIGPLOT's spoked-arc style). Now sold via BioSolveIT (commercial). ([Bioinformatics paper](https://academic.oup.com/bioinformatics/article/22/14/1710/226866); [BioSolveIT user guide](https://www.biosolveit.de/wp-content/uploads/2020/10/poseview_ug.pdf); [Stierand-Rarey consistent series 2007](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3224603/))

### PoseEdit (2023)
Diedrich, Krause, Berg et al., *J Comput Aided Mol Des* 37:491-503. Interactive web frontend to PoseView, integrated in **ProteinsPlus** (https://proteins.plus). Drawing is editable in-browser (move/rotate/mirror residues, add interactions, merge diagrams across complexes), with synchronized 2D ↔ 3D selection. This is currently the most polished free web-based PLI editor and is the closest existing analog to what `dock2d` aims to be — though closed-source, browser-side editor only, with the layout engine still server-side C++. ([PoseEdit PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC10440272/); [ProteinsPlus NAR 2025](https://academic.oup.com/nar/article/53/W1/W478/8125616))

## 3. Commercial benchmarks

### MOE Ligand Interaction Diagram (CCG)
Clark & Labute, *J Chem Inf Model* 47:1933 (2007) introduced consistent residue placement across complex series — the key advance that LigPlot+ later adopted. Detects salt bridge, H-bond, hydrophobic, sulfur–LP, cation–π, and annotates solvent exposure. ([CCG SVL Exchange](https://www.chemcomp.com/journal/ligintdia.htm); [PMC consistent visualization](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3224603/))

### Schrödinger Maestro Ligand Interaction Diagram
Residues are colored disks (acidic red, basic blue, polar cyan, hydrophobic green, glycine white) labeled with three-letter+number; ligand is a clean 2D structure in the center; binding-pocket outline is drawn as a per-residue-colored contour around the ligand, broken where solvent exposure is high — exactly the convention Rowan inherits. Lines colored by interaction type. PNG/JPG/BMP export. ([Ligand Interaction Diagram panel docs](http://gohom.win/ManualHom/Schrodinger/Schrodinger_2015-2_docs/maestro/help_Maestro/tools_menu/ligand_interaction_diagram.html); [Schrödinger quick start](https://www.schrodinger.com/training/maestro11/quick-start-guide/visualizing-non-covalent-interactions))

### Discovery Studio Visualizer (BIOVIA / Dassault)
Free visualizer, paid pipeline. Distinguishes many sub-types via line color: dark-green dashed H-bond to N/O; light-green for C–H bond; pink for π-alkyl; violet for π-σ; orange for charge/electrostatic; red residue circle for unfavorable; light-green residue label for van der Waals only. Verbose but unambiguous. ([BIOVIA visualizer datasheet](https://www.3ds.com/fileadmin/PRODUCTS-SERVICES/BIOVIA/PDF/discovery-studio-visualizer.pdf))

### OEDepict + OEGrapheme (OpenEye / Cadence)
Commercial C++/Python toolkit. The `OE2DActiveSiteDisplay` pipeline: build `OEInteractionHintContainer` from protein+ligand → `OEPrepareActiveSiteDepiction` → render. Residues are placed around the ligand near the atoms they interact with; surface annotation by accessible-surface distance; multi-map mode (interaction / unpaired-polar / B-factor / contact) shown in a tabbed layout. ([OE2DActiveSiteDisplayOptions docs](https://docs.eyesopen.com/toolkits/python/graphemetk/OEGraphemeClasses/OE2DActiveSiteDisplayOptions.html); [Grapheme TK product page](https://www.eyesopen.com/grapheme-tk))

## 4. Open-source detection engines

### PLIP (2015 → 2025)
Salentin, Schreiber, Haupt, Adasme & Schroeder, *NAR* 43:W443. Python (OpenBabel-based), GPLv2, web service at plip-tool.biotec.tu-dresden.de; PLIP 2021 added DNA/RNA, PLIP 2025 (Schake, Bolz et al., *NAR* 53:W463) added protein–protein interactions. Detection-only — the native renderer uses PyMOL for 3D, not native 2D; people typically pipe PLIP results into other tools or LigPlot+ for the 2D drawing. The geometric cutoffs (from `plip/basic/config.py`) are the field's de-facto reference and are the closest existing analog to Rowan's: H-bond donor–acceptor `HBOND_DIST_MAX = 4.1 Å` (Hubbard & Haider 2001 + 0.6 Å), `HBOND_DON_ANGLE_MIN = 100°`; hydrophobic `HYDROPH_DIST_MAX = 4.0 Å`; salt bridge `SALTBRIDGE_DIST_MAX = 5.5 Å`; π-stacking `PISTACK_DIST_MAX = 5.5 Å`, offset ≤ 2.0 Å, angle ≤ 30°; π-cation 6.0 Å; halogen bond `4.0 Å`, X–halogen–A 165°±30°, halogen–A–Y 120°±30°; metal coordination 3.0 Å. ([PLIP NAR 2015](https://academic.oup.com/nar/article/43/W1/W443/2467865); [PLIP 2025 NAR](https://academic.oup.com/nar/article/53/W1/W463/8128215); [config.py on GitHub](https://github.com/pharmai/plip/blob/master/plip/basic/config.py); [Sanchez-Martinez walkthrough](https://msanchezmartinez.com/computer%20aided%20drug%20design/cadd/cheminformatics/structure%20based%20drug%20design/sbdd/python%20libraries/2021/05/27/plip/))

### arpeggio (2017)
Jubb et al., *J Mol Biol* 429:365-371. Python, GPLv3. Detects VDW, ionic, carbonyl, metal, hydrophobic, halogen, H-bond, and aromatic sub-types (π–π, cation–π, donor–π, halogen–π, carbon–π) using the CREDO ruleset. Re-implemented and now maintained as `pdbe-arpeggio` by the wwPDB. No 2D renderer — output is JSON contact lists; widely used as the upstream detection layer (PDBe Ligand pages use it). ([J Mol Biol paper](https://pubmed.ncbi.nlm.nih.gov/27964945/); [PDBe arpeggio GitHub](https://github.com/PDBeurope/arpeggio); [harryjubb/arpeggio](https://github.com/harryjubb/arpeggio))

### ProLIF (2021)
Bouysset & Fiorucci, *J Cheminform* 13:72. MIT-licensed Python lib that produces both (a) interaction fingerprints (bit-vectors for ML/VS) and (b) `prolif.plotting.network.LigNetwork` — an **interactive 2D network diagram** rendered via vis.js (force-directed: ligand drawn from RDKit, residues are nodes, interactions are edges; layout is force-driven not geometric). Active development; GSoC 2025 project is upgrading LigNetwork's residue placement and expanding the 2D map. This is the closest existing JS-friendly open-source diagram, though the aesthetic is "network graph" rather than "Maestro-style schematic". ([J Cheminform paper](https://link.springer.com/article/10.1186/s13321-021-00548-6); [GitHub](https://github.com/chemosim-lab/ProLIF); [LigNetwork docs](https://prolif.readthedocs.io/en/latest/_modules/prolif/plotting/network.html); [GSoC 2025 LigNetwork project](https://github.com/MDAnalysis/mdanalysis/discussions/4964))

## 5. PDBe / RCSB shipping today

**PDBe Ligand pages** ("revamped PDBeChem", 2024-2025) now use the `pdbe-arpeggio` detection layer plus an in-house JS heatmap showing per-atom interaction propensity across all PDB structures containing that ligand; the in-page 2D drawing is RDKit-style (no residue glyphs around the ligand), and detailed PLI is shown in a sortable contact table rather than a Maestro-like diagram. ([PDBe ligand pages overview](https://www.ebi.ac.uk/training/online/courses/pdbechem/pdbe-kb-ligand-pages/); [Choudhary et al. 2025 PDBe tools paper](https://onlinelibrary.wiley.com/doi/full/10.1002/pro.70084))

**RCSB**: clicks from a structure summary go to Mol* with a 5 Å neighborhood + non-covalent interactions in 3D; the 2D ligand page is a CDK depiction with no residues. RCSB does **not** ship a Maestro-style 2D PLI diagram — this is a real gap. ([RCSB Mol* ligand interactions docs](https://www.rcsb.org/docs/3d-viewers/mol*/faqs-scenarios); [RCSB feature](https://www.rcsb.org/news/feature/57e30fd490f5613003407f09))

## 6. Algorithmic themes

### The 2D layout problem
Two distinct strategies in the literature:

1. **Projection-based** (LIGPLOT, early MOE). Ligand 2D coords are the 3D coords flattened to a plane; residues kept near their 3D positions. Cheap and stable but ugly bonds (overlapping rings, weird angles).
2. **Connectivity-based** (PoseView, OEDepict, ProLIF, Maestro, MOE 2007+, LigPlot+ 2011). Ligand drawn by a clean 2D structure-drawing engine (RDKit's CoordGen, OEDepict, Avalon); residue positions then chosen to minimize edge crossings and overlap. PoseView's *combinatorial* search and OEDepict's grid-relaxation are the two canonical approaches. MOE/LigPlot+ add a *consistency* constraint across a series (residue X always at the same clock position relative to the ligand).

Heuristics found in the literature: (i) angular partitioning of the ligand boundary into sectors and assigning residues to the sector closest to their 3D contact atom; (ii) sliding annular grid around the ligand and placing residue glyphs to minimize total edge length; (iii) the "binding-pocket outline" trick (Maestro, Rowan) — a smoothed contour around the ligand, broken or thinned where solvent exposure is high, gives a continuous visual cue without naming every residue.

### Detection problem
Every modern tool builds a typed-contact engine: enumerate atom pairs within ≈ 5 Å, classify by atom types and geometry. Distance is dominant but angles matter for H-bonds (donor angle), halogen bonds (σ-hole linearity), aromatic stacking (ring-plane angle ≤ 30°). PLIP, arpeggio, ProLIF, OpenEye all converge on essentially the same Hubbard/Haider-derived numbers, with ±0.5 Å and ±20° tool-to-tool variation. Rowan's published cutoffs (D–A ≤ 3.5 Å, H–A ≤ 2.7 Å, ∠ 120–180°) are notably *tighter* than PLIP (4.1 Å, 100°), closer to crystallographic textbook strictness. Salt bridge logic is uniform: any pair of charged groups within ~4–5.5 Å; PLIP suppresses an H-bond if a salt bridge already covers the same atoms.

### Fingerprints vs. diagrams
The fingerprint lineage (SIFt, Deng 2004; SPLIF, Da & Kireev 2014; IChem, Da Silva/Marcou/Rognan 2018; ProLIF) compresses the same typed-contact information into bit-vectors keyed by `(residue, interaction-type)` — useful for ML/VS but throws away spatial layout. The diagram lineage targets human consumption. ProLIF uniquely bridges both. ([SPLIF paper](https://pubs.acs.org/doi/10.1021/ci500319f); [SIFt 2004](https://pubs.acs.org/doi/10.1021/jm030331x); [interaction-FP review 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC10813698/))

## 7. Patent / licensing landscape

No core PLI-diagram *algorithms* are patented — the field has been academic from day one (LIGPLOT 1995 was UCL academic; this is the precedent that makes clones legal). Trademarks ("LIGPLOT", "Maestro", "MOE") exist but algorithms are publishable. Specific licenses:

| Tool | License | Source available |
|---|---|---|
| LIGPLOT / LigPlot+ / HBPLUS / NUCPLOT | Free academic, commercial via Ebisu/EBI; binary-only Java | No |
| PoseView | Commercial (BioSolveIT); free via ProteinsPlus web | No |
| PoseEdit | Free web (ProteinsPlus) | No |
| PLIP | GPL-2.0 | Yes (GitHub `pharmai/plip`) |
| arpeggio / pdbe-arpeggio | GPL-3.0 / Apache | Yes |
| ProLIF | MIT (Apache for some deps) | Yes |
| OEDepict / OEGrapheme | Commercial (OpenEye/Cadence) | No |
| MOE LID | Commercial (CCG) | No |
| Maestro LID | Commercial (Schrödinger) | No |
| Discovery Studio | Free Visualizer, paid pipeline (BIOVIA) | No |

For `dock2d`: a permissive (MIT/Apache) license positions it well — only ProLIF currently sits in that quadrant, and ProLIF is Python with a vis.js render layer, not a React-native component.

## 8. Side-by-side aesthetics (same complex across tools)

The Stierand 2006 paper and Diedrich 2023 paper both render the same complexes for direct comparison.
- **LIGPLOT/LigPlot+**: ball-and-stick ligand in 3D-projected coords; residues as labeled atom fragments with side-chain detail; eyelash arcs; olive-green dashed H-bonds; black/white friendly; print-publication look.
- **PoseView / PoseEdit**: clean publication 2D ligand structure; residues as colored 2D amino-acid sketches; smooth spline contours instead of eyelashes; dashed lines color-coded by interaction; minimal, almost textbook style.
- **Maestro**: schematic ligand; residues are *colored circles* (no atomic detail) labeled with three-letter+number; binding-pocket outline contour; very clean, infographic-like; the canonical pharma look.
- **MOE**: between Maestro (circles) and PoseView (atomic) — residues are colored disks but with an interaction-color halo; consistent placement across a ligand series is the headline feature.
- **Discovery Studio**: schematic ligand with many color-coded dashed lines for sub-types of contacts; residues as colored circles; visually dense.

## 9. Modern 2024-2026 context and the gap `dock2d` fills

- **PLIP 2025** (Schake, Bolz et al., *NAR*) added protein–protein, still no native 2D PLI diagram.
- **PoseEdit / ProteinsPlus 2025** is the state-of-the-art free web editor — but closed-source server-side C++.
- **ProLIF LigNetwork** (active, MIT) is the only open-source web-renderable diagram; vis.js force-directed network, not "publication schematic" aesthetic. GSoC 2025 is improving residue placement.
- **Rowan's 2026 release** of a Maestro-style diagram with binding-pocket outline (their published cutoffs: H-bond D–A ≤ 3.5 Å / H–A ≤ 2.7 Å / 120–180°; surface = contacts + ≤ 5 Å neighbors, capped 100 residues) shows that a clean Schrödinger-like aesthetic in the browser is now considered table-stakes. ([Rowan SBDD](https://rowansci.com/technologies/structure-based-drug-design); [Rowan PLI energy blog](https://www.rowansci.com/blog/benchmarking-protein-ligand-interaction-energy))
- **No** published React + RDKit-JS + permissive-license PLI diagram component exists as of mid-2026. The closest are (a) ProLIF (Python + vis.js), (b) PoseEdit (JS but closed-source), (c) molstar's 3D-only interaction viewer.

This is a real, well-defined niche: a React component that consumes a PDB + ligand selector, runs RDKit-JS for the 2D ligand depiction, applies a PLIP/arpeggio-equivalent typed-contact detector in WASM or pure JS, lays out residues around the ligand with a PoseView-style combinatorial/heuristic placer, and renders SVG with a Maestro/Rowan visual vocabulary (residue disks, colored interaction lines, pocket-outline contour). MIT license + React component model is unoccupied territory.
