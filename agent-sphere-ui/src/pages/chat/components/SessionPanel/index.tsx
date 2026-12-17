import {
  BarChartOutlined,
  CheckSquareOutlined,
  InfoCircleOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Divider, Empty, Tabs, Tag, Tooltip } from 'antd';
import { type ReactNode, useEffect, useState } from 'react';
import { TODO_STATUS } from '@/constants/timeline';
import { cacheHitRate, contextUsagePercent, formatTokens } from '../Usage';
import ContextCompositionModal from './ContextCompositionModal';

interface TodoItem {
  content: string;
  status: string;
  priority: string;
  skillId?: number | null;
  stepId?: string | null;
}

interface AuthorizedTool {
  toolRef?: string;
  displayName?: string;
  securityLevel?: string;
  scope?: string;
}

interface ToolStats {
  sessionToolCallCount?: number;
  currentRunToolCallCount?: number;
  latestRunToolCallCount?: number;
  authorizedTools?: AuthorizedTool[];
}

interface SessionPanelProps {
  open: boolean;
  onClose: () => void;
  sessionId?: number | null;
  todos: TodoItem[];
  toolStats?: ToolStats | null;
  sessionUsage?: any;
  maxInputTokens?: number | null;
}

const statusIcon = (s: string) => {
  switch (s) {
    case 'completed':
      return '✅';
    case 'in_progress':
      return '⏳';
    case 'cancelled':
      return '❌';
    case 'started':
      return '⏳';
    case 'succeeded':
      return '✅';
    case 'failed':
      return '❌';
    default:
      return '⬜';
  }
};

function StatRow({ label, value }: { label: string; value: number }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 12,
        padding: '3px 0',
        fontSize: 12,
      }}
    >
      <span style={{ color: '#8c8c8c' }}>{label}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
        {value}
      </span>
    </div>
  );
}

function UsageRow({
  label,
  value,
  suffix,
}: {
  label: string;
  value: string;
  suffix?: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        padding: '2px 0',
        fontSize: 12,
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          color: '#8c8c8c',
        }}
      >
        {label}
        {suffix}
      </span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  );
}

