import { useIntl } from '@umijs/max';
import { formatTokens } from '@/utils/format';

const CHART_SIZE = 120;
const CHART_CENTER = CHART_SIZE / 2;
const CHART_RADIUS = 42;
const CHART_STROKE = 12;
const CHART_CIRCUMFERENCE = 2 * Math.PI * CHART_RADIUS;
const PROMPT_COLOR = '#4f7cff';
const COMPLETION_COLOR = '#2bc48a';

interface SessionUsageChartProps {
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  cacheRate?: number | null;
  currentContext?: number | null;
}

function clampPercent(value?: number | null): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function formatPercent(value?: number | null): string {
  return value == null || !Number.isFinite(value)
    ? '-'
    : `${value.toFixed(1)}%`;
}

export function SessionUsageChart(props: SessionUsageChartProps) {
  const intl = useIntl();
  const prompt = Math.max(0, Number(props.promptTokens) || 0);
  const completion = Math.max(0, Number(props.completionTokens) || 0);
  const total = Math.max(0, Number(props.totalTokens) || 0);
  const compositionBase = prompt + completion;
  const promptShare = compositionBase > 0 ? prompt / compositionBase : 0;
  const completionShare =
    compositionBase > 0 ? completion / compositionBase : 0;
  const promptArc = promptShare * CHART_CIRCUMFERENCE;
  const completionArc = completionShare * CHART_CIRCUMFERENCE;
  const hasCache = props.cacheRate != null && Number.isFinite(props.cacheRate);
  const hasContext =
    props.currentContext != null && Number.isFinite(props.currentContext);
  const cacheRate = clampPercent(props.cacheRate);
  const currentContext = clampPercent(props.currentContext);

  return (
    <div className="session-usage-chart">
      <div className="session-usage-visual">
        <svg
          className="session-usage-donut"
          viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}
          role="img"
          aria-label={intl.formatMessage({ id: 'chat.usageSummary' })}
        >
          <circle
            cx={CHART_CENTER}
            cy={CHART_CENTER}
            r={CHART_RADIUS}
            fill="none"
            stroke="#edf1f8"
            strokeWidth={CHART_STROKE}
          />
          {compositionBase > 0 ? (
            <>
              <circle
                cx={CHART_CENTER}
                cy={CHART_CENTER}
                r={CHART_RADIUS}
                fill="none"
                stroke={PROMPT_COLOR}
                strokeWidth={CHART_STROKE}
                strokeDasharray={`${promptArc} ${CHART_CIRCUMFERENCE}`}
                strokeDashoffset={0}
                transform={`rotate(-90 ${CHART_CENTER} ${CHART_CENTER})`}
              />
              {completionArc > 0 ? (
                <circle
                  cx={CHART_CENTER}
                  cy={CHART_CENTER}
                  r={CHART_RADIUS}
                  fill="none"
                  stroke={COMPLETION_COLOR}
                  strokeWidth={CHART_STROKE}
                  strokeDasharray={`${completionArc} ${CHART_CIRCUMFERENCE}`}
                  strokeDashoffset={-promptArc}
                  transform={`rotate(-90 ${CHART_CENTER} ${CHART_CENTER})`}
                />
              ) : null}
            </>
          ) : null}
          <text
            x={CHART_CENTER}
            y={CHART_CENTER - 3}
            textAnchor="middle"
            className="session-usage-donut-value"
          >
            {formatTokens(total || compositionBase)}
          </text>
          <text
            x={CHART_CENTER}
            y={CHART_CENTER + 12}
            textAnchor="middle"
            className="session-usage-donut-label"
          >
            {intl.formatMessage({ id: 'chat.total' })}
          </text>
        </svg>
        <div className="session-usage-legend">
          <div className="session-usage-legend-item">
            <span className="session-usage-legend-dot prompt" />
            <span className="session-usage-legend-label">
              {intl.formatMessage({ id: 'chat.prompt' })}
            </span>
            <strong>{formatTokens(props.promptTokens)}</strong>
            <span className="session-usage-legend-share">
              {compositionBase > 0 ? formatPercent(promptShare * 100) : '-'}
            </span>
          </div>
          <div className="session-usage-legend-item">
            <span className="session-usage-legend-dot completion" />
            <span className="session-usage-legend-label">
              {intl.formatMessage({ id: 'chat.completion' })}
            </span>
            <strong>{formatTokens(props.completionTokens)}</strong>
            <span className="session-usage-legend-share">
              {compositionBase > 0 ? formatPercent(completionShare * 100) : '-'}
            </span>
          </div>
        </div>
      </div>
      <div className="session-usage-gauges">
        <div className="session-usage-gauge">
          <div className="session-usage-gauge-head">
            <span>{intl.formatMessage({ id: 'chat.cache' })}</span>
            <strong>{formatPercent(hasCache ? props.cacheRate : null)}</strong>
          </div>
          <div className="session-usage-progress">
            <span
              className="cache"
              style={{ width: `${hasCache ? cacheRate : 0}%` }}
            />
          </div>
        </div>
        <div className="session-usage-gauge">
          <div className="session-usage-gauge-head">
            <span>{intl.formatMessage({ id: 'chat.currentContext' })}</span>
            <strong>
              {formatPercent(hasContext ? props.currentContext : null)}
            </strong>
          </div>
          <div className="session-usage-progress">
            <span
              className="context"
              style={{ width: `${hasContext ? currentContext : 0}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
