import {
  BulbOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  MessageOutlined,
  PictureOutlined,
  SettingOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Empty, Modal, Spin, Tooltip } from 'antd';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { agentApi } from '@/services/agentSphere/api';
import { contextUsagePercent, formatTokens } from '../Usage';
import {
  buildContextSegments,
  buildContextTrend,
  CONTEXT_CATEGORY_COLORS,
  type ContextCategory,
  type ContextCategoryKey,
  type ContextCompositionData,
  contextCategoriesInGroup,
  formatTrendTime,
  normalizeContextCategories,
} from './contextCompositionModel';

interface ContextCompositionModalProps {
  open: boolean;
  sessionId?: number | null;
  maxInputTokens?: number | null;
  /** Changes whenever session usage is refreshed, so an open modal stays in sync. */
  refreshKey?: unknown;
  onClose: () => void;
}

const CATEGORY_DEFAULT_LABELS: Record<ContextCategoryKey, string> = {
  system: 'System prompt',
  tools: 'Tools',
  contextRules: 'Context rules',
  messages: 'Messages',
  toolResults: 'Tool results',
  summary: 'Summary',
  thinking: 'Thinking',
  images: 'Images',
};

const CATEGORY_ICONS: Record<ContextCategoryKey, ReactNode> = {
  system: <SettingOutlined />,
  tools: <ToolOutlined />,
  contextRules: <FileTextOutlined />,
  messages: <MessageOutlined />,
  toolResults: <DatabaseOutlined />,
  summary: <FileTextOutlined />,
  thinking: <BulbOutlined />,
  images: <PictureOutlined />,
};

function sharePercent(tokens: number, total: number): number {
  if (!(total > 0) || !(tokens > 0)) return 0;
  return Math.round((tokens * 1000) / total) / 10;
}

function CategoryIcon({ categoryKey }: { categoryKey: ContextCategoryKey }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 22,
        height: 22,
        borderRadius: 6,
        background: `${CONTEXT_CATEGORY_COLORS[categoryKey]}1f`,
        color: CONTEXT_CATEGORY_COLORS[categoryKey],
        fontSize: 12,
        flexShrink: 0,
      }}
    >
      {CATEGORY_ICONS[categoryKey]}
    </span>
  );
}

function ContextSectionTitle({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        fontSize: 12,
        fontWeight: 600,
        color: '#595959',
        margin: '16px 0 8px',
      }}
    >
      {children}
    </div>
  );
}

