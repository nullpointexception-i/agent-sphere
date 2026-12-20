import { useIntl } from '@umijs/max';

interface ToolRawPanelProps {
  argsText: string;
  artifactText: string;
}

export function ToolRawPanel(props: ToolRawPanelProps) {
  const intl = useIntl();
  if (!props.argsText && !props.artifactText) return null;
  return (
    <div className="tool-card-raw">
      {props.argsText ? (
        <>
          <div className="tool-raw-label">
            {intl.formatMessage({ id: 'chat.toolArguments' })}
          </div>
          <pre>{props.argsText}</pre>
        </>
      ) : null}
      {props.artifactText ? (
        <>
          <div className="tool-raw-label">
            {intl.formatMessage({ id: 'chat.toolResult' })}
          </div>
          <pre>{props.artifactText}</pre>
        </>
      ) : null}
    </div>
  );
}
