import {
  CheckOutlined,
  CloseOutlined,
  DownOutlined,
  PlusOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Popover, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { TENANT_ID_UNKNOWN, UI_STORAGE_KEYS } from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import { SessionListPanel } from '@/features/chat/components/SessionListPanel';
import { sessionListTitle } from '@/features/chat/sessionDisplay';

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

interface SessionStripProps {
  instances: any[];
  sessions: any[];
  activeSessionId?: number;
  activeInstanceId?: number;
  instanceSubtitles?: Record<number, string>;
  loadingInstances: boolean;
  loadingSessions: boolean;
  onInstanceChange: (id: number) => void;
  onSelectSession: (id: number) => void;
  onCloseSession?: (session: any) => void;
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

  const activeInstance = props.instances.find(
    (item) => item.id === props.activeInstanceId,
  );
  const activeName =
    activeInstance?.name || intl.formatMessage({ id: 'chat.switchInstance' });
  const sessionTitle = (session: any) => sessionListTitle(intl, session?.title);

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
      <div className="session-tabs">
        {props.loadingSessions ? <Spin size="small" /> : null}
        {!props.loadingSessions && !props.sessions.length ? (
          <span className="faint">
            {intl.formatMessage({ id: 'chat.noSessions' })}
          </span>
        ) : null}
        {props.sessions.map((session) => {
          const title = sessionTitle(session);
          return (
            <div
              key={session.id}
              className={`session-tab ${session.id === props.activeSessionId ? 'active' : ''}`}
              title={title}
            >
              <button
                type="button"
                className="session-tab-main"
                title={title}
                onClick={() => props.onSelectSession(session.id)}
              >
                <span className="tab-dot" />
                <span className="tab-title">{title}</span>
              </button>
              {props.onCloseSession ? (
                <button
                  type="button"
                  className="session-tab-close"
                  title={intl.formatMessage({ id: 'chat.closeSession' })}
                  aria-label={intl.formatMessage({ id: 'chat.closeSession' })}
                  onClick={(event) => {
                    event.stopPropagation();
                    props.onCloseSession?.(session);
                  }}
                >
                  <CloseOutlined />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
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
