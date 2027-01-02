import { InfoCircleOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';

export const APP_DETAIL_SIDE_PANEL_ID = 'apps-detail-side-panel';

export interface AppDetailSidePanelToggleProps {
  open: boolean;
  onToggle: () => void;
  className?: string;
}

export function AppDetailSidePanelToggle({
  open,
  onToggle,
  className,
}: AppDetailSidePanelToggleProps) {
  const intl = useIntl();
  const label = intl.formatMessage({
    id: open
      ? 'apps.workspace.hideDetailPanel'
      : 'apps.workspace.showDetailPanel',
  });
  const buttonClassName = [
    'app-detail-panel-toggle',
    open ? 'is-active' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="button"
      className={buttonClassName}
      aria-label={label}
      aria-expanded={open}
      aria-controls={APP_DETAIL_SIDE_PANEL_ID}
      title={label}
      onClick={onToggle}
    >
      <InfoCircleOutlined />
    </button>
  );
}
