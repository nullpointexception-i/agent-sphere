import {
  CheckOutlined,
  DownOutlined,
  PlusOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Popover, Spin } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { TENANT_ID_UNKNOWN, UI_STORAGE_KEYS } from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import { SessionListPanel } from '@/features/chat/components/SessionListPanel';
import { sessionListTitle } from '@/features/chat/sessionDisplay';
import type { WorkspaceTabDescriptor } from '@/features/workspace';
import { WorkspaceTabStrip } from '@/features/workspace';
import {
  DESKTOP_OVERLAY_SOURCE,
  setDesktopOverlayOcclusion,
} from '@/utils/desktopOverlay';

function readSessionListOpen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.sessionStorage.getItem(UI_STORAGE_KEYS.SESSION_LIST_OPEN) === '1'
    );
  } catch {
    return false;
  }
}

function persistSessionListOpen(open: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (open) {
      window.sessionStorage.setItem(UI_STORAGE_KEYS.SESSION_LIST_OPEN, '1');
    } else {
      window.sessionStorage.removeItem(UI_STORAGE_KEYS.SESSION_LIST_OPEN);
    }
  } catch {
    // Ignore unavailable storage.
  }
}

export interface SessionStripProps {
  instances: any[];
  sessions: any[];
  activeSessionId?: number;
  workingSessionIds?: number[];
  activeInstanceId?: number;
  instanceSubtitles?: Record<number, string>;
  loadingInstances: boolean;
  loadingSessions: boolean;
  onInstanceChange: (id: number) => void;
  onSelectSession: (id: number) => void;
  onCloseSession?: (session: any) => void;
  onPopOutSession?: (session: any) => void;
  onRenameSession?: (sessionId: number, title: string) => Promise<boolean>;
  onCloseSessionPermanent?: (session: any) => Promise<boolean>;
  onBatchCloseSessions?: (ids: number[]) => Promise<boolean>;
  onNewSession: () => void;
  onManageInstances: () => void;
  onCreateInstance?: () => void;
}

