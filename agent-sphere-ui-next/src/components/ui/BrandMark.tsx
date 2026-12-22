import { BRANDING } from '@/constants/branding';

const DEFAULT_SIZE = 36;

export interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Unified AgentSphere brand mark. The vector lives in public/logo.svg and is
 * shared by the web console, favicon and desktop icon pipeline.
 */
export function BrandMark({
  size = DEFAULT_SIZE,
  className = '',
}: BrandMarkProps) {
  return (
    <img
      src={BRANDING.LOGO_SRC}
      width={size}
      height={size}
      className={className}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
