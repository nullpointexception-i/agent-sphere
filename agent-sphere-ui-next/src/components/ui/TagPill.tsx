import type { ReactNode } from 'react';

export type TagTone =
  'default' | 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'teal';

export function TagPill({
  tone = 'default',
  children,
}: {
  tone?: TagTone;
  children: ReactNode;
}) {
  return (
    <span className={`tag-pill ${tone === 'default' ? '' : tone}`}>
      {children}
    </span>
  );
}
