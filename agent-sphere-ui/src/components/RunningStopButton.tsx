import { Button } from 'antd';
import type { CSSProperties, MouseEventHandler } from 'react';

/**
 * Historical sender loading glyph: a rotating ring with a stop square in the middle.
 * Used as the icon-only running/stop control so no "Running" label is rendered.
 */
function StopLoadingIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1000 1000"
      xmlns="http://www.w3.org/2000/svg"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect
        fill="currentColor"
        height="250"
        rx="24"
        ry="24"
        width="250"
        x="375"
        y="375"
      />
      <circle
        cx="500"
        cy="500"
        fill="none"
        r="450"
        stroke="currentColor"
        strokeWidth="100"
        opacity="0.45"
      />
      <circle
        cx="500"
        cy="500"
        fill="none"
        r="450"
        stroke="currentColor"
        strokeWidth="100"
        strokeDasharray="600 9999999"
      >
        <animateTransform
          attributeName="transform"
          dur="1s"
          from="0 500 500"
          repeatCount="indefinite"
          to="360 500 500"
          type="rotate"
        />
      </circle>
    </svg>
  );
}

export interface RunningStopButtonProps {
  stopping?: boolean;
  title: string;
  onClick?: MouseEventHandler<HTMLElement>;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/** Icon-only circular stop/loading button matching the historical Sender loading style. */
export function RunningStopButton({
  stopping = false,
  title,
  onClick,
  size = 28,
  className,
  style,
}: RunningStopButtonProps) {
  return (
    <Button
      className={className}
      color="primary"
      variant="text"
      shape="circle"
      title={title}
      aria-label={title}
      disabled={stopping}
      onClick={onClick}
      style={{
        width: size,
        height: size,
        minWidth: size,
        padding: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...style,
      }}
      icon={<StopLoadingIcon size={Math.round(size * 0.56)} />}
    />
  );
}
