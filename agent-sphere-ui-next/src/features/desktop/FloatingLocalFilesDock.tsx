import { CloseOutlined, FileOutlined, FolderOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp, Empty } from 'antd';
import { useCallback } from 'react';
import { getDesktopBridge } from '@/utils/desktopBridge';
import {
  browserSessionKey,
  desktopErrorMessage,
  desktopTabLabel,
  useDesktopTabs,
} from './DesktopTabsContext';
import { isLocalFilesTab } from './desktopTabModel';
import { LocalDirectoryExplorer } from './LocalDirectoryExplorer';
import { LocalFileViewer } from './LocalFileViewer';

export interface FloatingLocalFilesDockProps {
  sessionId?: number;
  onClose: () => void;
}

export function FloatingLocalFilesDock({
  sessionId,
  onClose,
}: FloatingLocalFilesDockProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const bridge = getDesktopBridge();
  const filesApi = bridge?.files;
  const { tabs, activeTabId, activeTabIdBySession, activateTab, closeTab } =
    useDesktopTabs();
  const sessionActiveTabId =
    sessionId != null
      ? activeTabIdBySession[browserSessionKey(sessionId)] || 'console'
      : activeTabId;
  const localTabs = tabs.filter(
    (tab) =>
      isLocalFilesTab(tab) &&
      (sessionId == null ||
        tab.sessionId === sessionId ||
        tab.id === sessionActiveTabId),
  );
  const activeTab =
    sessionId != null
      ? (localTabs.find((tab) => tab.id === sessionActiveTabId) ?? null)
      : (localTabs.find((tab) => tab.id === activeTabId) ??
        localTabs[localTabs.length - 1] ??
        null);
  const handleError = useCallback(
    (error: unknown) => {
      message.error(desktopErrorMessage(intl, error));
    },
    [intl, message],
  );

  return (
    <div className="floating-local-files-dock">
      <div
        className="floating-local-files-dock__tabs"
        role="tablist"
        aria-label={intl.formatMessage({
          id: 'desktop.browser.localFilesTabStrip',
        })}
      >
        <div className="floating-local-files-dock__tabs-list">
          {localTabs.map((tab) => {
            const label = desktopTabLabel(tab, intl);
            const active = tab.id === activeTab?.id;
            return (
              <span
                key={tab.id}
                className={`floating-local-files-dock__tab ${
                  active ? 'is-active' : ''
                }`.trim()}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className="floating-local-files-dock__tab-main"
                  title={label}
                  aria-label={label}
                  onClick={() => {
                    if (!active) void activateTab(tab.id, sessionId);
                  }}
                >
                  {tab.kind === 'LOCAL_DIRECTORY' ? (
                    <FolderOutlined />
                  ) : (
                    <FileOutlined />
                  )}
                </button>
                {tab.closable ? (
                  <button
                    type="button"
                    className="floating-local-files-dock__tab-close"
                    title={intl.formatMessage({
                      id: 'desktop.browser.closeTab',
                    })}
                    aria-label={intl.formatMessage({
                      id: 'desktop.browser.closeTab',
                    })}
                    onClick={(event) => {
                      event.stopPropagation();
                      void closeTab(tab.id, sessionId);
                    }}
                  >
                    <CloseOutlined />
                  </button>
                ) : null}
              </span>
            );
          })}
        </div>
        <button
          type="button"
          className="floating-local-files-dock__close"
          title={intl.formatMessage({
            id: 'desktop.browser.closeLocalFiles',
          })}
          aria-label={intl.formatMessage({
            id: 'desktop.browser.closeLocalFiles',
          })}
          onClick={onClose}
        >
          <CloseOutlined />
        </button>
      </div>
      <div className="floating-local-files-dock__body">
        {activeTab ? (
          activeTab.kind === 'LOCAL_DIRECTORY' ? (
            <LocalDirectoryExplorer
              key={activeTab.id}
              tab={activeTab}
              filesApi={filesApi}
              onError={handleError}
            />
          ) : (
            <LocalFileViewer
              key={activeTab.id}
              tab={activeTab}
              filesApi={filesApi}
              onError={handleError}
            />
          )
        ) : (
          <div className="floating-local-files-dock__empty">
            <Empty
              description={intl.formatMessage({
                id: 'desktop.browser.localFiles',
              })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
