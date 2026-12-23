// Landrum dummy-atom layout trick (research/03-algorithms.md §3 Option 1).
//
// For each contact, add a dummy atom bonded to the ligand contact atom
// with bond order ZERO, then call Compute2DCoords. RDKit places the
// dummies around the periphery of the ligand for us.
//
// We then parse the resulting MOL block to read out (a) the 2D atom
// coords for the ligand and (b) the 2D positions of each dummy = where
// to anchor that residue glyph.

import type { RDKitModule } from "@rdkit/rdkit";
import type { Contact } from "../types";
import { residueKey } from "../types";

export interface LigandAtomPos {
  idx: number; // original ligand atom index
  element: string;
  x: number;
  y: number;
}

export interface LigandBond {
  begin: number; // original ligand atom index
  end: number;
  order: number; // 1, 2, 3, or 4 (aromatic)
}

export interface ResidueAnchor {
  key: string; // residueKey()
  ligandAtomIdx: number; // which ligand atom it bonds to
  x: number;
  y: number;
}

export interface LayoutResult {
  ligandAtoms: LigandAtomPos[];
  ligandBonds: LigandBond[];
  residueAnchors: ResidueAnchor[];
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  // SVG produced by RDKit for the ligand alone — handy for hover detail
  // but `dock2d` renders the ligand from `ligandAtoms`/`ligandBonds`
  // directly so we can style atoms.
  ligandSvg: string;
}

const DUMMY_ELEMENT = "*"; // RDKit will emit element 0 ("*") for dummy atoms

/**
 * Compute the 2D layout for a ligand + a set of residue contacts.
 *
 * `molBlock` is a V2000 MOL block describing the ligand (with or without
 * pre-computed 2D coords; we recompute). `contacts` is the list of
 * (ligand_atom_idx, residue) pairs that should get a residue glyph.
 * Multiple contacts to the same residue are collapsed into a single
 * anchor (positioned at the geometric centroid of their contact atoms).
 */
