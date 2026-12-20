import { ExclamationCircleOutlined, InboxOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button, Spin } from 'antd';
import type { ReactNode } from 'react';

interface CollabStateProps {
  kind: 'loading' | 'empty' | 'error';
  icon?: ReactNode;
  title?: string;
  description?: string;
  onRetry?: () => void;
  action?: ReactNode;
  compact?: boolean;
}

export function CollabState({
  kind,
  icon,
  title,
  description,
  onRetry,
  action,
  compact = false,
}: CollabStateProps) {
  const intl = useIntl();
  const classes = `collab-state ${compact ? 'compact' : ''} ${kind}`;

  if (kind === 'loading') {
    return (
      <div className={classes}>
        <Spin size={compact ? 'small' : 'default'} />
        <span>{title || intl.formatMessage({ id: 'common.loading' })}</span>
      </div>
    );
  }

  const resolvedTitle =
    title ||
    (kind === 'error'
      ? intl.formatMessage({ id: 'collab.errorTitle' })
      : intl.formatMessage({ id: 'collab.emptyTitle' }));
  const resolvedDescription =
    description ??
    (kind === 'error'
      ? intl.formatMessage({ id: 'collab.loadFailed' })
      : undefined);

  return (
    <div className={classes}>
      <span className="collab-state-icon">
        {icon ||
          (kind === 'error' ? (
            <ExclamationCircleOutlined />
          ) : (
            <InboxOutlined />
          ))}
      </span>
      <div className="collab-state-title">{resolvedTitle}</div>
      {resolvedDescription ? (
        <div className="collab-state-desc">{resolvedDescription}</div>
      ) : null}
      {kind === 'error' && onRetry ? (
        <Button size="small" onClick={onRetry}>
          {intl.formatMessage({ id: 'common.retry' })}
        </Button>
      ) : null}
      {action}
    </div>
  );
}
