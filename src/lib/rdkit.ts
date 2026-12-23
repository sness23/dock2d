// Lazy loader for the RDKit-JS WASM module.
// The npm package ships `dist/RDKit_minimal.js` + `.wasm`; we re-export
// them as a static promise so callers don't have to think about init order.

import type { RDKitModule } from "@rdkit/rdkit";

// We serve the RDKit-JS loader + WASM from /rdkit/ (copied into Vite's
// `public/` from node_modules at install time — see scripts/copy-rdkit.sh
// and the postinstall hook in package.json). No CDN dependency.

let cached: Promise<RDKitModule> | null = null;

export function loadRDKit(): Promise<RDKitModule> {
  if (cached) return cached;
  cached = new Promise<RDKitModule>((resolve, reject) => {
    if (window.initRDKitModule) {
      window
        .initRDKitModule({ locateFile: (f: string) => `/rdkit/${f}` })
        .then(resolve)
        .catch(reject);
      return;
    }
    const script = document.createElement("script");
    script.src = "/rdkit/RDKit_minimal.js";
    script.async = true;
    script.onload = () => {
      if (!window.initRDKitModule) {
        reject(new Error("RDKit script loaded but initRDKitModule missing"));
        return;
      }
      window
        .initRDKitModule({ locateFile: (f: string) => `/rdkit/${f}` })
        .then(resolve)
        .catch(reject);
    };
    script.onerror = () =>
      reject(new Error("Failed to load /rdkit/RDKit_minimal.js — run scripts/copy-rdkit.sh"));
    document.head.appendChild(script);
  });
  return cached;
}
