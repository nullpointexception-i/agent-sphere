import {
  BarChartOutlined,
  CloseOutlined,
  FileTextOutlined,
  HistoryOutlined,
  KeyOutlined,
  ThunderboltOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Spin } from 'antd';
import type { ReactNode } from 'react';
import { TOOL_RESULT_PREVIEW_LIMIT } from '@/constants/ui';
import { ContextCompositionPanel } from '@/features/chat/components/ContextCompositionPanel';
import { RunsPanel } from '@/features/chat/components/RunsPanel';
import { SessionUsageChart } from '@/features/chat/components/SessionUsageChart';
import {
  APPROVAL_SCOPE_FALLBACK_LABEL_KEY,
  APPROVAL_SCOPE_LABEL_KEYS,
  SECURITY_LEVEL_FALLBACK_LABEL_KEY,
  SECURITY_LEVEL_LABEL_KEYS,
  TOOL_STATUS_FALLBACK_LABEL_KEY,
  TOOL_STATUS_LABEL_KEYS,
} from '@/features/chat/constants';
import { localizedToolName } from '@/features/chat/model';
import { DocumentCollectionPanel } from '@/features/documents/components/DocumentCollectionPanel';
import { useTenantId } from '@/hooks/useTenantId';
import { sessionApi } from '@/services/agentSphere/sessions';
import { cacheHitRate, contextPercent } from '@/utils/format';
import { tenantQueryKey } from '@/utils/queryKeys';

export type ObsTab =
  'context' | 'tools' | 'usage' | 'auth' | 'documents' | 'runs';

const OBS_TABS: { key: ObsTab; labelId: string; icon: ReactNode }[] = [
  { key: 'context', labelId: 'chat.contextTab', icon: <ThunderboltOutlined /> },
  { key: 'tools', labelId: 'chat.toolsTab', icon: <ToolOutlined /> },
  { key: 'usage', labelId: 'chat.usageTab', icon: <BarChartOutlined /> },
  { key: 'auth', labelId: 'chat.authorizedTab', icon: <KeyOutlined /> },
  {
    key: 'documents',
    labelId: 'chat.documentsTab',
    icon: <FileTextOutlined />,
  },
  { key: 'runs', labelId: 'chat.runsTab', icon: <HistoryOutlined /> },
];

interface ObservabilityDockProps {
  sessionId: number;
  tabs: ObsTab[];
  activeTab: ObsTab;
  width: number;
  maxInputTokens?: number;
  fill?: boolean;
  onTabChange: (tab: ObsTab) => void;
  onCloseTab: (tab: ObsTab) => void;
  onCloseAll: () => void;
}

function toolStatusLabel(
  intl: ReturnType<typeof useIntl>,
  status?: string | null,
): string {
  if (!status) return '-';
  const key =
    TOOL_STATUS_LABEL_KEYS[String(status).toUpperCase()] ||
    TOOL_STATUS_FALLBACK_LABEL_KEY;
  return intl.formatMessage({ id: key });
}

