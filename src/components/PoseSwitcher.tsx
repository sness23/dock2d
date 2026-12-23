interface PoseSwitcherProps {
  poses: { pose_id: string; confidence: number | null }[];
  index: number;
  onChange: (i: number) => void;
}

export function PoseSwitcher({ poses, index, onChange }: PoseSwitcherProps) {
  if (poses.length <= 1) return null;
  const current = poses[index]!;
  return (
    <div className="pose-switcher">
      <button onClick={() => onChange((index - 1 + poses.length) % poses.length)} aria-label="Previous pose">
        ‹
      </button>
      <span className="pose-label">
        Pose {index + 1}/{poses.length} · <code>{current.pose_id}</code>
        {current.confidence != null && <em> ({current.confidence.toFixed(2)})</em>}
      </span>
      <button onClick={() => onChange((index + 1) % poses.length)} aria-label="Next pose">
        ›
      </button>
    </div>
  );
}
