import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, Drawer, Empty, Spin, Tabs } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { ACTIVE_INPUT_MODE, COMMON_STATUS } from '@/constants/status';
import type { ReadOnlyTimelineLoader } from '@/features/chat/components/ReadOnlySessionViewer';
import { SessionViewerDrawer } from '@/features/chat/components/SessionViewerDrawer';
import { useTenantId } from '@/hooks/useTenantId';
import type { SuperAgentInstanceLite } from '@/services/agentSphere/im';
import { instanceApi } from '@/services/agentSphere/instances';
import { sessionApi } from '@/services/agentSphere/sessions';
import { resolvePage } from '@/services/agentSphere/types';
import { toErrorMessage } from '@/services/http';
import { desktopOverlayClassName } from '@/utils/runtimeEnv';
import { COLLAB_QUERY_KEYS } from '../constants';
import { formatActivityTime } from '../model';

const CAPABILITY_TYPE_TONES: Record<string, TagTone> = {
  mcp: 'blue',
  mcp_hub: 'blue',
  skill: 'purple',
  skill_hub: 'purple',
  cli: 'teal',
  builtin: 'amber',
  local_tool: 'default',
};

interface BuiltinInstanceDetailDrawerProps {
  instance: SuperAgentInstanceLite | null;
  roleLabel: string;
  modelLabel?: string;
  open: boolean;
  onClose: () => void;
}

interface SelectedSession {
  id: number;
  title: string;
}

