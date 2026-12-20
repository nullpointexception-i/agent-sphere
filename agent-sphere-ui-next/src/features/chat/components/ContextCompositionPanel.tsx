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
import { Spin, Tooltip } from 'antd';
import type { ReactNode } from 'react';
import {
  CONTEXT_CATEGORY_FALLBACK_LABEL_KEY,
  CONTEXT_CATEGORY_LABEL_KEYS,
} from '@/features/chat/constants';
import {
  buildContextSegments,
  buildContextTrend,
  CONTEXT_CATEGORY_COLORS,
  CONTEXT_TREND_LIMIT,
  type ContextCategory,
  type ContextCategoryKey,
  contextCategoriesInGroup,
  contextCategoryPercent,
  formatContextRecordedAt,
  formatTrendTime,
  normalizeContextCategories,
} from '@/models/context';
import {
  contextPercent,
  formatSignedTokens,
  formatTokens,
} from '@/utils/format';

interface ContextCompositionPanelProps {
  data?: any;
  loading?: boolean;
  failed?: boolean;
  maxInputTokens?: number | null;
}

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

function CategoryIcon({ categoryKey }: { categoryKey: ContextCategoryKey }) {
  const color = CONTEXT_CATEGORY_COLORS[categoryKey];
  return (
    <span
      className="context-cat-icon"
      style={{ color, backgroundColor: `${color}1f` }}
    >
      {CATEGORY_ICONS[categoryKey]}
    </span>
  );
}

function categoryLabel(intl: ReturnType<typeof useIntl>, key: string) {
  return intl.formatMessage({
    id: CONTEXT_CATEGORY_LABEL_KEYS[key] || CONTEXT_CATEGORY_FALLBACK_LABEL_KEY,
  });
}

function ContextCategoryRow(props: {
  category: ContextCategory;
  totalTokens: number;
  label: string;
}) {
  const share = contextCategoryPercent(props.category, props.totalTokens);
  return (
    <div className="context-category-row">
      <CategoryIcon categoryKey={props.category.key} />
      <span className="context-category-label">{props.label}</span>
      <span className="context-category-track">
        <span
          className="context-category-fill"
          style={{
            width: `${Math.min(100, share)}%`,
            background: CONTEXT_CATEGORY_COLORS[props.category.key],
          }}
        />
      </span>
      <span className="context-category-tokens">
        {formatTokens(props.category.tokens)}
      </span>
      <span className="context-category-share">{share.toFixed(1)}%</span>
    </div>
  );
}

