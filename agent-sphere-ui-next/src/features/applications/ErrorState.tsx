import { useIntl } from '@umijs/max';
import { Button } from 'antd';

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
}

export function ApplicationsErrorState({ message, onRetry }: ErrorStateProps) {
  const intl = useIntl();
  return (
    <div className="empty-block">
      <div>{message}</div>
      <Button size="small" onClick={onRetry}>
        {intl.formatMessage({ id: 'common.retry' })}
      </Button>
    </div>
  );
}
