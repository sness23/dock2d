// Convex hull + padding to draw a uniform-gray pocket outline behind
// the ligand. Maestro/Rowan compute this from contacts + 5 Å neighbors;
// v0 uses just the ligand atoms expanded by a fixed padding. Good
// enough to read as "this is the binding-pocket boundary" without the
// extra residue data path.

interface PocketOutlineProps {
  ligandAtoms: { x: number; y: number }[];
  padding: number;
}

export function PocketOutline({ ligandAtoms, padding }: PocketOutlineProps) {
  if (ligandAtoms.length < 3) return null;
  const hull = convexHull(ligandAtoms);
  if (hull.length < 3) return null;
  const expanded = expandHull(hull, padding);
  const d = smoothPath(expanded);
  return (
    <path
      d={d}
      fill="var(--pocket-fill)"
      stroke="var(--pocket-stroke)"
      strokeWidth={1.5}
      strokeLinejoin="round"
    />
  );
}

function convexHull(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  if (sorted.length < 2) return sorted;
  const lower: { x: number; y: number }[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: { x: number; y: number }[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

function cross(o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function expandHull(hull: { x: number; y: number }[], padding: number): { x: number; y: number }[] {
  const cx = hull.reduce((s, p) => s + p.x, 0) / hull.length;
  const cy = hull.reduce((s, p) => s + p.y, 0) / hull.length;
  return hull.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / len) * padding, y: p.y + (dy / len) * padding };
  });
}

function smoothPath(pts: { x: number; y: number }[]): string {
  // Catmull-Rom → cubic Bézier for a smooth closed curve.
  if (pts.length === 0) return "";
  const n = pts.length;
  const parts: string[] = [`M ${pts[0]!.x.toFixed(2)} ${pts[0]!.y.toFixed(2)}`];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]!;
    const p1 = pts[i]!;
    const p2 = pts[(i + 1) % n]!;
    const p3 = pts[(i + 2) % n]!;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    parts.push(`C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`);
  }
  parts.push("Z");
  return parts.join(" ");
}
