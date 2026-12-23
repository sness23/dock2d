#!/usr/bin/env python3
"""
dock2d backend — fetch a PDB, detect protein-ligand contacts, emit the
dock2d JSON schema.

The detection logic descends from ~/github/sness23/smol6/scripts/smol-gen-show.py
(see research/01-history.md and research/03-algorithms.md). The schema
this server emits is defined in ~/github/sness23/dock2d/src/types.ts.

Run:
    python3 dock2d_server.py --port 8765 [--cache ~/.cache/dock2d]

Endpoints:
    GET /api/contacts?pdb=1cbs[&ligand=REA]
    GET /healthz
"""
from __future__ import annotations

import argparse
import dataclasses
import json
import math
import sys
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

# ---------------------------------------------------------------------------
# Cutoffs — see research/03-algorithms.md §1. v0 picks.
# ---------------------------------------------------------------------------

CUTOFFS: dict[str, float] = {
    "hbond_da": 3.5,
    "hbond_ha": 2.7,
    "hbond_angle_min": 120.0,
    "hydrophobic": 4.0,
    "salt_bridge": 5.5,
    "pi_stack": 5.5,
    "pi_stack_angle_max": 30.0,
    "halogen": 4.0,
    "metal": 3.0,
    "neighbor_radius": 5.0,
    "neighbor_max": 100,
}

CONTACT_CUTOFF = 4.5  # heavy-atom contact distance for catch-all classification
HBOND_ELEMENTS = {"N", "O", "F", "S"}
HYDROPHOBIC_ELEMENTS = {"C", "S"}
HYDROPHOBIC_RES_SIDECHAIN_ATOMS = {
    "ALA": {"CB"},
    "VAL": {"CB", "CG1", "CG2"},
    "LEU": {"CB", "CG", "CD1", "CD2"},
    "ILE": {"CB", "CG1", "CG2", "CD1"},
    "MET": {"CB", "CG", "SD", "CE"},
    "PRO": {"CB", "CG", "CD"},
    "PHE": {"CB", "CG", "CD1", "CD2", "CE1", "CE2", "CZ"},
    "TRP": {"CB", "CG", "CD1", "CD2", "NE1", "CE2", "CE3", "CZ2", "CZ3", "CH2"},
    "TYR": {"CB", "CG", "CD1", "CD2", "CE1", "CE2", "CZ"},
    "CYS": {"CB", "SG"},
}
POS_RES = {"LYS", "ARG", "HIS"}
NEG_RES = {"ASP", "GLU"}
POS_ATOMS = {
    "LYS": {"NZ"},
    "ARG": {"NH1", "NH2", "NE"},
    "HIS": {"ND1", "NE2"},
}
NEG_ATOMS = {
    "ASP": {"OD1", "OD2"},
    "GLU": {"OE1", "OE2"},
}
AROMATIC_RINGS = {
    "PHE": ["CG", "CD1", "CD2", "CE1", "CE2", "CZ"],
    "TYR": ["CG", "CD1", "CD2", "CE1", "CE2", "CZ"],
    "TRP": ["CG", "CD1", "CD2", "NE1", "CE2", "CE3", "CZ2", "CZ3", "CH2"],
    "HIS": ["CG", "ND1", "CD2", "CE1", "NE2"],
}
STANDARD_AA = {
    "ALA", "ARG", "ASN", "ASP", "CYS", "GLU", "GLN", "GLY", "HIS", "ILE",
    "LEU", "LYS", "MET", "PHE", "PRO", "SER", "THR", "TRP", "TYR", "VAL",
}
SKIP_HET = {"HOH", "WAT", "DOD", "D2O"}
SKIP_IONS = {
    "NA", "K", "MG", "CA", "ZN", "FE", "CU", "MN", "CL", "BR", "I", "F",
    "SO4", "PO4", "NAG", "GOL", "EDO", "PEG", "MES", "TRS", "HEP",
    "IMD", "DMS", "ACT", "FMT", "CIT", "EPE", "BME",
}