export function SessionStrip(props: SessionStripProps) {
  const intl = useIntl();
  const { user } = useAuth();
  const tenantId = user?.currentTenantId ?? TENANT_ID_UNKNOWN;
  const [menuOpen, setMenuOpen] = useState(false);
  const [listOpen, setListOpenState] = useState<boolean>(readSessionListOpen);
  const listModalOpenRef = useRef(false);
  const previousTenantIdRef = useRef(tenantId);
  const setListOpen = (next: boolean) => {
    setListOpenState(next);
    persistSessionListOpen(next);
  };

  useEffect(() => {
    if (previousTenantIdRef.current === tenantId) return;
    previousTenantIdRef.current = tenantId;
    setMenuOpen(false);
    setListOpenState(false);
    persistSessionListOpen(false);
  }, [tenantId]);

  useEffect(() => {
    if (!listOpen) return;
    setDesktopOverlayOcclusion(
      DESKTOP_OVERLAY_SOURCE.SESSION_LIST_PANEL,
      true,
    );
    return () => {
      setDesktopOverlayOcclusion(
        DESKTOP_OVERLAY_SOURCE.SESSION_LIST_PANEL,
        false,
      );
    };
  }, [listOpen]);

  const activeInstance = props.instances.find(
    (item) => item.id === props.activeInstanceId,
  );
  const activeName =
    activeInstance?.name || intl.formatMessage({ id: 'chat.switchInstance' });
  const sessionTitle = (session: any) => sessionListTitle(intl, session?.title);

  const workingTabIds = useMemo(
    () => (props.workingSessionIds || []).map((id) => String(id)),
    [props.workingSessionIds],
  );

  const sessionTabs: WorkspaceTabDescriptor[] = useMemo(
    () =>
      props.sessions.map((session) => ({
        id: String(session.id),
        kind: 'session',
        title: sessionTitle(session),
        payload: {
          sessionId: Number(session.id),
          agentInstanceId: session.agentInstanceId,
        },
        closable: Boolean(props.onCloseSession),
        detachable: true,
      })),
    [props.sessions, props.onCloseSession, intl],
  );

  const instanceMenu = (
    <div className="instance-menu">
      {props.instances.length ? (
        props.instances.map((item) => {
          const active = item.id === props.activeInstanceId;
          const status = item.status || 'ACTIVE';
          return (
            <button
              key={item.id}
              type="button"
              className={`instance-item ${active ? 'active' : ''}`}
              onClick={() => {
                setMenuOpen(false);
                props.onInstanceChange(item.id);
              }}
            >
              <span className="instance-avatar sm">
                {(item.name || 'A').slice(0, 1).toUpperCase()}
              </span>
              <span className="instance-item-copy">
                <strong>
                  {item.name || `#${item.id}`}
                  <span className="status-pill">
                    {intl.formatMessage({
                      id: `status.value.${status}`,
                      defaultMessage: status,
                    })}
                  </span>
                </strong>
                <span>
                  {props.instanceSubtitles?.[item.id] ||
                    item.description ||
                    item.businessType ||
                    '-'}
                </span>
              </span>
              {active ? (
                <span className="instance-item-check">
                  <CheckOutlined />
                </span>
              ) : null}
            </button>
          );
        })
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'chat.agentSelectorEmpty' })}
        </div>
      )}
      <div className="instance-menu-divider" />
      <div className="instance-menu-foot">
        <button
          type="button"
          className="ghost-action"
          onClick={() => {
            setMenuOpen(false);
            props.onManageInstances();
          }}
        >
          <SettingOutlined />
          {intl.formatMessage({ id: 'chat.instanceManagement' })}
        </button>
        <button
          type="button"
          className="ghost-action primary-text"
          onClick={() => {
            setMenuOpen(false);
            if (props.onCreateInstance) props.onCreateInstance();
            else props.onManageInstances();
          }}
        >
          <PlusOutlined />
          {intl.formatMessage({ id: 'chat.newAgent' })}
        </button>
      </div>
    </div>
  );

  return (
    <div className="session-strip">
      <Popover
        open={menuOpen}
        onOpenChange={setMenuOpen}
        trigger="click"
        placement="bottomLeft"
        arrow={false}
        content={instanceMenu}
      >
        <button
          type="button"
          className="instance-trigger"
          title={intl.formatMessage({ id: 'chat.switchInstance' })}
          aria-label={intl.formatMessage({ id: 'chat.switchInstance' })}
        >
          {props.loadingInstances ? (
            <span className="instance-avatar">
              <Spin size="small" />
            </span>
          ) : (
            <UserAvatar
              src={user?.avatar}
              name={user?.displayName || user?.username}
              className="instance-avatar"
            />
          )}
          <span className="instance-meta">
            <strong>{activeName}</strong>
          </span>
          <DownOutlined className="instance-chevron" />
        </button>
      </Popover>
      <span className="session-strip-divider" />
      {props.loadingSessions ? <Spin size="small" /> : null}
      <WorkspaceTabStrip
        className="session-tabs"
        tabs={sessionTabs}
        workingTabIds={workingTabIds}
        activeTabId={
          props.activeSessionId != null
            ? String(props.activeSessionId)
            : undefined
        }
        ariaLabel={intl.formatMessage({ id: 'chat.workspace.sessionTabs' })}
        labels={{
          openInNewWindow: intl.formatMessage({
            id: 'chat.workspace.openInNewWindow',
          }),
          openInSeparateWindow: intl.formatMessage({
            id: 'chat.workspace.openInSeparateWindow',
          }),
          closeTab: intl.formatMessage({ id: 'chat.closeSession' }),
          closeMenu: intl.formatMessage({ id: 'chat.closeSessionTitle' }),
          tabStrip: intl.formatMessage({ id: 'chat.workspace.sessionTabs' }),
        }}
        emptyContent={
          !props.loadingSessions && !props.sessions.length ? (
            <span className="faint">
              {intl.formatMessage({ id: 'chat.noSessions' })}
            </span>
          ) : null
        }
        onActivate={(tab) => props.onSelectSession(Number(tab.id))}
        onPopOutTab={
          props.onPopOutSession
            ? (tab) => {
                const target = props.sessions.find(
                  (session) => Number(session.id) === Number(tab.id),
                );
                if (target) props.onPopOutSession?.(target);
              }
            : undefined
        }
        onCloseTab={
          props.onCloseSession
            ? (tab) => {
                const target = props.sessions.find(
                  (session) => Number(session.id) === Number(tab.id),
                );
                if (target) props.onCloseSession?.(target);
              }
            : undefined
        }
      />
      <button
        type="button"
        className="session-add-btn"
        onClick={props.onNewSession}
        title={intl.formatMessage({ id: 'chat.newSession' })}
        aria-label={intl.formatMessage({ id: 'chat.newSession' })}
      >
        <PlusOutlined />
      </button>
      <Popover
        open={listOpen}
        onOpenChange={(next) => {
          if (!next && listModalOpenRef.current) return;
          setListOpen(next);
        }}
        trigger="click"
        placement="bottomRight"
        arrow={false}
        content={
          <SessionListPanel
            open={listOpen}
            instances={props.instances}
            activeInstanceId={props.activeInstanceId}
            activeSessionId={props.activeSessionId}
            onSelectSession={(id) => {
              setListOpen(false);
              props.onSelectSession(id);
            }}
            onRenameSession={props.onRenameSession}
            onCloseSessionPermanent={props.onCloseSessionPermanent}
            onBatchCloseSessions={props.onBatchCloseSessions}
            onModalOpenChange={(open) => {
              listModalOpenRef.current = open;
            }}
          />
        }
      >
        <button
          type="button"
          className="session-add-btn"
          title={intl.formatMessage({ id: 'chat.sessionListTitle' })}
          aria-label={intl.formatMessage({ id: 'chat.sessionListTitle' })}
        >
          <SearchOutlined />
        </button>
      </Popover>
    </div>
  );
}
