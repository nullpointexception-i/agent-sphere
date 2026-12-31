import {
  BarChartOutlined,
  CloseOutlined,
  DesktopOutlined,
  FileOutlined,
  FileTextOutlined,
  FolderOutlined,
  HistoryOutlined,
  KeyOutlined,
  PlusOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import type { ReactNode } from 'react';
import { DesktopBrowserSiteIcon } from '@/features/desktop/DesktopBrowserSiteIcon';
import {
  desktopTabLabel,
  useDesktopTabs,
} from '@/features/desktop/DesktopTabsContext';
import type { DesktopBridgeTab } from '@/utils/desktopBridge';
import type { ObsTab } from './ObservabilityDock';

const CONTEXT_RING_RADIUS = 8;
const CONTEXT_RING_VIEWBOX = 22;
const CONTEXT_RING_CENTER = 11;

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
  /** Called after a desktop browser tab is activated or created (dismiss obs dock). */
  onBrowserTabActivate?: () => void;
}

function browserTabIcon(tab: DesktopBridgeTab) {
  if (tab.kind === 'BROWSER') {
    return (
      <DesktopBrowserSiteIcon
        faviconUrl={tab.faviconUrl}
        title={tab.title}
        className="desktop-toolbar-tab__icon"
      />
    );
  }
  if (tab.kind === 'LOCAL_DIRECTORY') {
    return <FolderOutlined />;
  }
  return <FileOutlined />;
}

export function ObservabilityToolbar({
  tabs,
  activeTab,
  contextPercent,
  tokenText,
  onToggle,
  onConsoleClick,
  consoleActive,
  onBrowserTabActivate,
}: ObservabilityToolbarProps) {
  const intl = useIntl();
  const desktopTabs = useDesktopTabs();
  const desktopEnabled = desktopTabs.enabled;
  const browserTabs = desktopEnabled
    ? desktopTabs.tabs.filter((tab) => tab.kind !== 'CONSOLE')
    : [];
  const consoleIsActive =
    consoleActive ??
    (desktopEnabled ? !desktopTabs.browserSplitActive : false);
  const consoleLabel = intl.formatMessage({ id: 'chat.consoleTab' });

  const handleConsoleClick = () => {
    if (desktopEnabled) void desktopTabs.showConsole();
    onConsoleClick?.();
  };

  const tabButton = (tab: ObsTab, icon: ReactNode, labelId: string) => {
    const active = tabs.includes(tab) && activeTab === tab;
    const label = intl.formatMessage({ id: labelId });
    return (
      <button
        type="button"
        className={`head-icon-btn workspace-right-toolbar__button ${
          active ? 'active is-active' : ''
        }`.trim()}
        onClick={() => {
          if (desktopEnabled && desktopTabs.browserSplitActive) {
            void desktopTabs.showConsole();
          }
          onToggle(tab);
        }}
        title={label}
        aria-label={label}
      >
        {icon}
      </button>
    );
  };

  const contextActive = tabs.includes('context') && activeTab === 'context';
  const contextLabel = intl.formatMessage({ id: 'chat.contextTab' });
  const addLabel = intl.formatMessage({ id: 'desktop.browser.newBrowserTab' });

  const activateBrowserTab = (tabId: string) => {
    void desktopTabs.activateTab(tabId);
    onBrowserTabActivate?.();
  };

  const createBrowserTab = () => {
    void desktopTabs.createBrowserTab();
    onBrowserTabActivate?.();
  };

  return (
    <div className="workspace-right-toolbar">
      <button
        type="button"
        className={`head-icon-btn workspace-right-toolbar__button workspace-right-toolbar__console ${
          consoleIsActive ? 'active is-active' : ''
        }`.trim()}
        onClick={handleConsoleClick}
        title={consoleLabel}
        aria-label={consoleLabel}
      >
        <DesktopOutlined />
      </button>
      {tabButton('tools', <ToolOutlined />, 'chat.toolsTab')}
      {tabButton('usage', <BarChartOutlined />, 'chat.usageTab')}
      {tabButton('auth', <KeyOutlined />, 'chat.authorizedTab')}
      {tabButton('documents', <FileTextOutlined />, 'chat.documentsTab')}
      {tabButton('runs', <HistoryOutlined />, 'chat.runsTab')}
      <button
        type="button"
        className={`ctx-meter-btn ${contextActive ? 'active' : ''}`}
        onClick={() => {
          if (desktopEnabled && desktopTabs.browserSplitActive) {
            void desktopTabs.showConsole();
          }
          onToggle('context');
        }}
        title={contextLabel}
        aria-label={contextLabel}
      >
        {contextRing(contextPercent)}
        <span>{tokenText}</span>
      </button>
      {desktopEnabled ? (
        <div
          className="desktop-toolbar-tabs"
          role="tablist"
          aria-label={intl.formatMessage({ id: 'desktop.browser.tabStripLabel' })}
        >
          {browserTabs.length > 0 ? (
            <div className="desktop-toolbar-tabs-list">
              {browserTabs.map((tab) => {
                const label = desktopTabLabel(tab, intl);
                const active =
                  desktopTabs.browserSplitActive &&
                  desktopTabs.activeTabId === tab.id;
                return (
                  <span
                    key={tab.id}
                    className={`desktop-toolbar-tab ${
                      active ? 'is-active' : ''
                    }`.trim()}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`head-icon-btn workspace-right-toolbar__button desktop-toolbar-tab__main ${
                        active ? 'active is-active' : ''
                      }`.trim()}
                      title={label}
                      aria-label={label}
                      onClick={() => activateBrowserTab(tab.id)}
                    >
                      {browserTabIcon(tab)}
                      {tab.controlledByAgent ? (
                        <span
                          className="desktop-toolbar-tab__agent"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                    {tab.closable ? (
                      <button
                        type="button"
                        className="desktop-toolbar-tab__close"
                        title={intl.formatMessage({
                          id: 'desktop.browser.closeTab',
                        })}
                        aria-label={intl.formatMessage({
                          id: 'desktop.browser.closeTab',
                        })}
                        onClick={(event) => {
                          event.stopPropagation();
                          void desktopTabs.closeTab(tab.id);
                        }}
                      >
                        <CloseOutlined />
                      </button>
                    ) : null}
                  </span>
                );
              })}
            </div>
          ) : null}
          <button
            type="button"
            className="head-icon-btn workspace-right-toolbar__button desktop-toolbar-tabs-add"
            title={addLabel}
            aria-label={addLabel}
            onClick={createBrowserTab}
          >
            <PlusOutlined />
          </button>
        </div>
      ) : null}
    </div>
  );
}
