// Fixture data — 1CBS = cellular retinoic acid binding protein II
// bound to retinoic acid (REA). The hardcoded contacts here are picked
// from a typical PLI analysis of this complex (used while the backend
// API is being wired up). Real coords are recomputed by RDKit so the
// MOL block uses placeholder 3D positions; only the connectivity and
// element list matter.

import type { ContactsResponse } from "../types";

// Retinoic acid SMILES → an RDKit-generated MOL block. We embed the MOL
// block directly so the fixture works offline.
//
//   CC1=C(/C=C/C(C)=C/C=C/C(C)=C/C(O)=O)C(C)(C)CCC1
//
// (We use a simplified 20-atom heavy form. RDKit will rebuild 2D coords
// from connectivity via Compute2DCoords on load.)
export const REA_MOL_BLOCK = `
     RDKit          2D

 22 22  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.5000    0.8660    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.0000    1.7320    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    0.0000    1.7320    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
   -0.5000    0.8660    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
   -1.5000    0.8660    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
   -0.5000    2.5980    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    2.5000    0.8660    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.5000    2.5980    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    3.0000    1.7320    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    4.0000    1.7320    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    4.5000    2.5980    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    5.5000    2.5980    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    6.0000    3.4640    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    7.0000    3.4640    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    7.5000    4.3300    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    8.5000    4.3300    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    9.0000    5.1960    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
   10.0000    5.1960    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
    8.5000    6.0620    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
    7.0000    4.3300    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0
  2  3  1  0
  3  4  1  0
  4  5  1  0
  5  6  1  0
  6  1  1  0
  6  7  1  0
  5  8  1  0
  3  9  1  0
  4 10  1  0
  9 11  1  0
 11 12  2  0
 12 13  1  0
 13 14  2  0
 14 15  1  0
 15 16  2  0
 16 17  1  0
 17 18  2  0
 18 19  1  0
 19 20  1  0
 19 21  2  0
 17 22  1  0
M  END
`;

export const FIXTURE_1CBS: ContactsResponse = {
  pdb_id: "1cbs",
  ligand: {
    resname: "REA",
    chain: "A",
    smiles: "CC1=C(/C=C/C(C)=C/C=C/C(C)=C/C(O)=O)C(C)(C)CCC1",
    mol_block: REA_MOL_BLOCK,
  },
  poses: [
    {
      pose_id: "model_1",
      confidence: null,
      contacts: [
        // Carboxylate end — salt bridge / H-bond with Arg111 and Tyr134
        { ligand_atom_idx: 19, residue: { name: "ARG", seq: 111, chain: "A", atom: "NH1" }, kind: "salt_bridge", distance: 3.1, angle: null },
        { ligand_atom_idx: 20, residue: { name: "ARG", seq: 132, chain: "A", atom: "NH2" }, kind: "hbond", distance: 2.8, angle: 145 },
        { ligand_atom_idx: 19, residue: { name: "TYR", seq: 134, chain: "A", atom: "OH" }, kind: "hbond", distance: 2.7, angle: 158 },
        // Polar-but-no-H-evidence contact
        { ligand_atom_idx: 20, residue: { name: "LYS", seq: 38, chain: "A", atom: "NZ" }, kind: "polar_contact", distance: 3.4, angle: null },
        // Hydrophobic — β-ionone ring buried against Leu/Phe
        { ligand_atom_idx: 0, residue: { name: "LEU", seq: 19, chain: "A", atom: "CD1" }, kind: "hydrophobic", distance: 3.9, angle: null },
        { ligand_atom_idx: 6, residue: { name: "LEU", seq: 121, chain: "A", atom: "CD2" }, kind: "hydrophobic", distance: 4.0, angle: null },
        { ligand_atom_idx: 2, residue: { name: "PHE", seq: 15, chain: "A", atom: "CZ" }, kind: "hydrophobic", distance: 3.7, angle: null },
        // π-stacking with Phe65 on the polyene
        { ligand_atom_idx: 12, residue: { name: "PHE", seq: 65, chain: "A", atom: "ring" }, kind: "pi_stack", distance: 5.1, angle: 22 },
        // Generic vdW at the tail
        { ligand_atom_idx: 14, residue: { name: "VAL", seq: 76, chain: "A", atom: "CG1" }, kind: "vdw", distance: 4.3, angle: null },
      ],
      neighbors: [
        { name: "ALA", seq: 36, chain: "A", distance: 4.5 },
        { name: "ILE", seq: 52, chain: "A", distance: 4.8 },
        { name: "MET", seq: 27, chain: "A", distance: 4.9 },
      ],
    },
    {
      pose_id: "model_2",
      confidence: 0.81,
      contacts: [
        { ligand_atom_idx: 19, residue: { name: "ARG", seq: 111, chain: "A", atom: "NH1" }, kind: "salt_bridge", distance: 3.0, angle: null },
        { ligand_atom_idx: 20, residue: { name: "TYR", seq: 134, chain: "A", atom: "OH" }, kind: "hbond", distance: 2.6, angle: 162 },
        { ligand_atom_idx: 6, residue: { name: "LEU", seq: 121, chain: "A", atom: "CD2" }, kind: "hydrophobic", distance: 3.8, angle: null },
        { ligand_atom_idx: 12, residue: { name: "PHE", seq: 65, chain: "A", atom: "ring" }, kind: "pi_stack", distance: 4.9, angle: 18 },
      ],
      neighbors: [],
    },
  ],
  meta: {
    detector: "fixture",
    detector_version: "0.0.1",
    cutoffs: {
      hbond_da: 3.5, hbond_ha: 2.7, hbond_angle_min: 120,
      hydrophobic: 4.0, salt_bridge: 5.5,
      pi_stack: 5.5, pi_stack_angle_max: 30,
      halogen: 4.0, metal: 3.0,
      neighbor_radius: 5.0, neighbor_max: 100,
    },
  },
};
