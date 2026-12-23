#!/usr/bin/env bash
# Copy RDKit-JS WASM + loader from node_modules into Vite's public/ dir.
# Run automatically via the `postinstall` script in package.json.
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
src="$here/node_modules/@rdkit/rdkit/dist"
dst="$here/public/rdkit"

if [ ! -d "$src" ]; then
  echo "RDKit not installed yet — skipping copy. Run 'npm install' first." >&2
  exit 0
fi

mkdir -p "$dst"
cp -f "$src/RDKit_minimal.js" "$src/RDKit_minimal.wasm" "$dst/"
echo "RDKit copied to public/rdkit/ ($(du -sh "$dst" | cut -f1))"