export function ObservabilityDock(props: ObservabilityDockProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const { sessionId, activeTab } = props;
  const hasTabs = props.tabs.length > 0;

  const usageQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-usage', sessionId),
    queryFn: ({ signal }) => sessionApi.usage(sessionId, { signal }),
    enabled: hasTabs,
  });
  const contextQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-context', sessionId),
    queryFn: ({ signal }) =>
      sessionApi.contextComposition(sessionId, { signal }),
    enabled: hasTabs && activeTab === 'context',
  });
  const toolStatsQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-tool-stats', sessionId),
    queryFn: ({ signal }) =>
      sessionApi.toolStats(sessionId, undefined, { signal }),
    enabled: hasTabs,
  });
  const latestToolsQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-latest-tools', sessionId),
    queryFn: ({ signal }) => sessionApi.latestToolCalls(sessionId, { signal }),
    enabled: hasTabs && activeTab === 'tools',
  });

  const usage = usageQuery.data;
  const cacheRate = cacheHitRate(usage);
  const currentContext = contextPercent(
    usage?.latestPromptTokens,
    props.maxInputTokens,
  );
  const authorizedTools = toolStatsQuery.data?.authorizedTools || [];

  const renderUsage = () => (
    <>
      <div className="obs-summary">
        {intl.formatMessage({ id: 'chat.usageSummary' })}
      </div>
      {usageQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : (
        <SessionUsageChart
          promptTokens={usage?.promptTokens}
          completionTokens={usage?.completionTokens}
          totalTokens={usage?.totalTokens}
          cacheRate={cacheRate}
          currentContext={currentContext}
        />
      )}
    </>
  );

  const renderContext = () => (
    <ContextCompositionPanel
      data={contextQuery.data}
      loading={contextQuery.isLoading}
      failed={contextQuery.isError}
      maxInputTokens={props.maxInputTokens}
    />
  );

  const renderTools = () => {
    const calls = latestToolsQuery.data || [];
    return (
      <>
        <div className="obs-summary">
          <strong>
            {intl.formatMessage(
              { id: 'chat.toolCallsSummary' },
              { count: toolStatsQuery.data?.sessionToolCallCount || 0 },
            )}
          </strong>
          {toolStatsQuery.data?.latestRunToolCallCount != null ? (
            <span className="faint">
              ·{' '}
              {intl.formatMessage(
                { id: 'chat.latestRunToolCalls' },
                { count: toolStatsQuery.data.latestRunToolCallCount },
              )}
            </span>
          ) : null}
        </div>
        <div className="section-title">
          {intl.formatMessage({ id: 'chat.latestToolCalls' })}
        </div>
        {latestToolsQuery.isLoading ? (
          <div className="loading-block">
            <Spin />
          </div>
        ) : calls.length ? (
          <div className="color-card soft">
            {calls.slice(0, TOOL_RESULT_PREVIEW_LIMIT).map((call: any) => (
              <div
                className="obs-row"
                key={`${String(call.id ?? call.callId ?? call.toolName ?? call.name ?? 'tool')}-${String(call.createdAt ?? '')}`}
              >
                <div>
                  <strong>{localizedToolName(intl.locale, call) || '-'}</strong>
                  {call.errorMessage ? (
                    <div className="faint">{call.errorMessage}</div>
                  ) : null}
                </div>
                <span className="faint">
                  {toolStatusLabel(intl, call.status)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-block">
            {intl.formatMessage({ id: 'chat.noData' })}
          </div>
        )}
      </>
    );
  };

  const renderAuthorized = () => (
    <>
      <div className="obs-summary">
        {intl.formatMessage(
          { id: 'chat.authorizedToolsSummary' },
          { count: authorizedTools.length },
        )}
      </div>
      {toolStatsQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : authorizedTools.length ? (
        <div className="obs-card">
          {authorizedTools.map((tool: any, index: number) => (
            <div
              className="obs-row"
              key={`${tool.toolRef || tool.name || index}`}
            >
              <div>
                <strong>
                  {localizedToolName(intl.locale, {
                    displayName: tool.displayName,
                    toolRef: tool.toolRef,
                    name: tool.name,
                  })}
                </strong>
                {tool.toolRef && tool.displayName ? (
                  <div className="faint cell-sub">{tool.toolRef}</div>
                ) : null}
              </div>
              <span className="inline-actions">
                {tool.securityLevel ? (
                  <span className="tag-pill amber">
                    {intl.formatMessage({
                      id:
                        SECURITY_LEVEL_LABEL_KEYS[tool.securityLevel] ||
                        SECURITY_LEVEL_FALLBACK_LABEL_KEY,
                    })}
                  </span>
                ) : null}
                {tool.scope ? (
                  <span className="tag-pill blue">
                    {intl.formatMessage({
                      id:
                        APPROVAL_SCOPE_LABEL_KEYS[tool.scope] ||
                        APPROVAL_SCOPE_FALLBACK_LABEL_KEY,
                    })}
                  </span>
                ) : null}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'chat.authorizedToolsEmpty' })}
        </div>
      )}
    </>
  );

  const body = (() => {
    if (activeTab === 'context') return renderContext();
    if (activeTab === 'tools') return renderTools();
    if (activeTab === 'auth') return renderAuthorized();
    if (activeTab === 'documents') {
      return (
        <DocumentCollectionPanel mode="session" targetId={sessionId} compact />
      );
    }
    if (activeTab === 'runs') {
      return <RunsPanel key={sessionId} sessionId={sessionId} />;
    }
    return renderUsage();
  })();

  return (
    <aside
      className={`obs-dock ${props.fill ? 'obs-dock-fill' : ''}`.trim()}
      style={props.fill ? undefined : { width: props.width }}
    >
      <div className="obs-head">
        <div className="obs-tabs">
          {props.tabs.map((tab) => {
            const def = OBS_TABS.find((item) => item.key === tab);
            if (!def) return null;
            return (
              <div
                className={`obs-tab ${tab === activeTab ? 'active' : ''}`}
                key={tab}
              >
                <button
                  type="button"
                  className="obs-tab-main"
                  onClick={() => props.onTabChange(tab)}
                >
                  {def.icon}
                  <span>{intl.formatMessage({ id: def.labelId })}</span>
                </button>
                <button
                  type="button"
                  className="obs-tab-close"
                  onClick={() => props.onCloseTab(tab)}
                  aria-label={intl.formatMessage({ id: 'chat.closeTab' })}
                >
                  <CloseOutlined />
                </button>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="obs-close-all"
          onClick={props.onCloseAll}
          title={intl.formatMessage({ id: 'chat.closeAllTabs' })}
          aria-label={intl.formatMessage({ id: 'chat.closeAllTabs' })}
        >
          <CloseOutlined />
        </button>
      </div>
      <div className="obs-body">{body}</div>
    </aside>
  );
}
