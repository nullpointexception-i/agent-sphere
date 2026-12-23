import { EditOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, Drawer, Empty, Input, Spin, Tabs } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import {
  ACTIVE_INPUT_MODE,
  COMMON_STATUS,
  SESSION_TYPE,
} from '@/constants/status';
import { SessionViewerDrawer } from '@/features/chat/components/SessionViewerDrawer';
import { DocumentCollectionPanel } from '@/features/documents/components/DocumentCollectionPanel';
import { PeriodicTaskPanel, SingleTaskPanel } from '@/features/tasks';
import { useTenantId } from '@/hooks/useTenantId';
import { instanceApi } from '@/services/agentSphere/instances';
import { modelApi } from '@/services/agentSphere/models';
import { sessionApi } from '@/services/agentSphere/sessions';
import { resolvePage } from '@/services/agentSphere/types';
import { toErrorMessage } from '@/services/http';
import { tenantQueryKey } from '@/utils/queryKeys';
import { desktopOverlayClassName } from '@/utils/runtimeEnv';
import { INSTANCE_ROLE, INSTANCE_USAGE_KIND } from '../constants';
import {
  instanceRoleLabelKey,
  isTaskBoundInstance,
  resolveRouteById,
} from '../model';
import '../instances.css';

export type InstanceDetailTab =
  'overview' | 'tasks' | 'sessions' | 'documents' | 'capabilities';

export interface InstanceDetailDrawerProps {
  open: boolean;
  instanceId?: number | null;
  initialTab?: InstanceDetailTab;
  readonly?: boolean;
  onClose: () => void;
  onEdit?: (record: any) => void;
}

const CAPABILITY_TONES: Record<string, TagTone> = {
  mcp: 'blue',
  mcp_hub: 'blue',
  skill: 'purple',
  skill_hub: 'purple',
  cli: 'teal',
  builtin: 'amber',
  local_tool: 'default',
};

const SESSION_TYPE_LABEL_KEYS: Record<string, string> = {
  [SESSION_TYPE.CONSOLE]: 'instances.detail.tabs.sessions',
  [SESSION_TYPE.TASK]: 'chat.taskSessionTag',
};

function detailStatus(status?: string | null): string {
  return String(status || COMMON_STATUS.UNKNOWN).toUpperCase();
}

