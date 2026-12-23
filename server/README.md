# dock2d backend

Single-file Python HTTP server that fetches a PDB, detects
protein–ligand contacts, and emits the dock2d JSON schema (see
`../src/types.ts`).

## Install

Two dependencies:

```bash
pip install biopython rdkit
```

(RDKit is optional — without it, the response still works but
`ligand.mol_block` and `ligand.smiles` will be null, so the frontend
falls back to coord-only rendering.)

## Run

```bash
python3 dock2d_server.py --port 8765
```

The Vite dev server proxies `/api/*` to `127.0.0.1:8765`, so the
frontend can just call `/api/contacts?pdb=1cbs` from
`http://localhost:5173`.

## Smoke test

```bash
curl 'http://127.0.0.1:8765/healthz'
curl 'http://127.0.0.1:8765/api/contacts?pdb=1cbs' | python3 -m json.tool | head -40
```

## Endpoints

- `GET /healthz` → `{"ok": true, "version": "..."}`.
- `GET /api/contacts?pdb=<id>[&ligand=<resname>]` → full ContactsResponse JSON.

## Cache

PDB files are cached at `~/.cache/dock2d/` by default (override with
`--cache PATH`). First fetch is over the network; subsequent requests
for the same PDB are local.

## Cutoffs

All in `dock2d_server.py` `CUTOFFS` dict — match
`research/03-algorithms.md`. To tweak, change the dict and restart.
