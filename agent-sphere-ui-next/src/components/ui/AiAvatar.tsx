const ORBIT_ROTATIONS = [0, 60, 120] as const;

interface AiAvatarProps {
  className?: string;
}

export function AiAvatar({ className }: AiAvatarProps) {
  return (
    <span className={`ai-avatar ${className || ''}`} aria-hidden="true">
      <svg viewBox="0 0 32 32" role="presentation">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        >
          {ORBIT_ROTATIONS.map((angle) => (
            <ellipse
              key={angle}
              cx="16"
              cy="16"
              rx="9"
              ry="4.4"
              transform={`rotate(${angle} 16 16)`}
            />
          ))}
        </g>
        <circle cx="16" cy="16" r="1.35" fill="currentColor" />
      </svg>
    </span>
  );
}
