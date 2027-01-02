const WORKING_DOTS = Array.from({ length: 9 }, (_, index) => ({
  key: `working-dot-${index}`,
  delay: `${index * 0.09}s`,
}));

export function WorkingIndicator({
  className,
}: {
  className?: string;
}) {
  return (
    <span
      className={`working-indicator${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      {WORKING_DOTS.map((dot) => (
        <span
          key={dot.key}
          className="working-indicator__dot"
          style={{ animationDelay: dot.delay }}
        />
      ))}
    </span>
  );
}
