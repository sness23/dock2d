// JSON schema produced by the backend (see research/05-scope-v0.md §6).
// Frontend treats this as the source of truth; do not extend without
// updating the backend in lockstep.

export type InteractionKind =
  | "hbond"
  | "polar_contact"
  | "salt_bridge"
  | "pi_stack"
  | "pi_cation"
  | "hydrophobic"
  | "halogen"
  | "metal"
  | "vdw";

export interface ResidueRef {
  name: string; // 3-letter
  seq: number;
  chain: string;
  atom: string; // protein atom name, or "ring"/"charged" for grouped contacts
}

export interface Contact {
  ligand_atom_idx: number;
  residue: ResidueRef;
  kind: InteractionKind;
  distance: number;
  angle: number | null;
}

export interface NeighborResidue {
  name: string;
  seq: number;
  chain: string;
  distance: number;
}

export interface Pose {
  pose_id: string;
  confidence: number | null;
  contacts: Contact[];
  neighbors: NeighborResidue[];
}

export interface Ligand {
  resname: string;
  chain: string;
  smiles: string | null;
  mol_block: string | null;
}

export interface CutoffMeta {
  hbond_da: number;
  hbond_ha: number;
  hbond_angle_min: number;
  hydrophobic: number;
  salt_bridge: number;
  pi_stack: number;
  pi_stack_angle_max: number;
  halogen: number;
  metal: number;
  neighbor_radius: number;
  neighbor_max: number;
}

export interface ContactsResponse {
  pdb_id: string;
  ligand: Ligand;
  poses: Pose[];
  meta: {
    detector: string;
    detector_version: string;
    cutoffs: CutoffMeta;
  };
}

// A residue key — the unique identity used to dedupe / persist layout.
export function residueKey(r: { name: string; seq: number; chain: string }): string {
  return `${r.chain}:${r.name}${r.seq}`;
}