export function InstanceDetailDrawer({
  open,
  instanceId,
  initialTab,
  readonly = false,
  onClose,
  onEdit,
}: InstanceDetailDrawerProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const [activeTab, setActiveTab] = useState<InstanceDetailTab>(
    initialTab || 'overview',
  );
  const [sessionPage, setSessionPage] = useState<number>(
    PAGINATION.DEFAULT_PAGE,
  );
  const [sessionKeyword, setSessionKeyword] = useState('');
  const [selectedSession, setSelectedSession] = useState<any | null>(null);
  const [taskKind, setTaskKind] = useState<'single' | 'periodic'>('single');

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab || 'overview');
    setSessionPage(PAGINATION.DEFAULT_PAGE);
    setSessionKeyword('');
    setSelectedSession(null);
    setTaskKind('single');
  }, [initialTab, instanceId, open]);

  const detailQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'instance-detail-drawer', instanceId),
    queryFn: ({ signal }) => instanceApi.get(instanceId as number, { signal }),
    enabled: open && Boolean(instanceId),
  });
  const detail = detailQuery.data as any;
  const routesQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'instance-detail-routes',
      detail?.ownerScope,
    ),
    queryFn: ({ signal }) =>
      modelApi.routes(
        { scope: detail?.ownerScope || 'USER' },
        { signal },
      ) as Promise<any>,
    enabled: open && Boolean(detail?.ownerScope || detail?.id),
  });
  const capabilitiesQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'instance-detail-capabilities',
      instanceId,
    ),
    queryFn: ({ signal }) =>
      instanceApi.capabilitiesFull(instanceId as number, { signal }),
    enabled: open && Boolean(instanceId) && activeTab === 'capabilities',
  });
  const sessionsQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'instance-detail-sessions',
      instanceId,
      sessionPage,
      sessionKeyword,
    ),
    queryFn: ({ signal }) =>
      sessionApi.pageByInstance(
        {
          instanceId: instanceId as number,
          page: sessionPage,
          size: PAGINATION.COMPACT_PAGE_SIZE,
          keyword: sessionKeyword || undefined,
        },
        { signal },
      ),
    enabled: open && Boolean(instanceId) && activeTab === 'sessions',
  });

  const route = useMemo(
    () => resolveRouteById(routesQuery.data || [], detail?.modelRouteId),
    [detail?.modelRouteId, routesQuery.data],
  );
  const taskBound = isTaskBoundInstance(detail);
  const sessionsPage = useMemo(
    () => resolvePage<any>(sessionsQuery.data),
    [sessionsQuery.data],
  );
  const capabilities = useMemo(
    () =>
      Array.isArray(capabilitiesQuery.data)
        ? (capabilitiesQuery.data as any[])
        : [],
    [capabilitiesQuery.data],
  );

  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id }, values);

  const capabilityName = (binding: any): string => {
    const type = String(binding?.capabilityType || '').toLowerCase();
    if (type === 'builtin') {
      const localized =
        intl.locale === 'en-US'
          ? binding?.displayNameEn || binding?.displayName
          : binding?.displayNameCn || binding?.displayName;
      if (localized) return String(localized);
    }
    return (
      binding?.name ||
      binding?.capabilityKey ||
      `#${binding?.capabilityId ?? binding?.id ?? '-'}`
    );
  };

  const booleanLabel = (value: unknown) => {
    if (value == null) return t('instances.detail.notConfigured');
    return t(value ? 'common.yes' : 'common.no');
  };

  const inputModeLabel = (mode?: string | null) => {
    if (!mode) return t('instances.detail.notConfigured');
    if (mode === ACTIVE_INPUT_MODE.APPEND) {
      return t('chat.activeInputModeAppend');
    }
    if (mode === ACTIVE_INPUT_MODE.INTERRUPT) {
      return t('chat.activeInputModeInterrupt');
    }
    return mode;
  };

  const sessionTypeLabel = (type?: string | null) => {
    const key = SESSION_TYPE_LABEL_KEYS[String(type || '')];
    if (!key) return type || t('instances.detail.notConfigured');
    return t(key);
  };

  const overviewPane = () => {
    if (detailQuery.isLoading) {
      return (
        <div className="loading-block">
          <Spin />
        </div>
      );
    }
    if (detailQuery.isError) {
      return (
        <div className="instance-detail-error">
          <span>
            {toErrorMessage(
              detailQuery.error,
              t('instances.detail.loadFailed'),
            )}
          </span>
          <Button size="small" onClick={() => void detailQuery.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      );
    }
    if (!detail) {
      return (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('instances.detail.loadFailed')}
        />
      );
    }
    const status = detailStatus(detail.status);
    return (
      <div className="instance-detail-overview">
        <div className="instance-detail-summary">
          <div className="instance-detail-summary-main">
            <div className="instance-detail-name-row">
              <strong>{detail.name || `#${detail.id}`}</strong>
              <TagPill
                tone={
                  String(detail.instanceRole || INSTANCE_ROLE.CHAT) ===
                  INSTANCE_ROLE.CHAT
                    ? 'blue'
                    : 'purple'
                }
              >
                {t(instanceRoleLabelKey(detail.instanceRole))}
              </TagPill>
              <TagPill tone={taskBound ? 'teal' : 'default'}>
                {t(
                  taskBound
                    ? 'instances.detail.taskType'
                    : 'instances.detail.assistantType',
                )}
              </TagPill>
              <TagPill
                tone={status === COMMON_STATUS.ACTIVE ? 'green' : 'default'}
              >
                {t(`status.value.${status}`)}
              </TagPill>
            </div>
            <p className="instance-detail-description">
              {detail.description || t('instances.detail.noDescription')}
            </p>
            {taskBound ? (
              <div className="instance-detail-business">
                {t('instances.taskBoundBusiness', {
                  businessType: detail.businessType,
                })}
              </div>
            ) : null}
          </div>
          {!readonly && onEdit ? (
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => onEdit(detail)}
            >
              {t('common.edit')}
            </Button>
          ) : null}
        </div>

        <section className="instance-detail-section">
          <h3>{t('instances.detail.basicInfo')}</h3>
          <dl className="instance-detail-grid">
            <div>
              <dt>{t('instances.detail.ownerScope')}</dt>
              <dd>{detail.ownerScope || '-'}</dd>
            </div>
            <div>
              <dt>{t('instances.detail.usageKind')}</dt>
              <dd>
                {detail.usageKind === INSTANCE_USAGE_KIND.SCENE
                  ? t('apps.sceneInstanceBuiltin')
                  : t('instances.detail.assistantType')}
              </dd>
            </div>
            <div>
              <dt>{t('instances.businessType')}</dt>
              <dd>
                {detail.businessType || t('instances.detail.notConfigured')}
              </dd>
            </div>
            <div>
              <dt>{t('instances.detail.modelRoute')}</dt>
              <dd>
                {route
                  ? [route.modelName, route.providerName]
                      .filter(Boolean)
                      .join(' · ')
                  : detail.modelRouteId
                    ? `#${detail.modelRouteId}`
                    : t('instances.detail.notConfigured')}
              </dd>
            </div>
            <div>
              <dt>{t('instances.detail.createdBy')}</dt>
              <dd>{detail.createdBy || '-'}</dd>
            </div>
            <div>
              <dt>{t('instances.detail.createdAt')}</dt>
              <dd>{detail.createdAt || '-'}</dd>
            </div>
            <div>
              <dt>{t('instances.detail.updatedAt')}</dt>
              <dd>{detail.updatedAt || '-'}</dd>
            </div>
          </dl>
        </section>

        <section className="instance-detail-section">
          <h3>{t('instances.detail.runtime')}</h3>
          <dl className="instance-detail-grid">
            <div>
              <dt>{t('instances.allowConsoleSession')}</dt>
              <dd>{booleanLabel(detail.allowConsoleSession)}</dd>
            </div>
            <div>
              <dt>{t('instances.allowWidgetSession')}</dt>
              <dd>{booleanLabel(detail.allowWidgetSession)}</dd>
            </div>
            <div>
              <dt>{t('instances.maxLoopCount')}</dt>
              <dd>
                {detail.maxLoopCount != null
                  ? String(detail.maxLoopCount)
                  : t('instances.detail.notConfigured')}
              </dd>
            </div>
            <div>
              <dt>{t('instances.completionProtocol')}</dt>
              <dd>
                {detail.completionProtocol ||
                  t('instances.detail.notConfigured')}
              </dd>
            </div>
            <div>
              <dt>{t('chat.activeInputMode')}</dt>
              <dd>{inputModeLabel(detail.activeInputMode)}</dd>
            </div>
          </dl>
        </section>
      </div>
    );
  };

  const tasksPane = () => (
    <div className="instance-detail-pane">
      <div className="inline-actions">
        <div className="pill-tabs">
          <button
            type="button"
            className={taskKind === 'single' ? 'active' : ''}
            onClick={() => setTaskKind('single')}
          >
            {t('tasks.tab.single')}
          </button>
          <button
            type="button"
            className={taskKind === 'periodic' ? 'active' : ''}
            onClick={() => setTaskKind('periodic')}
          >
            {t('tasks.tab.periodic')}
          </button>
        </div>
      </div>
      {taskKind === 'single' ? (
        <SingleTaskPanel instanceId={instanceId as number} />
      ) : (
        <PeriodicTaskPanel instanceId={instanceId as number} />
      )}
    </div>
  );

  const sessionsPane = () => (
    <div className="instance-detail-pane">
      <div className="instance-detail-toolbar">
        <Input.Search
          key={sessionKeyword}
          allowClear
          size="small"
          placeholder={t('common.search')}
          onSearch={(value) => {
            setSessionKeyword(value.trim());
            setSessionPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
      </div>
      {sessionsQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : sessionsQuery.isError ? (
        <div className="instance-detail-error">
          <span>
            {toErrorMessage(
              sessionsQuery.error,
              t('instances.detail.sessionsLoadFailed'),
            )}
          </span>
          <Button size="small" onClick={() => void sessionsQuery.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : sessionsPage.records.length ? (
        <>
          <div className="instance-detail-list">
            {sessionsPage.records.map((session: any) => (
              <button
                type="button"
                key={session.id}
                className="instance-detail-row"
                onClick={() => setSelectedSession(session)}
              >
                <span className="instance-detail-row-main">
                  <strong>{session.title || `#${session.id}`}</strong>
                  <span className="faint">
                    #{session.id} · {sessionTypeLabel(session.sessionType)}
                  </span>
                </span>
                <span className="instance-detail-row-side">
                  {session.readOnly ||
                  session.sessionType === SESSION_TYPE.TASK ? (
                    <TagPill tone="default">
                      {t('instances.detail.sessionReadOnly')}
                    </TagPill>
                  ) : null}
                  <span className="faint">{session.updatedAt || '-'}</span>
                </span>
              </button>
            ))}
          </div>
          <BackendPagination
            page={sessionPage}
            pageSize={PAGINATION.COMPACT_PAGE_SIZE}
            total={sessionsPage.total}
            onChange={(next) => setSessionPage(next)}
          />
        </>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('instances.detail.sessionsEmpty')}
        />
      )}
    </div>
  );

  const documentsPane = () => (
    <div className="instance-detail-pane">
      <DocumentCollectionPanel
        mode="instance"
        targetId={instanceId as number}
      />
    </div>
  );

  const capabilitiesPane = () => (
    <div className="instance-detail-pane">
      {capabilitiesQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : capabilitiesQuery.isError ? (
        <div className="instance-detail-error">
          <span>
            {toErrorMessage(
              capabilitiesQuery.error,
              t('instances.detail.capabilitiesLoadFailed'),
            )}
          </span>
          <Button size="small" onClick={() => void capabilitiesQuery.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : capabilities.length ? (
        <div className="instance-detail-capability-list">
          {capabilities.map((binding: any, index: number) => {
            const type = String(
              binding?.capabilityType || 'unknown',
            ).toLowerCase();
            return (
              <div
                className="instance-detail-capability-row"
                key={`${type}-${binding?.capabilityId ?? binding?.id ?? index}`}
              >
                <strong>{capabilityName(binding)}</strong>
                <TagPill tone={CAPABILITY_TONES[type] || 'default'}>
                  {type}
                </TagPill>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('instances.detail.capabilitiesEmpty')}
        />
      )}
    </div>
  );

  return (
    <>
      <Drawer
        open={open}
        width={760}
        onClose={onClose}
        destroyOnHidden
        rootClassName={desktopOverlayClassName('instance-detail-drawer')}
        title={t('instances.detail.title')}
      >
        {instanceId ? (
          <Tabs
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key as InstanceDetailTab)}
            items={[
              {
                key: 'overview',
                label: t('instances.detail.tabs.overview'),
                children: overviewPane(),
              },
              {
                key: 'tasks',
                label: t('instances.detail.tabs.tasks'),
                children: tasksPane(),
              },
              {
                key: 'sessions',
                label: t('instances.detail.tabs.sessions'),
                children: sessionsPane(),
              },
              {
                key: 'documents',
                label: t('instances.detail.tabs.documents'),
                children: documentsPane(),
              },
              {
                key: 'capabilities',
                label: t('instances.detail.tabs.capabilities'),
                children: capabilitiesPane(),
              },
            ]}
          />
        ) : null}
      </Drawer>
      <SessionViewerDrawer
        open={Boolean(selectedSession)}
        onClose={() => setSelectedSession(null)}
        sessionId={selectedSession?.id ?? null}
        title={selectedSession?.title || undefined}
        instanceName={detail?.name}
        roleLabel={
          selectedSession?.sessionType === SESSION_TYPE.TASK
            ? t('chat.taskSessionTag')
            : undefined
        }
        cacheKey={
          selectedSession
            ? ['instance-detail-session', instanceId, selectedSession.id]
            : undefined
        }
      />
    </>
  );
}
