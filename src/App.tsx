import { useState } from "react";
import { Diagram } from "./components/Diagram";
import { PoseSwitcher } from "./components/PoseSwitcher";
import { FIXTURE_1CBS } from "./fixtures/1cbs";
import { fetchContacts } from "./lib/api";
import type { ContactsResponse } from "./types";

export function App() {
  const [data, setData] = useState<ContactsResponse>(FIXTURE_1CBS);
  const [poseIndex, setPoseIndex] = useState(0);
  const [pdbInput, setPdbInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  async function loadPdb(): Promise<void> {
    if (!pdbInput.trim()) return;
    setFetching(true);
    setFetchError(null);
    try {
      const res = await fetchContacts(pdbInput.trim());
      setData(res);
      setPoseIndex(0);
    } catch (e) {
      setFetchError((e as Error).message);
    } finally {
      setFetching(false);
    }
  }

  function loadFixture(): void {
    setData(FIXTURE_1CBS);
    setPoseIndex(0);
    setFetchError(null);
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>
          dock2d <span className="version">v0</span>
        </h1>
        <div className="header-controls">
          <input
            type="text"
            placeholder="PDB id (e.g. 1cbs)"
            value={pdbInput}
            onChange={(e) => setPdbInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") loadPdb();
            }}
            maxLength={4}
            disabled={fetching}
          />
          <button onClick={loadPdb} disabled={fetching || !pdbInput.trim()}>
            {fetching ? "Loading…" : "Load"}
          </button>
          <button onClick={loadFixture} className="secondary">
            Fixture (1CBS)
          </button>
        </div>
      </header>

      {fetchError && (
        <div className="error-banner">
          <strong>Backend error:</strong> {fetchError}
          <br />
          <small>Is the dock2d server running on <code>:8765</code>? See <code>server/README.md</code>.</small>
        </div>
      )}

      <main className="app-main">
        <div className="diagram-meta">
          <span>
            <strong>{data.pdb_id.toUpperCase()}</strong> · ligand{" "}
            <code>{data.ligand.resname}</code> chain {data.ligand.chain}
          </span>
          <PoseSwitcher
            poses={data.poses.map((p) => ({ pose_id: p.pose_id, confidence: p.confidence }))}
            index={poseIndex}
            onChange={setPoseIndex}
          />
        </div>
        <Diagram data={data} poseIndex={poseIndex} />
      </main>

      <footer className="app-footer">
        <Legend />
        <span className="footer-meta">
          Cutoffs: H-bond ≤ {data.meta.cutoffs.hbond_da} Å · hydrophobic ≤ {data.meta.cutoffs.hydrophobic} Å · salt
          bridge ≤ {data.meta.cutoffs.salt_bridge} Å · detector{" "}
          <code>{data.meta.detector}/{data.meta.detector_version}</code>
        </span>
      </footer>
    </div>
  );
}

function Legend() {
  const items: { kind: string; label: string }[] = [
    { kind: "hbond", label: "H-bond" },
    { kind: "polar_contact", label: "polar" },
    { kind: "salt_bridge", label: "salt bridge" },
    { kind: "pi_stack", label: "π-stack" },
    { kind: "hydrophobic", label: "hydrophobic" },
    { kind: "vdw", label: "vdW" },
  ];
  return (
    <div className="legend">
      {items.map((it) => (
        <span key={it.kind} className={`legend-item legend-${it.kind}`}>
          <svg width="28" height="8" viewBox="0 0 28 8">
            <line x1="0" y1="4" x2="28" y2="4" />
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  );
}