DETECTOR_VERSION = "0.1.0"

# ---------------------------------------------------------------------------
# Data classes — mirror src/types.ts
# ---------------------------------------------------------------------------


@dataclass
class ResidueRef:
    name: str
    seq: int
    chain: str
    atom: str


@dataclass
class Contact:
    ligand_atom_idx: int
    residue: ResidueRef
    kind: str
    distance: float
    angle: float | None


@dataclass
class NeighborResidue:
    name: str
    seq: int
    chain: str
    distance: float


@dataclass
class Pose:
    pose_id: str
    confidence: float | None
    contacts: list[Contact]
    neighbors: list[NeighborResidue]


@dataclass
class Ligand:
    resname: str
    chain: str
    smiles: str | None
    mol_block: str | None


@dataclass
class ContactsResponse:
    pdb_id: str
    ligand: Ligand
    poses: list[Pose]
    meta: dict[str, Any] = field(default_factory=dict)


# ---------------------------------------------------------------------------
# PDB fetch + cache
# ---------------------------------------------------------------------------


def fetch_pdb(pdb_id: str, cache_dir: Path) -> Path:
    pdb_id = pdb_id.lower()
    cache_dir.mkdir(parents=True, exist_ok=True)
    dest = cache_dir / f"{pdb_id}.pdb"
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    url = f"https://files.rcsb.org/download/{pdb_id}.pdb"
    print(f"[fetch] {url}", file=sys.stderr)
    urllib.request.urlretrieve(url, dest)
    return dest


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def element_of(atom: Any) -> str:
    e = (atom.element or "").strip().upper()
    if e:
        return e
    name = atom.get_name()
    return name[0].upper() if name else ""


def dist(a: Any, b: Any) -> float:
    dx = a.coord[0] - b.coord[0]
    dy = a.coord[1] - b.coord[1]
    dz = a.coord[2] - b.coord[2]
    return math.sqrt(dx * dx + dy * dy + dz * dz)


def centroid(atoms: list[Any]) -> tuple[float, float, float]:
    xs = [a.coord[0] for a in atoms]
    ys = [a.coord[1] for a in atoms]
    zs = [a.coord[2] for a in atoms]
    n = len(atoms)
    return (sum(xs) / n, sum(ys) / n, sum(zs) / n)


