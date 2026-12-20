import type { ReactNode } from 'react';

interface EntityNameCellProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  extra?: ReactNode;
}

export function EntityNameCell({
  title,
  subtitle,
  extra,
}: EntityNameCellProps) {
  return (
    <div>
      <div className="inline-actions">
        <strong>{title || '-'}</strong>
        {extra}
      </div>
      {subtitle ? <div className="faint cell-sub">{subtitle}</div> : null}
    </div>
  );
}
