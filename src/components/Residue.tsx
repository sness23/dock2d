import { useCallback, useRef } from "react";
import { residueType, RESIDUE_FILL, RESIDUE_TEXT } from "../lib/colors";

interface ResidueProps {
  name: string;
  seq: number;
  chain: string;
  cx: number;
  cy: number;
  r?: number;
  showChain?: boolean;
  onPointerDown?: (e: React.PointerEvent<SVGGElement>) => void;
  isDragging?: boolean;
}

export function Residue({ name, seq, chain, cx, cy, r = 22, showChain = false, onPointerDown, isDragging }: ResidueProps) {
  const ref = useRef<SVGGElement>(null);
  const type = residueType(name);
  const fill = RESIDUE_FILL[type];
  const text = RESIDUE_TEXT[type];
  const label = showChain ? `${name}${seq}${chain}` : `${name}${seq}`;

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>) => {
      onPointerDown?.(e);
    },
    [onPointerDown],
  );

  return (
    <g
      ref={ref}
      transform={`translate(${cx}, ${cy})`}
      style={{ cursor: onPointerDown ? "grab" : "default", touchAction: "none" }}
      onPointerDown={handlePointerDown}
    >
      <title>{`${name} ${seq} (chain ${chain})`}</title>
      <circle r={r} fill={fill} stroke={isDragging ? "#1a1a2e" : "#ffffff"} strokeWidth={isDragging ? 2 : 1.5} />
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={11}
        fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
        fontWeight={600}
        fill={text}
        style={{ pointerEvents: "none", userSelect: "none" }}
      >
        {label}
      </text>
    </g>
  );
}