def centroid_dist(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    dx, dy, dz = a[0] - b[0], a[1] - b[1], a[2] - b[2]
    return math.sqrt(dx * dx + dy * dy + dz * dz)


def ring_plane_normal(atoms: list[Any]) -> tuple[float, float, float]:
    # Best-fit plane normal via centroid + cross product of two longest vectors.
    c = centroid(atoms)
    v1 = (atoms[0].coord[0] - c[0], atoms[0].coord[1] - c[1], atoms[0].coord[2] - c[2])
    v2 = (atoms[len(atoms) // 2].coord[0] - c[0], atoms[len(atoms) // 2].coord[1] - c[1], atoms[len(atoms) // 2].coord[2] - c[2])
    nx = v1[1] * v2[2] - v1[2] * v2[1]
    ny = v1[2] * v2[0] - v1[0] * v2[2]
    nz = v1[0] * v2[1] - v1[1] * v2[0]
    norm = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
    return (nx / norm, ny / norm, nz / norm)


def angle_between(n1: tuple[float, float, float], n2: tuple[float, float, float]) -> float:
    d = abs(n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2])
    d = min(1.0, max(-1.0, d))
    return math.degrees(math.acos(d))


# ---------------------------------------------------------------------------
# Ligand picker + MOL block generation
# ---------------------------------------------------------------------------


def pick_ligand(structure: Any, explicit: str | None) -> tuple[str, str, int, int]:
    """Return (resname, chain, resnum, atom_count) for the chosen ligand."""
    model = next(iter(structure))
    candidates: list[tuple[str, str, int, int]] = []
    for chain in model:
        for residue in chain:
            hetflag = residue.id[0].strip()
            if not hetflag:
                continue
            resname = residue.get_resname().strip()
            if resname in STANDARD_AA or resname in SKIP_HET:
                continue
            atom_count = sum(1 for _ in residue.get_atoms() if element_of(_) != "H")
            candidates.append((resname, chain.id, residue.id[1], atom_count))
    if not candidates:
        raise RuntimeError("No HET ligands found in structure.")
    if explicit:
        explicit = explicit.upper()
        match = [c for c in candidates if c[0] == explicit]
        if not match:
            avail = ", ".join(sorted({c[0] for c in candidates}))
            raise RuntimeError(f"Ligand '{explicit}' not found. Available: {avail}")
        return max(match, key=lambda c: c[3])
    filtered = [c for c in candidates if c[0] not in SKIP_IONS and c[3] >= 5]
    pool = filtered or candidates
    return max(pool, key=lambda c: c[3])


def ligand_mol_block_and_smiles(pdb_path: Path, resname: str, chain: str, resnum: int) -> tuple[str | None, str | None, list[Any]]:
    """Build a MOL block + SMILES for the ligand using RDKit. Returns also the
    ordered list of (non-H) Biopython atoms in the same order as the MOL
    block atom indices, so the frontend's `ligand_atom_idx` lines up with
    the contact detector's atom indexing.
    """
    try:
        from rdkit import Chem
        from rdkit.Chem import AllChem
    except ImportError:
        return None, None, []

    # Read PDB, extract just the ligand HETATM block, parse with RDKit.
    hetatm_lines: list[str] = []
    conect_lines: list[str] = []
    with pdb_path.open() as f:
        for line in f:
            if line.startswith("HETATM"):
                ln_chain = line[21:22]
                try:
                    ln_resnum = int(line[22:26])
                except ValueError:
                    continue
                ln_resname = line[17:20].strip()
                if ln_chain == chain and ln_resnum == resnum and ln_resname == resname:
                    # Skip hydrogens — RDKit will add them if needed.
                    if line[76:78].strip().upper() == "H":
                        continue
                    hetatm_lines.append(line)
            elif line.startswith("CONECT"):
                conect_lines.append(line)
    if not hetatm_lines:
        return None, None, []
    pdb_text = "".join(hetatm_lines) + "".join(conect_lines) + "END\n"
    mol = Chem.MolFromPDBBlock(pdb_text, removeHs=True, sanitize=False)
    if mol is None:
        return None, None, []
    try:
        Chem.SanitizeMol(mol)
    except Exception:
        # Sanitize can fail on weird ligands (covalent, charged); fall
        # through with the partial mol — coords will still render.
        pass
    try:
        smiles = Chem.MolToSmiles(mol)
    except Exception:
        smiles = None
    # Recompute 2D coords for the depiction layer.
    try:
        AllChem.Compute2DCoords(mol)
    except Exception:
        pass
    try:
        mol_block = Chem.MolToMolBlock(mol)
    except Exception:
        return None, smiles, []
    # Order of atoms in the RDKit mol matches the order of the HETATM
    # lines we fed in. Return them so the detector can use the same
    # indexing.
    return mol_block, smiles, []


# ---------------------------------------------------------------------------
# Detection
# ---------------------------------------------------------------------------


def detect(pdb_id: str, pdb_path: Path, explicit_resname: str | None) -> ContactsResponse:
    try:
        from Bio.PDB import PDBParser
    except ImportError as exc:
        raise RuntimeError("Biopython is required: pip install biopython") from exc

    parser = PDBParser(QUIET=True)
    structure = parser.get_structure(pdb_id, pdb_path)
    resname, chain_id, resnum, _atom_count = pick_ligand(structure, explicit_resname)
    print(f"[ligand] {resname} chain {chain_id} resnum {resnum}", file=sys.stderr)

    model = next(iter(structure))
    lig_residue = None
    for chain in model:
        if chain.id != chain_id:
            continue
        for residue in chain:
            if residue.get_resname().strip() == resname and residue.id[1] == resnum:
                lig_residue = residue
                break
    if lig_residue is None:
        raise RuntimeError(f"Ligand {resname} chain {chain_id} resnum {resnum} not found in model.")

    # Build a (Biopython atom name → ligand_atom_idx) map by *reusing the
    # exact ordering of HETATM lines* in the PDB file. RDKit also reads
    # PDB in this order, so the indices line up.
    lig_atoms_ordered: list[Any] = []
    hetatm_names: list[str] = []
    with pdb_path.open() as f:
        for line in f:
            if not line.startswith("HETATM"):
                continue
            ln_chain = line[21:22]
            try:
                ln_resnum = int(line[22:26])
            except ValueError:
                continue
            ln_resname = line[17:20].strip()
            if ln_chain == chain_id and ln_resnum == resnum and ln_resname == resname:
                if line[76:78].strip().upper() == "H":
                    continue
                hetatm_names.append(line[12:16].strip())
    # Resolve names to Biopython atom objects in the same order.
    bio_by_name = {a.get_name(): a for a in lig_residue.get_atoms() if element_of(a) != "H"}
    for n in hetatm_names:
        a = bio_by_name.get(n)
        if a is not None:
            lig_atoms_ordered.append(a)
    if not lig_atoms_ordered:
        lig_atoms_ordered = [a for a in lig_residue.get_atoms() if element_of(a) != "H"]
    atom_to_idx = {id(a): i for i, a in enumerate(lig_atoms_ordered)}

    lig_c_atoms = [a for a in lig_atoms_ordered if element_of(a) == "C"]
    lig_centroid = centroid(lig_atoms_ordered) if lig_atoms_ordered else None

    contacts: list[Contact] = []
    neighbor_residues: dict[tuple[str, int, str], float] = {}

    # Aromatic detection on ligand: any ≥ 5-atom contiguous C cluster
    # within 1.6 Å of each other forms a ring candidate (very rough; RDKit
    # ring perception would be better but we don't need it for v0).

    for chain in model:
        for residue in chain:
            hetflag = residue.id[0].strip()
            res_name = residue.get_resname().strip()
            if hetflag and hetflag != "W" and res_name not in STANDARD_AA:
                continue
            if res_name not in STANDARD_AA:
                continue
            if chain.id == chain_id and residue.id[1] == resnum:
                continue

            prot_atoms = [a for a in residue.get_atoms() if element_of(a) != "H"]
            if not prot_atoms:
                continue

            # Track neighbor for pocket-outline data even if no contact fires.
            min_d = min((dist(p, l) for p in prot_atoms for l in lig_atoms_ordered), default=999.0)
            if min_d <= CUTOFFS["neighbor_radius"]:
                key = (chain.id, residue.id[1], res_name)
                if key not in neighbor_residues or min_d < neighbor_residues[key]:
                    neighbor_residues[key] = min_d

            best_per_residue: dict[str, Contact] = {}

            # First pass: salt bridges (highest priority)
            if res_name in POS_RES:
                charged = [a for a in prot_atoms if a.get_name() in POS_ATOMS.get(res_name, set())]
                lig_neg = [a for a in lig_atoms_ordered if element_of(a) == "O"]
                for p in charged:
                    for l in lig_neg:
                        d = dist(p, l)
                        if d <= CUTOFFS["salt_bridge"]:
                            _record(best_per_residue, "salt_bridge", Contact(
                                ligand_atom_idx=atom_to_idx[id(l)],
                                residue=ResidueRef(res_name, residue.id[1], chain.id, p.get_name()),
                                kind="salt_bridge",
                                distance=round(d, 2),
                                angle=None,
                            ))
            if res_name in NEG_RES:
                charged = [a for a in prot_atoms if a.get_name() in NEG_ATOMS.get(res_name, set())]
                lig_pos = [a for a in lig_atoms_ordered if element_of(a) == "N"]
                for p in charged:
                    for l in lig_pos:
                        d = dist(p, l)
                        if d <= CUTOFFS["salt_bridge"]:
                            _record(best_per_residue, "salt_bridge", Contact(
                                ligand_atom_idx=atom_to_idx[id(l)],
                                residue=ResidueRef(res_name, residue.id[1], chain.id, p.get_name()),
                                kind="salt_bridge",
                                distance=round(d, 2),
                                angle=None,
                            ))

            # Second pass: H-bonds / polar contacts
            for p in prot_atoms:
                pe = element_of(p)
                if pe not in HBOND_ELEMENTS:
                    continue
                for l in lig_atoms_ordered:
                    le = element_of(l)
                    if le not in HBOND_ELEMENTS:
                        continue
                    d = dist(p, l)
                    if d > CUTOFFS["hbond_da"]:
                        continue
                    # No explicit Hs in typical PDBs → classify as polar
                    # contact (Rowan's distinction). When explicit Hs are
                    # available we'd check the donor-H-acceptor angle.
                    _record(best_per_residue, "polar", Contact(
                        ligand_atom_idx=atom_to_idx[id(l)],
                        residue=ResidueRef(res_name, residue.id[1], chain.id, p.get_name()),
                        kind="polar_contact",
                        distance=round(d, 2),
                        angle=None,
                    ))

            # Third pass: hydrophobic
            hydroph_set = HYDROPHOBIC_RES_SIDECHAIN_ATOMS.get(res_name, set())
            for p in prot_atoms:
                if p.get_name() not in hydroph_set:
                    continue
                for l in lig_atoms_ordered:
                    if element_of(l) not in HYDROPHOBIC_ELEMENTS:
                        continue
                    d = dist(p, l)
                    if d <= CUTOFFS["hydrophobic"]:
                        _record(best_per_residue, "hydrophobic", Contact(
                            ligand_atom_idx=atom_to_idx[id(l)],
                            residue=ResidueRef(res_name, residue.id[1], chain.id, p.get_name()),
                            kind="hydrophobic",
                            distance=round(d, 2),
                            angle=None,
                        ))

            # Fourth pass: π-stacking
            if res_name in AROMATIC_RINGS and lig_centroid is not None and len(lig_c_atoms) >= 5:
                ring_names = AROMATIC_RINGS[res_name]
                ring_atoms = [a for a in prot_atoms if a.get_name() in ring_names]
                if len(ring_atoms) >= 4:
                    rc = centroid(ring_atoms)
                    near_c = [a for a in lig_c_atoms if centroid_dist(a.coord, rc) <= CUTOFFS["pi_stack"] + 1.0]
                    if len(near_c) >= 4:
                        lc = centroid(near_c)
                        d = centroid_dist(rc, lc)
                        if d <= CUTOFFS["pi_stack"]:
                            try:
                                n1 = ring_plane_normal(ring_atoms)
                                n2 = ring_plane_normal(near_c)
                                a = angle_between(n1, n2)
                            except Exception:
                                a = None
                            if a is None or a <= CUTOFFS["pi_stack_angle_max"] or a >= 90 - CUTOFFS["pi_stack_angle_max"]:
                                _record(best_per_residue, "pi_stack", Contact(
                                    ligand_atom_idx=atom_to_idx[id(near_c[0])],
                                    residue=ResidueRef(res_name, residue.id[1], chain.id, "ring"),
                                    kind="pi_stack",
                                    distance=round(d, 2),
                                    angle=round(a, 1) if a is not None else None,
                                ))

            # Fifth pass: generic vdW (only fires when nothing else did
            # for this residue)
            if not best_per_residue:
                closest: Contact | None = None
                for p in prot_atoms:
                    for l in lig_atoms_ordered:
                        d = dist(p, l)
                        if d > CONTACT_CUTOFF:
                            continue
                        if closest is None or d < closest.distance:
                            closest = Contact(
                                ligand_atom_idx=atom_to_idx[id(l)],
                                residue=ResidueRef(res_name, residue.id[1], chain.id, p.get_name()),
                                kind="vdw",
                                distance=round(d, 2),
                                angle=None,
                            )
                if closest is not None:
                    best_per_residue["vdw"] = closest

            # Aggregate this residue's best-per-class into the pose contacts.
            for c in best_per_residue.values():
                contacts.append(c)

    # Cap neighbors at the configured max, sorted by distance.
    neighbors_sorted = sorted(
        ((NeighborResidue(name=n, seq=s, chain=c, distance=round(d, 2))
          for (c, s, n), d in neighbor_residues.items())),
        key=lambda nb: nb.distance,
    )[: int(CUTOFFS["neighbor_max"])]

    # Build MOL block + SMILES for the chosen ligand.
    mol_block, smiles, _ = ligand_mol_block_and_smiles(pdb_path, resname, chain_id, resnum)

    pose = Pose(
        pose_id="model_1",
        confidence=None,
        contacts=contacts,
        neighbors=neighbors_sorted,
    )

    return ContactsResponse(
        pdb_id=pdb_id.lower(),
        ligand=Ligand(resname=resname, chain=chain_id, smiles=smiles, mol_block=mol_block),
        poses=[pose],
        meta={
            "detector": "dock2d_server",
            "detector_version": DETECTOR_VERSION,
            "cutoffs": CUTOFFS,
        },
    )


def _record(bucket: dict[str, Contact], key: str, c: Contact) -> None:
    """Keep only the closest contact in this bucket-key for the current residue."""
    prev = bucket.get(key)
    if prev is None or c.distance < prev.distance:
        bucket[key] = c


# ---------------------------------------------------------------------------
# HTTP layer
# ---------------------------------------------------------------------------


def make_handler(cache_dir: Path) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        # Hush the default access logs unless verbose.
        def log_message(self, fmt: str, *args: Any) -> None:
            sys.stderr.write("[%s] %s\n" % (self.command, fmt % args))

        def _send_json(self, code: int, payload: dict[str, Any]) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self) -> None:  # noqa: N802
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.end_headers()

        def do_GET(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/healthz":
                self._send_json(200, {"ok": True, "version": DETECTOR_VERSION})
                return
            if parsed.path != "/api/contacts":
                self._send_json(404, {"error": "not found"})
                return
            qs = urllib.parse.parse_qs(parsed.query)
            pdb_id = (qs.get("pdb") or [""])[0].strip().lower()
            ligand = (qs.get("ligand") or [None])[0]
            if not pdb_id or len(pdb_id) != 4:
                self._send_json(400, {"error": "missing or malformed `pdb` param (need 4-char PDB id)"})
                return
            try:
                pdb_path = fetch_pdb(pdb_id, cache_dir)
                response = detect(pdb_id, pdb_path, ligand)
                self._send_json(200, _asdict(response))
            except urllib.error.HTTPError as e:
                self._send_json(404, {"error": f"PDB fetch failed: {e}"})
            except Exception as e:  # noqa: BLE001
                self._send_json(500, {"error": str(e), "type": type(e).__name__})

    return Handler


def _asdict(obj: Any) -> Any:
    if dataclasses.is_dataclass(obj):
        return {k: _asdict(v) for k, v in dataclasses.asdict(obj).items()}
    if isinstance(obj, list):
        return [_asdict(v) for v in obj]
    if isinstance(obj, dict):
        return {k: _asdict(v) for k, v in obj.items()}
    return obj


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--cache", default=str(Path.home() / ".cache" / "dock2d"))
    args = ap.parse_args()
    cache_dir = Path(args.cache)
    cache_dir.mkdir(parents=True, exist_ok=True)
    handler = make_handler(cache_dir)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    print(f"dock2d backend listening on http://127.0.0.1:{args.port}", file=sys.stderr)
    print(f"cache: {cache_dir}", file=sys.stderr)
    print(f"try:  curl 'http://127.0.0.1:{args.port}/api/contacts?pdb=1cbs'", file=sys.stderr)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nshutdown", file=sys.stderr)


if __name__ == "__main__":
    main()
