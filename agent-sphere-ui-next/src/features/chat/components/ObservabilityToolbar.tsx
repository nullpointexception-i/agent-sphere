import {
  BarChartOutlined,
  ChromeOutlined,
  DesktopOutlined,
  FileTextOutlined,
  FolderOutlined,
  HistoryOutlined,
  KeyOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Tooltip } from 'antd';
import type { ReactNode } from 'react';
import { useDesktopTabs } from '@/features/desktop/DesktopTabsContext';
import { isLocalFilesTab } from '@/features/desktop/desktopTabModel';
import type { ObsTab } from './ObservabilityDock';

const CONTEXT_RING_RADIUS = 8;
const CONTEXT_RING_VIEWBOX = 22;
const CONTEXT_RING_CENTER = 11;
const TOOLBAR_TOOLTIP_PLACEMENT = 'bottom' as const;

export function contextRing(percent: number) {
  const circumference = 2 * Math.PI * CONTEXT_RING_RADIUS;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference * (1 - clamped / 100);
  return (
    <span className="ctx-ring" aria-hidden="true">
      <svg viewBox={`0 0 ${CONTEXT_RING_VIEWBOX} ${CONTEXT_RING_VIEWBOX}`}>
        <circle
          className="ctx-ring-track"
          cx={CONTEXT_RING_CENTER}
          cy={CONTEXT_RING_CENTER}
          r={CONTEXT_RING_RADIUS}
        />
        <circle
          className="ctx-ring-fill"
          cx={CONTEXT_RING_CENTER}
          cy={CONTEXT_RING_CENTER}
          r={CONTEXT_RING_RADIUS}
          strokeDasharray={circumference.toFixed(2)}
          strokeDashoffset={offset.toFixed(2)}
        />
      </svg>
    </span>
  );
}

interface ObservabilityToolbarProps {
  tabs: ObsTab[];
  activeTab: ObsTab;
  contextPercent: number;
  tokenText: string;
  onToggle: (tab: ObsTab) => void;
  /** Collapse the right observability dock; called after the console button click. */
  onConsoleClick?: () => void;
  /** Override the console button active state; defaults to desktop console state. */
  consoleActive?: boolean;
  /** Whether the embedded desktop browser dock is open in this surface. */
  browserActive?: boolean;
  /** Whether the local files dock is open in this surface. */
  localFilesActive?: boolean;
  browserSessionId?: number;
  /** Toggle the embedded desktop browser dock. */
  onBrowserToggle?: () => void;
  /** Toggle the local files dock. */
  onLocalFilesToggle?: () => void;
}

