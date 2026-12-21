import { useId } from 'react';

const DEFAULT_SIZE = 36;
const BRAND_MARK_COLOR = '#4D6BFF';
const MARK_TRANSFORM = 'translate(0.5 2.5) scale(0.92)';
const HEAD_TRANSFORM = 'translate(3 6) scale(0.88)';

export interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Unified AgentSphere brand mark: a curled sleeping fox whose large tail wraps
 * around its body to form a near-circle. Negative space defines the curled
 * posture, closed eye and inner ears while keeping the composition airy.
 */
export function BrandMark({
  size = DEFAULT_SIZE,
  className = '',
}: BrandMarkProps) {
  const idPrefix = useId().replace(/:/g, '');
  const maskId = `brand-mark-mask-${idPrefix}`;

  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <mask
          id={maskId}
          x="0"
          y="0"
          width="64"
          height="64"
          maskUnits="userSpaceOnUse"
        >
          <rect width="64" height="64" fill="#FFFFFF" />
          <g transform={HEAD_TRANSFORM}>
            <path
              d="M25 25C27.8 27.6 31.6 27.8 34.8 25.6"
              stroke="#000000"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M15.2 11.5L19.3 16.8L14.8 19.2Z" fill="#000000" />
            <path d="M26.4 13.2L26.9 17.6L23.4 17.8Z" fill="#000000" />
          </g>
          <path
            d="M39 21.5C43.5 25.5 45.5 31 44.5 36.8C43.5 42 40 46 35 48.8C36.8 45 37.5 40.8 37.2 36C36.8 30.8 36.5 25.8 39 21.5Z"
            fill="#000000"
          />
        </mask>
      </defs>
      <g transform={MARK_TRANSFORM}>
        <g fill={BRAND_MARK_COLOR} mask={`url(#${maskId})`}>
          <path d="M17 47C21 55.5 35 59 47 54.5C58 50 61.5 36 58.5 25C56 16 50 9.5 42 7.5C38 6.6 33.5 8.2 29 12C33 12.5 37.5 15.5 41 20C45.5 24.5 48 31 47.5 36C47 42 43 46.5 37.5 48.5C31 51 24 50 18 48Z" />
          <path d="M18 31C25 27 34 29 40 34C45.5 39 45 47 39.5 51C34 55 24 54 19.5 49C15.5 44 15 36 18 31Z" />
          <g transform={HEAD_TRANSFORM}>
            <path d="M39.5 32C35.5 29.5 31 26.5 27.5 24L28.5 11.5C28.6 10.2 27.3 9.7 26.5 10.5L20.5 18L14.5 8.5C13.7 7.5 12.5 8.1 12.7 9.4L13.8 21.5C9.8 25.2 8.8 31.5 12 36.2C15.4 41.2 23 43.2 29 41.8C33 40.8 37 37 39.5 32Z" />
          </g>
        </g>
      </g>
    </svg>
  );
}