export default function SessionPanel({
  open,
  onClose,
  sessionId,
  todos,
  toolStats,
  sessionUsage,
  maxInputTokens,
}: SessionPanelProps) {
  const intl = useIntl();
  const [contextModalOpen, setContextModalOpen] = useState(false);

  useEffect(() => {
    if (!open) setContextModalOpen(false);
  }, [open]);

  useEffect(() => {
    setContextModalOpen(false);
  }, [sessionId]);

  if (!open) return null;

  const stats = toolStats || {};
  const authorizedTools = stats.authorizedTools || [];
  const cacheRate = cacheHitRate(sessionUsage);
  const contextPercent = contextUsagePercent(
    sessionUsage?.latestPromptTokens,
    maxInputTokens,
  );
  const scopeLabel = (scope?: string) => {
    if (scope === 'SESSION') {
      return intl.formatMessage({
        id: 'pages.chat.sessionPanel.scopeSession',
        defaultMessage: 'This session',
      });
    }
    return intl.formatMessage({
      id: 'pages.chat.sessionPanel.scopeRun',
      defaultMessage: 'This message',
    });
  };

  return (
    <div
      style={{
        width: 300,
        flexShrink: 0,
        borderLeft: '1px solid #e8e8e8',
        padding: '0 16px',
        background: '#fafafa',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '12px 0',
          flexShrink: 0,
        }}
      >
        <strong style={{ fontSize: 14 }}>
          {intl.formatMessage({
            id: 'pages.chat.sessionPanel',
            defaultMessage: 'Session Panel',
          })}
        </strong>
        <a
          onClick={onClose}
          style={{ fontSize: 14, color: '#999', cursor: 'pointer' }}
        >
          ✕
        </a>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            fontWeight: 500,
            fontSize: 13,
            padding: '6px 0',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <CheckSquareOutlined />
          <span>
            {intl.formatMessage({
              id: 'pages.chat.todoList',
              defaultMessage: 'Todo List',
            })}{' '}
            ({todos.length})
          </span>
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {todos.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={intl.formatMessage({
                id: 'pages.chat.todoList.empty',
                defaultMessage: 'No todo items yet',
              })}
              style={{ fontSize: 12, margin: '16px 0' }}
            />
          ) : (
            todos.map((t, i) => (
              <div
                key={`${t.skillId ?? ''}-${t.stepId ?? ''}-${t.content}`}
                style={{
                  padding: '4px 0',
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>{statusIcon(t.status)}</span>
                <span
                  style={{
                    textDecoration:
                      t.status === TODO_STATUS.CANCELLED
                        ? 'line-through'
                        : undefined,
                    opacity: t.status === TODO_STATUS.CANCELLED ? 0.5 : 1,
                    flex: 1,
                  }}
                >
                  {t.content}
                </span>
                {(t.skillId != null || t.stepId) && (
                  <Tag
                    color="purple"
                    style={{ fontSize: 10, marginLeft: 4, lineHeight: '16px' }}
                  >
                    {t.skillId != null ? `skill#${t.skillId}` : ''}
                    {t.stepId ? ` ${t.stepId}` : ''}
                  </Tag>
                )}
                <Tag
                  style={{ fontSize: 10, marginLeft: 4, lineHeight: '16px' }}
                  color={
                    t.priority === 'high'
                      ? 'red'
                      : t.priority === 'medium'
                        ? 'orange'
                        : 'blue'
                  }
                >
                  {t.priority}
                </Tag>
              </div>
            ))
          )}
        </div>
      </div>

      <Divider style={{ margin: '4px 0', flexShrink: 0 }} />

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            fontWeight: 500,
            fontSize: 13,
            padding: '6px 0',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <BarChartOutlined />
          <span>
            {intl.formatMessage({
              id: 'pages.chat.sessionPanel.overview',
              defaultMessage: 'Run overview',
            })}
          </span>
        </div>
        <Tabs
          size="small"
          style={{ flex: 1, minHeight: 0 }}
          items={[
            {
              key: 'tools',
              label: intl.formatMessage({
                id: 'pages.chat.sessionPanel.tabTools',
                defaultMessage: 'Tool calls',
              }),
              children: (
                <div style={{ overflowY: 'auto', height: '100%' }}>
                  <StatRow
                    label={intl.formatMessage({
                      id: 'pages.chat.sessionPanel.sessionToolCalls',
                      defaultMessage: 'Session tool calls',
                    })}
                    value={stats.sessionToolCallCount || 0}
                  />
                  <StatRow
                    label={intl.formatMessage({
                      id: 'pages.chat.sessionPanel.currentRunToolCalls',
                      defaultMessage: 'Current run tool calls',
                    })}
                    value={stats.currentRunToolCallCount || 0}
                  />
                  <StatRow
                    label={intl.formatMessage({
                      id: 'pages.chat.sessionPanel.latestRunToolCalls',
                      defaultMessage: 'Last run tool calls',
                    })}
                    value={stats.latestRunToolCallCount || 0}
                  />
                </div>
              ),
            },
            {
              key: 'usage',
              label: intl.formatMessage({
                id: 'pages.chat.sessionPanel.tabUsage',
                defaultMessage: 'Usage',
              }),
              children: (
                <div style={{ overflowY: 'auto', height: '100%' }}>
                  <UsageRow
                    label="Prompt"
                    value={formatTokens(sessionUsage?.promptTokens)}
                  />
                  <UsageRow
                    label="Completion"
                    value={formatTokens(sessionUsage?.completionTokens)}
                  />
                  <UsageRow
                    label="Total"
                    value={formatTokens(sessionUsage?.totalTokens)}
                  />
                  <UsageRow
                    label="Cache"
                    value={cacheRate != null ? `${cacheRate}%` : '-'}
                  />
                  <UsageRow
                    label={intl.formatMessage({
                      id: 'pages.chat.sessionPanel.currentContext',
                      defaultMessage: 'Current context',
                    })}
                    value={contextPercent != null ? `${contextPercent}%` : '-'}
                    suffix={
                      sessionId != null ? (
                        <Tooltip
                          title={intl.formatMessage({
                            id: 'pages.chat.sessionPanel.viewContextDetails',
                            defaultMessage: 'View context breakdown',
                          })}
                        >
                          <InfoCircleOutlined
                            role="button"
                            aria-label={intl.formatMessage({
                              id: 'pages.chat.sessionPanel.viewContextDetails',
                              defaultMessage: 'View context breakdown',
                            })}
                            onClick={() => setContextModalOpen(true)}
                            style={{
                              fontSize: 12,
                              color: '#1677ff',
                              cursor: 'pointer',
                            }}
                          />
                        </Tooltip>
                      ) : null
                    }
                  />
                </div>
              ),
            },
            {
              key: 'authorized',
              label: intl.formatMessage({
                id: 'pages.chat.sessionPanel.tabAuthorized',
                defaultMessage: 'Authorized',
              }),
              children: (
                <div style={{ overflowY: 'auto', height: '100%' }}>
                  {authorizedTools.length === 0 ? (
                    <div
                      style={{ fontSize: 12, color: '#aaa', padding: '4px 0' }}
                    >
                      {intl.formatMessage({
                        id: 'pages.chat.sessionPanel.noAuthorizedTools',
                        defaultMessage: 'No persistent authorizations',
                      })}
                    </div>
                  ) : (
                    authorizedTools.map((tool, i) => (
                      <div
                        key={`${tool.toolRef}-${tool.scope}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 0',
                          fontSize: 12,
                        }}
                      >
                        <ToolOutlined style={{ color: '#8c8c8c' }} />
                        <span
                          style={{
                            flex: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {tool.displayName || tool.toolRef}
                        </span>
                        <Tag
                          style={{
                            margin: 0,
                            fontSize: 10,
                            lineHeight: '16px',
                          }}
                          color="orange"
                        >
                          {tool.securityLevel || 'L2'}
                        </Tag>
                        <Tag
                          style={{
                            margin: 0,
                            fontSize: 10,
                            lineHeight: '16px',
                          }}
                        >
                          {scopeLabel(tool.scope)}
                        </Tag>
                      </div>
                    ))
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
      <ContextCompositionModal
        open={contextModalOpen}
        sessionId={sessionId}
        maxInputTokens={maxInputTokens}
        refreshKey={sessionUsage}
        onClose={() => setContextModalOpen(false)}
      />
    </div>
  );
}