export function ObservabilityToolbar({
  tabs,
  activeTab,
  contextPercent,
  tokenText,
  onToggle,
  onConsoleClick,
  consoleActive,
  browserActive,
  localFilesActive,
  browserSessionId,
  onBrowserToggle,
  onLocalFilesToggle,
}: ObservabilityToolbarProps) {
  const intl = useIntl();
  const desktopTabs = useDesktopTabs();
  const desktopEnabled = desktopTabs.enabled;
  const consoleIsActive =
    consoleActive ?? (desktopEnabled ? !desktopTabs.browserSplitActive : false);
  const browserIsActive =
    browserActive ??
    (desktopEnabled &&
      desktopTabs.browserSplitActive &&
      desktopTabs.activeTab?.kind === 'BROWSER');
  const localFilesIsActive =
    localFilesActive ??
    (desktopEnabled && isLocalFilesTab(desktopTabs.activeTab));
  const desktopDockActive = browserIsActive || localFilesIsActive;
  const consoleLabel = intl.formatMessage({ id: 'chat.consoleTab' });
  const browserLabel = intl.formatMessage({ id: 'chat.browserTab' });
  const localFilesLabel = intl.formatMessage({ id: 'chat.localFilesTab' });

  const withTooltip = (label: string, control: ReactNode) => (
    <Tooltip title={label} placement={TOOLBAR_TOOLTIP_PLACEMENT}>
      {control}
    </Tooltip>
  );

  const handleConsoleClick = () => {
    if (desktopEnabled && desktopDockActive) {
      void desktopTabs.showConsole(browserSessionId);
    }
    onConsoleClick?.();
  };

  const tabButton = (tab: ObsTab, icon: ReactNode, labelId: string) => {
    const active = tabs.includes(tab) && activeTab === tab;
    const label = intl.formatMessage({ id: labelId });
    return withTooltip(
      label,
      <button
        type="button"
        className={`head-icon-btn workspace-right-toolbar__button ${
          active ? 'active is-active' : ''
        }`.trim()}
        onClick={() => {
          if (desktopEnabled && desktopDockActive) {
            void desktopTabs.showConsole(browserSessionId);
          }
          onToggle(tab);
        }}
        aria-label={label}
      >
        {icon}
      </button>,
    );
  };

  const contextActive = tabs.includes('context') && activeTab === 'context';
  const contextLabel = intl.formatMessage({ id: 'chat.contextTab' });

  const handleBrowserClick = () => {
    if (onBrowserToggle) {
      onBrowserToggle();
      return;
    }
    if (!desktopEnabled) return;
    if (browserIsActive) {
      void desktopTabs.showConsole(browserSessionId);
      return;
    }
    const browserTabs = desktopTabs.tabs.filter(
      (tab) =>
        tab.kind === 'BROWSER' &&
        (browserSessionId == null || tab.sessionId === browserSessionId),
    );
    const target = browserTabs[browserTabs.length - 1];
    if (target) {
      void desktopTabs.activateTab(target.id, browserSessionId);
    } else {
      void desktopTabs.createBrowserTab({ sessionId: browserSessionId });
    }
  };

  const handleLocalFilesClick = () => {
    if (onLocalFilesToggle) {
      onLocalFilesToggle();
      return;
    }
    if (!desktopEnabled) return;
    if (localFilesIsActive) {
      void desktopTabs.showConsole(browserSessionId);
      return;
    }
    desktopTabs.setBrowserHost('chat');
    void desktopTabs.openWorkspaceDirectory(browserSessionId);
  };

  return (
    <div className="workspace-right-toolbar">
      {withTooltip(
        consoleLabel,
        <button
          type="button"
          className={`head-icon-btn workspace-right-toolbar__button workspace-right-toolbar__console ${
            consoleIsActive ? 'active is-active' : ''
          }`.trim()}
          onClick={handleConsoleClick}
          aria-label={consoleLabel}
        >
          <DesktopOutlined />
        </button>,
      )}
      {tabButton('tools', <ToolOutlined />, 'chat.toolsTab')}
      {tabButton('usage', <BarChartOutlined />, 'chat.usageTab')}
      {tabButton('auth', <KeyOutlined />, 'chat.authorizedTab')}
      {tabButton('documents', <FileTextOutlined />, 'chat.documentsTab')}
      {tabButton('runs', <HistoryOutlined />, 'chat.runsTab')}
      {desktopEnabled
        ? withTooltip(
            browserLabel,
            <button
              type="button"
              className={`head-icon-btn workspace-right-toolbar__button workspace-right-toolbar__browser ${
                browserIsActive ? 'active is-active' : ''
              }`.trim()}
              onClick={handleBrowserClick}
              aria-label={browserLabel}
            >
              <ChromeOutlined />
            </button>,
          )
        : null}
      {desktopEnabled
        ? withTooltip(
            localFilesLabel,
            <button
              type="button"
              className={`head-icon-btn workspace-right-toolbar__button workspace-right-toolbar__files ${
                localFilesIsActive ? 'active is-active' : ''
              }`.trim()}
              onClick={handleLocalFilesClick}
              aria-label={localFilesLabel}
            >
              <FolderOutlined />
            </button>,
          )
        : null}
      {withTooltip(
        contextLabel,
        <button
          type="button"
          className={`ctx-meter-btn ${contextActive ? 'active' : ''}`}
          onClick={() => {
            if (desktopEnabled && desktopDockActive) {
              void desktopTabs.showConsole(browserSessionId);
            }
            onToggle('context');
          }}
          aria-label={contextLabel}
        >
          {contextRing(contextPercent)}
          <span>{tokenText}</span>
        </button>,
      )}
    </div>
  );
}
