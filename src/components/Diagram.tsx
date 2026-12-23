import { useEffect, useMemo, useRef, useState } from "react";
import type { ContactsResponse, Pose } from "../types";
import { residueKey } from "../types";
import { loadRDKit } from "../lib/rdkit";
import { computeLayout, type LayoutResult } from "../lib/layout";
import { Residue } from "./Residue";
import { ContactLine } from "./ContactLine";
import { PocketOutline } from "./PocketOutline";

interface DiagramProps {
  data: ContactsResponse;
  poseIndex: number;
}

// Scale Å → SVG units. Anchors out from the layout engine are in Å.
const SCALE = 38;
const RESIDUE_RING_PADDING = 70; // extra distance from ligand atom to residue disk center

// Per-residue user-applied drag offsets, keyed by ligand resname + residue key.
type DragOffsets = Record<string, { dx: number; dy: number }>;

function storageKey(pdbId: string, resname: string): string {
  return `dock2d:layout:${pdbId}:${resname}`;
}

function loadOffsets(pdbId: string, resname: string): DragOffsets {
  try {
    const raw = localStorage.getItem(storageKey(pdbId, resname));
    if (!raw) return {};
    return JSON.parse(raw) as DragOffsets;
  } catch {
    return {};
  }
}

function saveOffsets(pdbId: string, resname: string, offsets: DragOffsets): void {
  try {
    localStorage.setItem(storageKey(pdbId, resname), JSON.stringify(offsets));
  } catch {
    // ignore quota errors — drag is best-effort
  }
}

