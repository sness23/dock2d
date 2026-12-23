import { useState } from "react";
import type { Contact, InteractionKind } from "../types";
import { INTERACTION_STYLE } from "../lib/colors";

interface ContactLineProps {
  ligandX: number;
  ligandY: number;
  residueX: number;
  residueY: number;
  residueRadius: number;
  kind: InteractionKind;
  contact: Contact;
}

export function ContactLine({ ligandX, ligandY, residueX, residueY, residueRadius, kind, contact }: ContactLineProps) {
  const [hover, setHover] = useState(false);
  const style = INTERACTION_STYLE[kind];

  // Shorten the line so it terminates at the edge of the residue disk
  // rather than under it.
  const dx = residueX - ligandX;
  const dy = residueY - ligandY;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  const ux = dx / len;
  const uy = dy / len;
  const endX = residueX - ux * (residueRadius + 1);
  const endY = residueY - uy * (residueRadius + 1);

  const tooltipLabel =
    `${style.label} · ${contact.residue.name}${contact.residue.seq}/${contact.residue.atom} · ${contact.distance.toFixed(2)} Å` +
    (contact.angle != null ? ` · ${contact.angle.toFixed(0)}°` : "");

  return (
    <g onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <title>{tooltipLabel}</title>
      <line
        x1={ligandX}
        y1={ligandY}
        x2={endX}
        y2={endY}
        stroke={style.stroke}
        strokeWidth={hover ? style.strokeWidth + 1 : style.strokeWidth}
        strokeDasharray={style.dasharray ?? undefined}
        strokeLinecap="round"
        opacity={hover ? 1 : 0.85}
      />
    </g>
  );
}