function CategoryRow({
  category,
  totalTokens,
  label,
}: {
  category: ContextCategory;
  totalTokens: number;
  label: string;
}) {
  const used = sharePercent(category.tokens, totalTokens);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '5px 0',
        fontSize: 12,
      }}
    >
      <CategoryIcon categoryKey={category.key} />
      <span
        style={{
          width: 96,
          flexShrink: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <div
        style={{
          flex: 1,
          height: 6,
          borderRadius: 3,
          background: '#f0f0f0',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${Math.min(100, used)}%`,
            height: '100%',
            borderRadius: 3,
            background: CONTEXT_CATEGORY_COLORS[category.key],
          }}
        />
      </div>
      <span
        style={{
          width: 58,
          textAlign: 'right',
          fontVariantNumeric: 'tabular-nums',
          color: '#595959',
        }}
      >
        {formatTokens(category.tokens)}
      </span>
      <span
        style={{
          width: 48,
          textAlign: 'right',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {used.toFixed(1)}%
      </span>
    </div>
  );
}

export default function ContextCompositionModal({
  open,
  sessionId,
  maxInputTokens,
  refreshKey,
  onClose,
}: ContextCompositionModalProps) {
  const intl = useIntl();
  const [data, setData] = useState<ContextCompositionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const requestSeqRef = useRef(0);
  const loadedSessionRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open || !sessionId) {
      requestSeqRef.current += 1;
      if (!open) {
        setData(null);
        setLoading(false);
        setFailed(false);
        loadedSessionRef.current = null;
      }
      return;
    }
    const seq = ++requestSeqRef.current;
    if (loadedSessionRef.current !== sessionId) {
      loadedSessionRef.current = sessionId;
      setData(null);
    }
    setLoading(true);
    setFailed(false);
    agentApi.sessions
      .contextComposition(sessionId)
      .then((res) => {
        if (seq !== requestSeqRef.current) return;
        setData(res || null);
      })
      .catch(() => {
        if (seq !== requestSeqRef.current) return;
        setData(null);
        setFailed(true);
      })
      .finally(() => {
        if (seq === requestSeqRef.current) setLoading(false);
      });
  }, [open, sessionId, refreshKey]);

  const categoryLabel = (key: ContextCategoryKey) =>
    intl.formatMessage({
      id: `pages.chat.contextModal.category.${key}`,
      defaultMessage: CATEGORY_DEFAULT_LABELS[key],
    });

  const categories = normalizeContextCategories(data?.categories);
  const available = Boolean(data?.available) && categories.length > 0;
  const totalTokens =
    data?.totalTokens && data.totalTokens > 0
      ? data.totalTokens
      : categories.reduce((sum, category) => sum + category.tokens, 0);
  const usedPercent = contextUsagePercent(totalTokens, maxInputTokens);
  const segments = buildContextSegments(
    categories,
    maxInputTokens,
    totalTokens,
  );
  const usedCategories = contextCategoriesInGroup(categories, 'used');
  const setupCategories = contextCategoriesInGroup(categories, 'setup');
  const trend = buildContextTrend(data?.history);
  const latestTrend = trend.length > 0 ? trend[trend.length - 1] : null;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={720}
      centered
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {intl.formatMessage({
            id: 'pages.chat.contextModal.title',
            defaultMessage: 'Context composition',
          })}
          {loading && data ? <Spin size="small" /> : null}
        </span>
      }
    >
      {loading && !data ? (
        <div style={{ padding: '48px 0', textAlign: 'center' }}>
          <Spin />
        </div>
      ) : !available ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={intl.formatMessage({
            id: failed
              ? 'pages.chat.contextModal.loadFailed'
              : 'pages.chat.contextModal.noData',
            defaultMessage: failed
              ? 'Failed to load context composition'
              : 'No context data yet',
          })}
          style={{ margin: '32px 0' }}
        />
      ) : (
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 10,
              marginBottom: 10,
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                fontSize: 28,
                fontWeight: 600,
                lineHeight: 1.1,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {usedPercent != null ? `${usedPercent}%` : '-'}
            </span>
            <span
              style={{
                fontSize: 12,
                color: '#8c8c8c',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatTokens(totalTokens)}
              {maxInputTokens && maxInputTokens > 0
                ? ` / ${formatTokens(maxInputTokens)}`
                : ''}
            </span>
            <span
              style={{ marginLeft: 'auto', fontSize: 12, color: '#8c8c8c' }}
            >
              {[data?.modelName, data?.recordedAt].filter(Boolean).join(' · ')}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              height: 10,
              borderRadius: 5,
              background: '#f0f0f0',
              overflow: 'hidden',
            }}
          >
            {segments.map((segment) => (
              <Tooltip
                key={segment.key}
                title={`${categoryLabel(segment.key)} · ${formatTokens(segment.tokens)} (${segment.usedPercent.toFixed(1)}%)`}
              >
                <div
                  style={{
                    width: `${segment.widthPercent}%`,
                    height: '100%',
                    background: segment.color,
                  }}
                />
              </Tooltip>
            ))}
          </div>

          {usedCategories.length > 0 ? (
            <>
              <ContextSectionTitle>
                {intl.formatMessage({
                  id: 'pages.chat.contextModal.used',
                  defaultMessage: 'Context used',
                })}
              </ContextSectionTitle>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: 8,
                }}
              >
                {usedCategories.map((category) => {
                  const used = sharePercent(category.tokens, totalTokens);
                  return (
                    <div
                      key={category.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid #f0f0f0',
                        background: '#fafafa',
                      }}
                    >
                      <CategoryIcon categoryKey={category.key} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: 12,
                            color: '#595959',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {categoryLabel(category.key)}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: '#8c8c8c',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatTokens(category.tokens)} · {used.toFixed(1)}%
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 16,
                          fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {Math.round(used)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}

          {trend.length > 0 ? (
            <>
              <ContextSectionTitle>
                {intl.formatMessage({
                  id: 'pages.chat.contextModal.addedOverTime',
                  defaultMessage: 'Added over time',
                })}
                <span
                  style={{ marginLeft: 8, fontWeight: 400, color: '#8c8c8c' }}
                >
                  {intl.formatMessage(
                    {
                      id: 'pages.chat.contextModal.trendHint',
                      defaultMessage: 'Last {count} model calls',
                    },
                    { count: trend.length },
                  )}
                </span>
              </ContextSectionTitle>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: 2,
                  height: 64,
                  padding: '4px 0 2px',
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                {trend.map((point, index) => (
                  <Tooltip
                    key={`${point.interactionId ?? index}`}
                    title={
                      <div style={{ fontSize: 12 }}>
                        <div>{formatTrendTime(point.createdAt)}</div>
                        <div>
                          {formatTokens(point.promptTokens)} tokens
                          {point.deltaTokens != null
                            ? ` (${point.deltaTokens >= 0 ? '+' : ''}${formatTokens(point.deltaTokens)})`
                            : ''}
                        </div>
                      </div>
                    }
                  >
                    <div
                      style={{
                        flex: 1,
                        minWidth: 3,
                        height: `${point.heightPercent}%`,
                        borderRadius: '2px 2px 0 0',
                        background:
                          index === trend.length - 1 ? '#1677ff' : '#91caff',
                      }}
                    />
                  </Tooltip>
                ))}
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginTop: 4,
                  fontSize: 11,
                  color: '#8c8c8c',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span>{formatTrendTime(trend[0]?.createdAt)}</span>
                {latestTrend?.deltaTokens != null ? (
                  <span>
                    {latestTrend.deltaTokens >= 0 ? '+' : ''}
                    {formatTokens(latestTrend.deltaTokens)}{' '}
                    {intl.formatMessage({
                      id: 'pages.chat.contextModal.latestDelta',
                      defaultMessage: 'since last call',
                    })}
                  </span>
                ) : null}
                <span>{formatTrendTime(latestTrend?.createdAt)}</span>
              </div>
            </>
          ) : null}

          <ContextSectionTitle>
            {intl.formatMessage({
              id: 'pages.chat.contextModal.used',
              defaultMessage: 'Context used',
            })}
          </ContextSectionTitle>
          {usedCategories.map((category) => (
            <CategoryRow
              key={category.key}
              category={category}
              totalTokens={totalTokens}
              label={categoryLabel(category.key)}
            />
          ))}

          {setupCategories.length > 0 ? (
            <>
              <ContextSectionTitle>
                {intl.formatMessage({
                  id: 'pages.chat.contextModal.setup',
                  defaultMessage: 'Setup & rules',
                })}
              </ContextSectionTitle>
              {setupCategories.map((category) => (
                <CategoryRow
                  key={category.key}
                  category={category}
                  totalTokens={totalTokens}
                  label={categoryLabel(category.key)}
                />
              ))}
            </>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