export function Diagram({ data, poseIndex }: DiagramProps) {
  const pose: Pose | undefined = data.poses[poseIndex];
  const [layout, setLayout] = useState<LayoutResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [offsets, setOffsets] = useState<DragOffsets>(() => loadOffsets(data.pdb_id, data.ligand.resname));
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Recompute layout when the pose or ligand changes.
  useEffect(() => {
    if (!pose || !data.ligand.mol_block) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadRDKit()
      .then((rdkit) => {
        if (cancelled) return;
        const result = computeLayout(rdkit, data.ligand.mol_block!, pose.contacts);
        if (!cancelled) {
          setLayout(result);
          setLoading(false);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [data.ligand.mol_block, pose]);

  // Reload offsets when ligand changes.
  useEffect(() => {
    setOffsets(loadOffsets(data.pdb_id, data.ligand.resname));
  }, [data.pdb_id, data.ligand.resname]);

  // Place residue centers further out from the ligand than the raw
  // anchor — anchors come from RDKit's dummy atoms which sit at typical
  // bond length. We want them on the perimeter of the pocket.
  const residuePositions = useMemo(() => {
    if (!layout) return new Map<string, { x: number; y: number; ligandAtomIdx: number }>();
    const m = new Map<string, { x: number; y: number; ligandAtomIdx: number }>();
    const cx = (layout.bbox.minX + layout.bbox.maxX) / 2;
    const cy = (layout.bbox.minY + layout.bbox.maxY) / 2;
    for (const a of layout.residueAnchors) {
      const dx = a.x - cx;
      const dy = a.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      // Push out from anchor along the radial direction by ~1 Å worth of
      // padding (in Å). This is added on top of the SVG-space padding
      // below.
      const x = (a.x + ux * 0.8) * SCALE;
      const y = -(a.y + uy * 0.8) * SCALE; // flip Y for SVG
      const off = offsets[a.key] ?? { dx: 0, dy: 0 };
      m.set(a.key, { x: x + off.dx, y: y + off.dy, ligandAtomIdx: a.ligandAtomIdx });
    }
    return m;
  }, [layout, offsets]);

  if (!pose) return <div className="empty">No poses available.</div>;
  if (error) return <div className="error">RDKit error: {error}</div>;
  if (loading || !layout) return <div className="loading">Loading RDKit + computing layout…</div>;

  // SVG coordinate system: ligand atoms and residue centers are in Å×SCALE.
  // We compute a viewBox that contains everything + padding.
  const allX: number[] = [];
  const allY: number[] = [];
  for (const a of layout.ligandAtoms) {
    allX.push(a.x * SCALE);
    allY.push(-a.y * SCALE);
  }
  for (const p of residuePositions.values()) {
    allX.push(p.x);
    allY.push(p.y);
  }
  const PAD = RESIDUE_RING_PADDING;
  const minX = Math.min(...allX) - PAD;
  const minY = Math.min(...allY) - PAD;
  const maxX = Math.max(...allX) + PAD;
  const maxY = Math.max(...allY) + PAD;
  const w = maxX - minX;
  const h = maxY - minY;

  // Pointer-driven drag.
  function handleResiduePointerDown(key: string, e: React.PointerEvent<SVGGElement>): void {
    if (!svgRef.current) return;
    e.preventDefault();
    const startPos = residuePositions.get(key);
    if (!startPos) return;
    setDraggingKey(key);
    // Convert pointer to SVG user-space coords.
    const pt = svgRef.current.createSVGPoint();
    const ctm = svgRef.current.getScreenCTM();
    if (!ctm) return;
    const startInverse = ctm.inverse();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const startSvg = pt.matrixTransform(startInverse);
    const startOffset = offsets[key] ?? { dx: 0, dy: 0 };

    function onMove(ev: PointerEvent): void {
      if (!svgRef.current) return;
      const ctm2 = svgRef.current.getScreenCTM();
      if (!ctm2) return;
      const p = svgRef.current.createSVGPoint();
      p.x = ev.clientX;
      p.y = ev.clientY;
      const here = p.matrixTransform(ctm2.inverse());
      const ndx = startOffset.dx + (here.x - startSvg.x);
      const ndy = startOffset.dy + (here.y - startSvg.y);
      setOffsets((prev) => ({ ...prev, [key]: { dx: ndx, dy: ndy } }));
    }
    function onUp(): void {
      setDraggingKey(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      // Persist after drag end.
      setOffsets((latest) => {
        saveOffsets(data.pdb_id, data.ligand.resname, latest);
        return latest;
      });
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function resetLayout(): void {
    setOffsets({});
    try {
      localStorage.removeItem(storageKey(data.pdb_id, data.ligand.resname));
    } catch {
      // ignore
    }
  }

  return (
    <div className="diagram-container">
      <svg
        ref={svgRef}
        className="diagram-svg"
        viewBox={`${minX} ${minY} ${w} ${h}`}
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`Protein-ligand interaction diagram for ${data.pdb_id} ${data.ligand.resname}`}
      >
        <PocketOutline
          ligandAtoms={layout.ligandAtoms.map((a) => ({ x: a.x * SCALE, y: -a.y * SCALE }))}
          padding={26}
        />

        {/* Contact lines first so they sit under ligand atoms and residue disks */}
        {pose.contacts.map((c, i) => {
          const key = residueKey(c.residue);
          const pos = residuePositions.get(key);
          if (!pos) return null;
          const la = layout.ligandAtoms[c.ligand_atom_idx];
          if (!la) return null;
          return (
            <ContactLine
              key={i}
              ligandX={la.x * SCALE}
              ligandY={-la.y * SCALE}
              residueX={pos.x}
              residueY={pos.y}
              residueRadius={22}
              kind={c.kind}
              contact={c}
            />
          );
        })}

        {/* Ligand bonds */}
        {layout.ligandBonds.map((b, i) => {
          const a1 = layout.ligandAtoms[b.begin];
          const a2 = layout.ligandAtoms[b.end];
          if (!a1 || !a2) return null;
          return (
            <BondLine key={i} x1={a1.x * SCALE} y1={-a1.y * SCALE} x2={a2.x * SCALE} y2={-a2.y * SCALE} order={b.order} />
          );
        })}

        {/* Ligand atom labels — only for non-carbons */}
        {layout.ligandAtoms.map((a) =>
          a.element === "C" ? null : (
            <g key={a.idx} transform={`translate(${a.x * SCALE}, ${-a.y * SCALE})`}>
              <circle r={9} fill="var(--bg)" stroke="none" />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={12}
                fontWeight={700}
                fontFamily="-apple-system, sans-serif"
                fill={elementColor(a.element)}
                style={{ pointerEvents: "none", userSelect: "none" }}
              >
                {a.element}
              </text>
            </g>
          ),
        )}

        {/* Residue disks (above lines + ligand) */}
        {Array.from(residuePositions.entries()).map(([key, pos]) => {
          const c = pose.contacts.find((c) => residueKey(c.residue) === key);
          if (!c) return null;
          return (
            <Residue
              key={key}
              name={c.residue.name}
              seq={c.residue.seq}
              chain={c.residue.chain}
              cx={pos.x}
              cy={pos.y}
              isDragging={draggingKey === key}
              onPointerDown={(e) => handleResiduePointerDown(key, e)}
            />
          );
        })}
      </svg>

      <div className="diagram-toolbar">
        <button onClick={resetLayout} disabled={Object.keys(offsets).length === 0}>
          Reset layout
        </button>
        <button onClick={() => exportSvg(svgRef.current, `${data.pdb_id}_${data.ligand.resname}_pose${poseIndex + 1}.svg`)}>
          Export SVG
        </button>
        <button onClick={() => exportPng(svgRef.current, `${data.pdb_id}_${data.ligand.resname}_pose${poseIndex + 1}.png`)}>
          Export PNG
        </button>
      </div>
    </div>
  );
}

function elementColor(el: string): string {
  switch (el) {
    case "N": return "#2c5fb8";
    case "O": return "#c0392b";
    case "S": return "#c69214";
    case "P": return "#d68910";
    case "F": return "#16a085";
    case "Cl": return "#1abc9c";
    case "Br": return "#a04000";
    case "I": return "#6c3483";
    default: return "#444";
  }
}

interface BondLineProps {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  order: number;
}

function BondLine({ x1, y1, x2, y2, order }: BondLineProps) {
  if (order === 2) {
    // Draw two parallel lines.
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len * 3;
    const ny = dx / len * 3;
    return (
      <g>
        <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} stroke="var(--ligand-bond)" strokeWidth={1.5} />
        <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} stroke="var(--ligand-bond)" strokeWidth={1.5} />
      </g>
    );
  }
  if (order === 3) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len * 3;
    const ny = dx / len * 3;
    return (
      <g>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ligand-bond)" strokeWidth={1.5} />
        <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} stroke="var(--ligand-bond)" strokeWidth={1.5} />
        <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} stroke="var(--ligand-bond)" strokeWidth={1.5} />
      </g>
    );
  }
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ligand-bond)" strokeWidth={1.7} strokeLinecap="round" />;
}

function exportSvg(svg: SVGSVGElement | null, filename: string): void {
  if (!svg) return;
  const xml = new XMLSerializer().serializeToString(svg);
  const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${xml}`], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportPng(svg: SVGSVGElement | null, filename: string): void {
  if (!svg) return;
  const xml = new XMLSerializer().serializeToString(svg);
  const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const vb = svg.viewBox.baseVal;
    const scale = 2; // retina
    const canvas = document.createElement("canvas");
    canvas.width = vb.width * scale;
    canvas.height = vb.height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue("--bg") || "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const pngUrl = URL.createObjectURL(blob);
      triggerDownload(pngUrl, filename);
      setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
    }, "image/png");
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
