import { useIntl } from '@umijs/max';

interface ToolReasonProps {
  reason: string;
}

export function ToolReason({ reason }: ToolReasonProps) {
  const intl = useIntl();
  if (!reason) return null;
  return (
    <p className="tool-card-reason" title={reason}>
      <span className="tool-card-reason-label">
        {intl.formatMessage({ id: 'chat.toolReason' })}
      </span>
      <span className="tool-card-reason-text">{reason}</span>
    </p>
  );
}