export function ContextCompositionPanel(props: ContextCompositionPanelProps) {
  const intl = useIntl();

  if (props.loading) {
    return (
      <div className="loading-block">
        <Spin />
      </div>
    );
  }

  const data = props.data;
  const categories = normalizeContextCategories(data?.categories);
  const available = Boolean(data?.available) && categories.length > 0;
  if (!available) {
    return (
      <div className="empty-block">
        {intl.formatMessage({
          id: props.failed ? 'chat.contextLoadFailed' : 'chat.contextNoData',
        })}
      </div>
    );
  }

  const totalTokens =
    data?.totalTokens && Number(data.totalTokens) > 0
      ? Number(data.totalTokens)
      : categories.reduce((sum, category) => sum + category.tokens, 0);
  const maxInputTokens =
    props.maxInputTokens && props.maxInputTokens > 0
      ? props.maxInputTokens
      : null;
  const usedPercent = contextPercent(totalTokens, maxInputTokens);
  const segments = buildContextSegments(
    categories,
    maxInputTokens,
    totalTokens,
  );
  const usedCategories = contextCategoriesInGroup(categories, 'used');
  const setupCategories = contextCategoriesInGroup(categories, 'setup');
  const trend = buildContextTrend(data?.history).slice(-CONTEXT_TREND_LIMIT);
  const latestTrend = trend.length > 0 ? trend[trend.length - 1] : null;
  const summaryMeta = [
    typeof data?.modelName === 'string' ? data.modelName : '',
    formatContextRecordedAt(data?.recordedAt),
  ]
    .filter(Boolean)
    .join(' · ');
  const tokenSummary = maxInputTokens
    ? intl.formatMessage(
        { id: 'chat.contextWindowUsage' },
        {
          used: formatTokens(totalTokens),
          limit: formatTokens(maxInputTokens),
        },
      )
    : formatTokens(totalTokens);

  return (
    <div className="context-panel">
      <div className="context-panel-title">
        {intl.formatMessage({ id: 'chat.contextComposition' })}
      </div>
      <div className="context-summary">
        <div className="context-summary-main">
          <strong className="context-usage-percent">
            {usedPercent != null ? `${usedPercent}%` : '-'}
          </strong>
          <span className="context-usage-tokens">{tokenSummary}</span>
        </div>
        {summaryMeta ? (
          <span className="context-summary-meta">{summaryMeta}</span>
        ) : null}
      </div>
      <div className="context-segment-bar">
        {segments.map((segment) => (
          <Tooltip
            key={segment.key}
            title={intl.formatMessage(
              { id: 'chat.contextSegmentTooltip' },
              {
                label: categoryLabel(intl, segment.key),
                tokens: formatTokens(segment.tokens),
                percent: segment.usedPercent.toFixed(1),
              },
            )}
          >
            <span
              className="context-segment"
              style={{
                width: `${segment.widthPercent}%`,
                background: segment.color,
              }}
            />
          </Tooltip>
        ))}
      </div>

      {usedCategories.length > 0 ? (
        <>
          <div className="context-section-title">
            {intl.formatMessage({ id: 'chat.contextUsed' })}
          </div>
          <div className="context-used-grid">
            {usedCategories.map((category) => {
              const share = contextCategoryPercent(category, totalTokens);
              return (
                <div className="context-used-card" key={category.key}>
                  <CategoryIcon categoryKey={category.key} />
                  <div className="context-used-body">
                    <div className="context-used-label">
                      {categoryLabel(intl, category.key)}
                    </div>
                    <div className="context-used-meta">
                      {intl.formatMessage(
                        { id: 'chat.contextCategoryShare' },
                        {
                          tokens: formatTokens(category.tokens),
                          percent: share.toFixed(1),
                        },
                      )}
                    </div>
                  </div>
                  <span className="context-used-percent">
                    {Math.round(share)}%
                  </span>
                </div>
              );
            })}
          </div>
        </>
      ) : null}

      {trend.length > 0 ? (
        <>
          <div className="context-section-title">
            <span>
              {intl.formatMessage({ id: 'chat.contextAddedOverTime' })}
            </span>
            <span className="context-section-hint">
              {intl.formatMessage(
                { id: 'chat.contextTrendHint' },
                { count: trend.length },
              )}
            </span>
          </div>
          <div className="context-trend-chart">
            {trend.map((point, index) => (
              <Tooltip
                key={`${point.interactionId ?? point.runId ?? 'point'}-${point.createdAt ?? ''}-${point.promptTokens}`}
                title={
                  <div className="context-trend-tooltip">
                    <div>{formatTrendTime(point.createdAt)}</div>
                    <div>
                      {intl.formatMessage(
                        { id: 'chat.contextTrendTooltip' },
                        { tokens: formatTokens(point.promptTokens) },
                      )}
                      {point.deltaTokens != null
                        ? ` (${formatSignedTokens(point.deltaTokens)})`
                        : ''}
                    </div>
                  </div>
                }
              >
                <div className="context-trend-column">
                  <span
                    className={`context-trend-bar-fill ${index === trend.length - 1 ? 'latest' : ''}`}
                    style={{ height: `${point.heightPercent}%` }}
                  />
                </div>
              </Tooltip>
            ))}
          </div>
          <div className="context-trend-axis">
            <span>{formatTrendTime(trend[0]?.createdAt)}</span>
            {latestTrend?.deltaTokens != null ? (
              <span>
                {formatSignedTokens(latestTrend.deltaTokens)}{' '}
                {intl.formatMessage({ id: 'chat.contextLatestDelta' })}
              </span>
            ) : null}
            <span>{formatTrendTime(latestTrend?.createdAt)}</span>
          </div>
        </>
      ) : null}

      {usedCategories.length > 0 ? (
        <>
          <div className="context-section-title">
            {intl.formatMessage({ id: 'chat.contextUsed' })}
          </div>
          <div className="context-category-list">
            {usedCategories.map((category) => (
              <ContextCategoryRow
                key={category.key}
                category={category}
                totalTokens={totalTokens}
                label={categoryLabel(intl, category.key)}
              />
            ))}
          </div>
        </>
      ) : null}

      {setupCategories.length > 0 ? (
        <>
          <div className="context-section-title">
            {intl.formatMessage({ id: 'chat.contextSetup' })}
          </div>
          <div className="context-category-list">
            {setupCategories.map((category) => (
              <ContextCategoryRow
                key={category.key}
                category={category}
                totalTokens={totalTokens}
                label={categoryLabel(intl, category.key)}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