export function BuiltinInstanceDetailDrawer({
  instance,
  roleLabel,
  modelLabel,
  open,
  onClose,
}: BuiltinInstanceDetailDrawerProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id }, values);
  const instanceId = instance?.id;
  const [activeTab, setActiveTab] = useState('basic');
  const [timelinePage, setTimelinePage] = useState<number>(
    PAGINATION.DEFAULT_PAGE,
  );
  const [selectedSession, setSelectedSession] =
    useState<SelectedSession | null>(null);

  useEffect(() => {
    setSelectedSession(null);
    if (!open) return;
    setActiveTab('basic');
    setTimelinePage(PAGINATION.DEFAULT_PAGE);
  }, [instanceId, open]);

  const detailQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.builtinInstanceDetail(tenantId, instanceId),
    queryFn: () => instanceApi.get(instanceId as number),
    enabled: open && Boolean(instanceId),
  });
  const capabilitiesQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.builtinInstanceCapabilities(
      tenantId,
      instanceId,
    ),
    queryFn: () => instanceApi.capabilitiesFull(instanceId as number),
    enabled: open && Boolean(instanceId),
  });
  const timelineQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.builtinInstanceTimeline(
      tenantId,
      instanceId,
      timelinePage,
      '',
    ),
    queryFn: () =>
      sessionApi.pageByInstance({
        instanceId: instanceId as number,
        page: timelinePage,
        size: PAGINATION.COMPACT_PAGE_SIZE,
      }),
    enabled: open && Boolean(instanceId),
  });

  const detail = detailQuery.data as any;
  const capabilities = useMemo(
    () =>
      (Array.isArray(capabilitiesQuery.data)
        ? capabilitiesQuery.data
        : []) as any[],
    [capabilitiesQuery.data],
  );
  const timelinePageData = useMemo(
    () => resolvePage<any>(timelineQuery.data),
    [timelineQuery.data],
  );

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

  const capabilityTypeLabel = (type?: string | null): string => {
    const normalized = String(type || 'unknown').toLowerCase();
    const key =
      normalized === 'mcp_hub'
        ? 'mcp'
        : normalized === 'skill_hub'
          ? 'skill'
          : normalized === 'local_tool'
            ? 'localTool'
            : normalized;
    const known = new Set([
      'mcp',
      'skill',
      'cli',
      'builtin',
      'localTool',
      'unknown',
    ]);
    return t(`capabilities.bindingType.${known.has(key) ? key : 'unknown'}`);
  };

  const booleanLabel = (value?: boolean | null): string => {
    if (value == null) return t('collab.activity.notConfigured');
    return t(value ? 'collab.activity.enabled' : 'collab.activity.disabled');
  };

  const inputModeLabel = (value?: string | null): string => {
    if (!value) return t('collab.activity.notConfigured');
    if (value === ACTIVE_INPUT_MODE.APPEND) {
      return t('chat.activeInputModeAppend');
    }
    if (value === ACTIVE_INPUT_MODE.INTERRUPT) {
      return t('chat.activeInputModeInterrupt');
    }
    return value;
  };

  const sessionStatusLabel = (status?: string | null): string => {
    const normalized = String(status || COMMON_STATUS.UNKNOWN).toUpperCase();
    return t(`collab.activity.sessionStatus.${normalized}`);
  };

  const ownerScopeLabel = (scope?: string | null): string => {
    const normalized = String(scope || 'USER').toUpperCase();
    return t(`instances.scope.${normalized}`);
  };

  const basicRows = detail
    ? [
        {
          label: t('collab.activity.instanceId'),
          value: `#${detail.id}`,
        },
        {
          label: t('collab.activity.instanceRole'),
          value: roleLabel || String(detail.instanceRole || '-'),
        },
        {
          label: t('common.status'),
          value: t(`status.value.${detailsStatus(detail)}`),
        },
        {
          label: t('collab.activity.modelRoute'),
          value: modelLabel || t('collab.activity.modelUnset'),
        },
        {
          label: t('collab.activity.ownerScope'),
          value: ownerScopeLabel(detail.ownerScope),
        },
        {
          label: t('instances.businessType'),
          value: detail.businessType || t('collab.activity.notConfigured'),
        },
        {
          label: t('instances.allowConsoleSession'),
          value: booleanLabel(detail.allowConsoleSession),
        },
        {
          label: t('instances.allowWidgetSession'),
          value: booleanLabel(detail.allowWidgetSession),
        },
        {
          label: t('instances.maxLoopCount'),
          value:
            detail.maxLoopCount != null
              ? String(detail.maxLoopCount)
              : t('collab.activity.notConfigured'),
        },
        {
          label: t('instances.completionProtocol'),
          value:
            detail.completionProtocol || t('collab.activity.notConfigured'),
        },
        {
          label: t('chat.activeInputMode'),
          value: inputModeLabel(detail.activeInputMode),
        },
        {
          label: t('collab.activity.createdBy'),
          value: detail.createdBy || '-',
        },
        {
          label: t('collab.activity.createdAt'),
          value: formatActivityTime(detail.createdAt) || '-',
        },
        {
          label: t('collab.activity.updatedAt'),
          value: formatActivityTime(detail.updatedAt) || '-',
        },
      ]
    : [];

  const basicPane = (
    <div className="collab-instance-drawer-pane">
      {detailQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : detailQuery.isError ? (
        <div className="readonly-session-error">
          {toErrorMessage(detailQuery.error, t('collab.activity.loadFailed'))}
          <Button
            size="small"
            onClick={() => void detailQuery.refetch()}
            style={{ marginTop: 8 }}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : (
        <>
          {detail?.name ? (
            <div className="collab-instance-drawer-name">{detail.name}</div>
          ) : null}
          {detail?.description ? (
            <p className="collab-activity-hint">{detail.description}</p>
          ) : null}
          <dl className="collab-instance-detail-grid">
            {basicRows.map((row) => (
              <div className="collab-instance-detail-row" key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );

  const capabilitiesPane = (
    <div className="collab-instance-drawer-pane">
      {capabilitiesQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : capabilitiesQuery.isError ? (
        <div className="readonly-session-error">
          {toErrorMessage(
            capabilitiesQuery.error,
            t('collab.activity.capabilitiesLoadFailed'),
          )}
          <Button
            size="small"
            onClick={() => void capabilitiesQuery.refetch()}
            style={{ marginTop: 8 }}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : !capabilities.length ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('collab.activity.capabilitiesEmpty')}
        />
      ) : (
        <>
          <div className="collab-activity-hint">
            {t('collab.activity.capabilityCount', {
              count: capabilities.length,
            })}
          </div>
          <div className="collab-capability-list">
            {capabilities.map((binding, index) => {
              const type = String(
                binding?.capabilityType || 'unknown',
              ).toLowerCase();
              return (
                <div
                  className="collab-capability-row"
                  key={`${type}-${binding?.capabilityId ?? binding?.id ?? index}`}
                >
                  <div className="collab-capability-row-main">
                    <span className="collab-capability-name">
                      {capabilityName(binding)}
                    </span>
                    <TagPill tone={CAPABILITY_TYPE_TONES[type] || 'default'}>
                      {capabilityTypeLabel(type)}
                    </TagPill>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );

  const timelinePane = (
    <div className="collab-instance-drawer-pane">
      <p className="collab-activity-hint">
        {t('collab.activity.timelineHint')}
      </p>
      {timelineQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : timelineQuery.isError ? (
        <div className="readonly-session-error">
          {toErrorMessage(
            timelineQuery.error,
            t('collab.activity.timelineLoadFailed'),
          )}
          <Button
            size="small"
            onClick={() => void timelineQuery.refetch()}
            style={{ marginTop: 8 }}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : !timelinePageData.records.length ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('collab.activity.timelineEmpty')}
        />
      ) : (
        <>
          <div className="collab-instance-session-list">
            {timelinePageData.records.map((session: any) => (
              <button
                type="button"
                className="collab-instance-session-item"
                key={session.id}
                onClick={() =>
                  setSelectedSession({
                    id: Number(session.id),
                    title:
                      session.title ||
                      `${t('collab.activity.sessionTitle')} #${session.id}`,
                  })
                }
              >
                <span className="collab-instance-session-title">
                  {session.title ||
                    `${t('collab.activity.sessionTitle')} #${session.id}`}
                </span>
                <span className="collab-instance-session-meta">
                  <span>#{session.id}</span>
                  <span>{formatActivityTime(session.updatedAt) || '-'}</span>
                  <TagPill tone="default">
                    {sessionStatusLabel(session.status)}
                  </TagPill>
                </span>
              </button>
            ))}
          </div>
          <BackendPagination
            page={timelinePage}
            pageSize={PAGINATION.COMPACT_PAGE_SIZE}
            total={timelinePageData.total}
            onChange={(next) => setTimelinePage(next)}
          />
        </>
      )}
    </div>
  );

  const openingSessionLoader = useMemo<
    ReadOnlyTimelineLoader | undefined
  >(() => {
    if (!selectedSession?.id) return undefined;
    return (request) =>
      sessionApi.timeline(
        selectedSession.id,
        { beforeSeq: request.beforeSeq, limit: request.limit },
        { signal: request.signal },
      ) as any;
  }, [selectedSession?.id]);

  return (
    <>
      <Drawer
        open={open}
        width={700}
        onClose={onClose}
        destroyOnHidden
        rootClassName={desktopOverlayClassName('collab-instance-detail-drawer')}
        title={`${roleLabel || 'Router/Worker'} · ${t(
          'collab.activity.instanceDetailTitle',
        )}`}
      >
        {instance ? (
          <div className="collab-instance-drawer">
            <div className="collab-activity-hint">
              {t('collab.activity.instanceReadOnlyHint')}
            </div>
            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={[
                {
                  key: 'basic',
                  label: t('collab.activity.basicInfo'),
                  children: basicPane,
                },
                {
                  key: 'capabilities',
                  label: t('collab.activity.capabilities'),
                  children: capabilitiesPane,
                },
                {
                  key: 'timeline',
                  label: t('collab.activity.timeline'),
                  children: timelinePane,
                },
              ]}
            />
          </div>
        ) : null}
      </Drawer>
      <SessionViewerDrawer
        open={Boolean(selectedSession)}
        onClose={() => setSelectedSession(null)}
        title={selectedSession?.title || t('collab.activity.sessionTitle')}
        roleLabel={roleLabel}
        instanceName={detail?.name || instance?.name || undefined}
        sessionId={selectedSession?.id ?? null}
        cacheKey={
          selectedSession
            ? ['builtin-instance-session', instanceId, selectedSession.id]
            : undefined
        }
        loadTimeline={openingSessionLoader}
        emptyTextId="collab.activity.timelineEmpty"
      />
    </>
  );
}

function detailsStatus(detail: any): string {
  return String(detail?.status || COMMON_STATUS.UNKNOWN).toUpperCase();
}
