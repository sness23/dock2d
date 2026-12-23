// Visual conventions — see research/04-visual-conventions.md.

import type { InteractionKind } from "../types";

export type ResidueType = "acidic" | "basic" | "polar" | "hydrophobic" | "glycine" | "other";

const RESIDUE_TYPE: Record<string, ResidueType> = {
  ASP: "acidic", GLU: "acidic",
  LYS: "basic", ARG: "basic", HIS: "basic",
  SER: "polar", THR: "polar", ASN: "polar", GLN: "polar", CYS: "polar", TYR: "polar",
  ALA: "hydrophobic", VAL: "hydrophobic", LEU: "hydrophobic", ILE: "hydrophobic",
  MET: "hydrophobic", PRO: "hydrophobic", PHE: "hydrophobic", TRP: "hydrophobic",
  GLY: "glycine",
};

export function residueType(name: string): ResidueType {
  return RESIDUE_TYPE[name.toUpperCase()] ?? "other";
}

export const RESIDUE_FILL: Record<ResidueType, string> = {
  acidic: "#e74c3c",
  basic: "#3498db",
  polar: "#1abc9c",
  hydrophobic: "#2ecc71",
  glycine: "#ecf0f1",
  other: "#95a5a6",
};

export const RESIDUE_TEXT: Record<ResidueType, string> = {
  acidic: "#ffffff",
  basic: "#ffffff",
  polar: "#ffffff",
  hydrophobic: "#ffffff",
  glycine: "#1a1a2e",
  other: "#ffffff",
};

export interface InteractionStyle {
  stroke: string;
  strokeWidth: number;
  dasharray: string | null;
  label: string;
}

export const INTERACTION_STYLE: Record<InteractionKind, InteractionStyle> = {
  hbond:         { stroke: "#2ecc71", strokeWidth: 2.0, dasharray: "5,4",   label: "H-bond" },
  polar_contact: { stroke: "#27ae60", strokeWidth: 1.5, dasharray: "2,3",   label: "polar contact" },
  salt_bridge:   { stroke: "#e74c3c", strokeWidth: 2.5, dasharray: "6,3",   label: "salt bridge" },
  pi_stack:      { stroke: "#9b59b6", strokeWidth: 2.0, dasharray: "8,3,2,3", label: "π-stack" },
  pi_cation:     { stroke: "#f39c12", strokeWidth: 2.0, dasharray: "5,3",   label: "π-cation" },
  hydrophobic:   { stroke: "#95a5a6", strokeWidth: 1.5, dasharray: null,    label: "hydrophobic" },
  halogen:       { stroke: "#1abc9c", strokeWidth: 2.0, dasharray: "5,4",   label: "halogen" },
  metal:         { stroke: "#7f8c8d", strokeWidth: 2.0, dasharray: null,    label: "metal" },
  vdw:           { stroke: "#bdc3c7", strokeWidth: 1.0, dasharray: "1,3",   label: "vdW" },
};