export function computeLayout(rdkit: RDKitModule, molBlock: string, contacts: Contact[]): LayoutResult {
  // Group contacts by residueKey so each residue gets exactly one anchor.
  const byResidue = new Map<string, Contact[]>();
  for (const c of contacts) {
    const k = residueKey(c.residue);
    const arr = byResidue.get(k) ?? [];
    arr.push(c);
    byResidue.set(k, arr);
  }

  // 1. Parse the ligand and read its atom count.
  const ligand = rdkit.get_mol(molBlock);
  if (!ligand) throw new Error("RDKit failed to parse ligand MOL block");

  // 2. Build a modified MOL block by appending one dummy atom per residue
  //    and one zero-order bond per dummy. Easier than RDKit's
  //    RWMol-edit API in WASM (which exposes only get_rwmol but limited
  //    edit ops in MinimalLib).
  //
  //    Pattern: regenerate the MOL block with the dummies appended at
  //    the centroid 3D position of the ligand atoms they bond to, then
  //    call set_new_coords() / Compute2DCoords (via get_mol on an edited
  //    block). MinimalLib exposes `get_new_coords()` for this purpose.

  // Extract counts and lines from the original mol block.
  const lines = molBlock.split("\n");
  // V2000 counts line is line index 3 (0-based) — "  AA  BB ..." format.
  const countsLine = lines[3];
  if (!countsLine || countsLine.length < 6) {
    ligand.delete();
    throw new Error("Malformed MOL block: missing V2000 counts line");
  }
  const origNAtoms = parseInt(countsLine.slice(0, 3), 10);
  const origNBonds = parseInt(countsLine.slice(3, 6), 10);
  if (Number.isNaN(origNAtoms) || Number.isNaN(origNBonds)) {
    ligand.delete();
    throw new Error("Malformed MOL block: cannot parse counts");
  }

  const atomLines = lines.slice(4, 4 + origNAtoms);
  const bondLines = lines.slice(4 + origNAtoms, 4 + origNAtoms + origNBonds);
  const tail = lines.slice(4 + origNAtoms + origNBonds);

  const residueKeys = Array.from(byResidue.keys());

  // Compute centroid for each residue's contact atoms — used as the
  // dummy's 3D position so RDKit's initial layout puts it on the right
  // side of the ligand before Compute2DCoords kicks in.
  const newAtomLines: string[] = [];
  const newBondLines: string[] = [];
  residueKeys.forEach((rk, i) => {
    const cs = byResidue.get(rk)!;
    let cx = 0, cy = 0, cz = 0;
    for (const c of cs) {
      const al = atomLines[c.ligand_atom_idx];
      if (!al) continue;
      cx += parseFloat(al.slice(0, 10));
      cy += parseFloat(al.slice(10, 20));
      cz += parseFloat(al.slice(20, 30));
    }
    cx /= cs.length; cy /= cs.length; cz /= cs.length;
    // V2000 atom line: 10.4f 10.4f 10.4f 1x A3 0 0 0 0 0 0 0 0 0 0 0 0
    newAtomLines.push(formatAtomLine(cx, cy, cz, DUMMY_ELEMENT));
    // Bond order 0 → "zero-order bond" per Landrum's recipe.
    // V2000 bond line: aaa(begin) bbb(end) ttt(type) sss(stereo) ...
    // RDKit accepts 0 as the bond type for query / zero-order bonds.
    // Atom indices in MOL blocks are 1-based.
    const beginIdx1 = cs[0]!.ligand_atom_idx + 1;
    const endIdx1 = origNAtoms + i + 1;
    newBondLines.push(formatBondLine(beginIdx1, endIdx1, 0));
  });

  const newCountsLine = formatCountsLine(origNAtoms + residueKeys.length, origNBonds + residueKeys.length);
  const newMolBlock = [
    lines[0] ?? "",
    lines[1] ?? "  dock2d",
    lines[2] ?? "",
    newCountsLine,
    ...atomLines,
    ...newAtomLines,
    ...bondLines,
    ...newBondLines,
    ...tail,
  ].join("\n");

  // 3. Parse the augmented block and Compute2DCoords.
  const augmented = rdkit.get_mol(newMolBlock);
  if (!augmented) {
    ligand.delete();
    throw new Error("RDKit failed to parse augmented MOL block (dummies)");
  }
  // get_new_coords() recomputes 2D coords in-place.
  augmented.set_new_coords(true);

  // 4. Read coords back. MinimalLib exposes get_molblock() — we re-parse
  //    the atom lines to get (x, y).
  const laidOut = augmented.get_molblock();
  const ll = laidOut.split("\n");
  const cl = ll[3]!;
  const totalAtoms = parseInt(cl.slice(0, 3), 10);
  const atomCoords: { x: number; y: number; element: string }[] = [];
  for (let i = 0; i < totalAtoms; i++) {
    const al = ll[4 + i]!;
    atomCoords.push({
      x: parseFloat(al.slice(0, 10)),
      y: parseFloat(al.slice(10, 20)),
      element: al.slice(31, 34).trim(),
    });
  }

  // 5. Split back into ligand atoms vs residue dummies.
  const ligandAtoms: LigandAtomPos[] = [];
  for (let i = 0; i < origNAtoms; i++) {
    const a = atomCoords[i]!;
    ligandAtoms.push({ idx: i, element: a.element, x: a.x, y: a.y });
  }
  const residueAnchors: ResidueAnchor[] = residueKeys.map((rk, i) => {
    const a = atomCoords[origNAtoms + i]!;
    const cs = byResidue.get(rk)!;
    return { key: rk, ligandAtomIdx: cs[0]!.ligand_atom_idx, x: a.x, y: a.y };
  });

  // 6. Read original ligand bonds (we kept their indices unchanged).
  const ligandBonds: LigandBond[] = [];
  for (let i = 0; i < origNBonds; i++) {
    const bl = bondLines[i]!;
    ligandBonds.push({
      begin: parseInt(bl.slice(0, 3), 10) - 1,
      end: parseInt(bl.slice(3, 6), 10) - 1,
      order: parseInt(bl.slice(6, 9), 10),
    });
  }

  // 7. Bounding box.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const a of atomCoords) {
    if (a.x < minX) minX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.x > maxX) maxX = a.x;
    if (a.y > maxY) maxY = a.y;
  }

  // 8. Pull a clean SVG for fallback rendering / debug.
  const ligandSvg = ligand.get_svg();

  ligand.delete();
  augmented.delete();

  return { ligandAtoms, ligandBonds, residueAnchors, bbox: { minX, minY, maxX, maxY }, ligandSvg };
}

function pad(s: string, width: number, right = false): string {
  return right ? s.padEnd(width, " ") : s.padStart(width, " ");
}

function formatAtomLine(x: number, y: number, z: number, element: string): string {
  // V2000 atom line, 3x F10.4 then " " then A3 left-justified, then trailing zeros.
  return (
    pad(x.toFixed(4), 10) +
    pad(y.toFixed(4), 10) +
    pad(z.toFixed(4), 10) +
    " " +
    pad(element, 3, true) +
    " 0  0  0  0  0  0  0  0  0  0  0  0"
  );
}

function formatBondLine(begin: number, end: number, order: number): string {
  return pad(String(begin), 3) + pad(String(end), 3) + pad(String(order), 3) + "  0";
}

function formatCountsLine(nAtoms: number, nBonds: number): string {
  return pad(String(nAtoms), 3) + pad(String(nBonds), 3) + "  0  0  0  0  0  0  0  0999 V2000";
}
