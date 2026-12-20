import { useIntl } from '@umijs/max';
import { Button, Spin } from 'antd';
import type { ReactNode } from 'react';
import { toErrorMessage } from '@/services/http';

interface QueryFeedbackProps {
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  children: ReactNode;
}

export function QueryFeedback({
  loading,
  error,
  onRetry,
  children,
}: QueryFeedbackProps) {
  const intl = useIntl();

  if (loading) {
    return (
      <div className="loading-block">
        <Spin />
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-block tenant-admin-error">
        <span>
          {toErrorMessage(
            error,
            intl.formatMessage({ id: 'tenantAdmin.state.loadFailed' }),
          )}
        </span>
        {onRetry ? (
          <Button size="small" onClick={onRetry}>
            {intl.formatMessage({ id: 'tenantAdmin.action.retry' })}
          </Button>
        ) : null}
      </div>
    );
  }

  return <>{children}</>;
}
