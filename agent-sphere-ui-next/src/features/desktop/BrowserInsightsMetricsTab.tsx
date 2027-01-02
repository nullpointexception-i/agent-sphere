import { getIntl } from '@umijs/max';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  DesktopBridgeMetricRecord,
  DesktopBridgeMetricsPayload,
  DesktopBridgeMetricVerdict,
} from '@/utils/desktopBridge';
import { getDesktopBridge } from '@/utils/desktopBridge';
import {
  BROWSER_METRICS_VERDICTS,
  type BrowserMetricsFilter,
  barWidth,
  buildSparkPath,
  categoryTone,
  filterRecentRecords,
  formatDateTime,
  formatMs,
  formatTime,
  isRecentSuspect,
  lowIsBetterTone,
  percentText,
} from './browserInsightsModel';

const METRICS_FILTERS: Array<{
  key: BrowserMetricsFilter;
  labelId: string;
}> = [
  { key: 'all', labelId: 'desktop.browser.insights.metrics.filterAll' },
  { key: 'suspect', labelId: 'desktop.browser.insights.metrics.filterSuspect' },
  { key: 'failed', labelId: 'desktop.browser.insights.metrics.filterFailed' },
  {
    key: 'unaudited',
    labelId: 'desktop.browser.insights.metrics.filterUnaudited',
  },
];

const VERDICT_LABELS: Record<
  DesktopBridgeMetricVerdict,
  { labelId: string; titleId: string }
> = {
  correct: {
    labelId: 'desktop.browser.insights.metrics.verdictCorrect',
    titleId: 'desktop.browser.insights.metrics.verdictCorrectTitle',
  },
  wrong_element: {
    labelId: 'desktop.browser.insights.metrics.verdictWrongElement',
    titleId: 'desktop.browser.insights.metrics.verdictWrongElementTitle',
  },
  no_effect: {
    labelId: 'desktop.browser.insights.metrics.verdictNoEffect',
    titleId: 'desktop.browser.insights.metrics.verdictNoEffectTitle',
  },
};

function useT() {
  return useCallback(
    (id: string, values?: Record<string, string | number>) =>
      getIntl().formatMessage({ id }, values),
    [],
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : String(error);
}

function MetricBar({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | null;
  tone?: 'warn' | 'bad' | null;
}) {
  return (
    <div className="browser-insights-metric-row">
      <div className="browser-insights-metric-label">
        <span className="browser-insights-muted">{label}</span>
        <span className="browser-insights-num">{percentText(value)}</span>
      </div>
      <div className="browser-insights-bar">
        <i
          className={tone ? `is-${tone}` : ''}
          style={{ width: `${barWidth(value)}%` }}
        />
      </div>
    </div>
  );
}

function MetricTile({
  label,
  value,
  showBar,
  tone,
}: {
  label: string;
  value: number | null;
  showBar?: boolean;
  tone?: 'warn' | 'bad' | null;
}) {
  return (
    <div className="browser-insights-metric-tile">
      <div className="browser-insights-metric-label">
        <span className="browser-insights-muted">{label}</span>
      </div>
      <div className="browser-insights-num browser-insights-num-lg">
        {percentText(value)}
      </div>
      {showBar ? (
        <div className="browser-insights-bar">
          <i
            className={tone ? `is-${tone}` : ''}
            style={{ width: `${barWidth(value)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

function RecentMetricItem({
  record,
  onVerdict,
}: {
  record: DesktopBridgeMetricRecord;
  onVerdict: (
    record: DesktopBridgeMetricRecord,
    verdict: DesktopBridgeMetricVerdict,
  ) => void;
}) {
  const t = useT();
  const suspect = isRecentSuspect(record);
  const target = record.tag ? `<${record.tag}>` : record.cat || 'navigate';
  const chips: string[] = [];
  if (record.alignUsed != null) chips.push(`a${record.alignUsed}`);
  if (record.hitPath && record.hitPath !== 'none') chips.push(record.hitPath);
  if (record.changed === true) {
    chips.push(t('desktop.browser.insights.metrics.chipChanged'));
  }
  if (record.selfChanged === true) {
    chips.push(t('desktop.browser.insights.metrics.chipSelfChanged'));
  }
  if (record.echoOk === true) {
    chips.push(t('desktop.browser.insights.metrics.chipEchoOk'));
  } else if (record.echoOk === false) {
    chips.push(t('desktop.browser.insights.metrics.chipEchoFail'));
  }
  if (record.ms != null) chips.push(formatMs(record.ms));

  return (
    <div className="browser-insights-metric-item">
      <div className="browser-insights-metric-item-head">
        <span className="browser-insights-time">{formatTime(record.t)}</span>
        <span
          className={`browser-insights-action${record.ok ? '' : ' is-failed'}`}
        >
          {record.action}
          {record.ok ? '' : ' !'}
        </span>
        {suspect ? (
          <span className="browser-insights-chip is-flag">
            {t('desktop.browser.insights.metrics.misclickBadge')}
          </span>
        ) : null}
        <span className="browser-insights-votes">
          {BROWSER_METRICS_VERDICTS.map((verdict) => {
            const active = record.verdict === verdict;
            const copy = VERDICT_LABELS[verdict];
            return (
              <button
                key={verdict}
                type="button"
                className={`browser-insights-vote${active ? ' is-on' : ''}`}
                aria-label={t(copy.labelId)}
                aria-pressed={active}
                title={t(copy.titleId)}
                onClick={() => onVerdict(record, verdict)}
              >
                {active ? t(copy.labelId).slice(0, 1) : ''}
              </button>
            );
          })}
        </span>
      </div>
      <div className="browser-insights-metric-item-detail">
        {target}
        {record.text ? ` ${record.text}` : ''}
      </div>
      <div className="browser-insights-metric-item-detail">
        {chips.map((chip) => (
          <span className="browser-insights-chip" key={chip}>
            {chip}
          </span>
        ))}
      </div>
    </div>
  );
}

export function BrowserInsightsMetricsTab() {
  const t = useT();
  const api = getDesktopBridge()?.browser;
  const [payload, setPayload] = useState<DesktopBridgeMetricsPayload | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<BrowserMetricsFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadMetrics = useCallback(async () => {
    if (!api?.metrics) {
      setLoading(false);
      return;
    }
    try {
      const next = await api.metrics();
      setPayload(next);
      setError('');
    } catch (caught) {
      setError(
        t('desktop.browser.insights.metrics.loadFailed', {
          error: errorMessage(caught),
        }),
      );
    } finally {
      setLoading(false);
    }
  }, [api, t]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (!api?.metrics) {
        setLoading(false);
        return;
      }
      try {
        const next = await api.metrics();
        if (!alive) return;
        setPayload(next);
        setError('');
      } catch (caught) {
        if (alive) {
          setError(
            t('desktop.browser.insights.metrics.loadFailed', {
              error: errorMessage(caught),
            }),
          );
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    const off = api?.onInsightsChanged?.((kind) => {
      if (kind === 'metrics') void load();
    });
    return () => {
      alive = false;
      off?.();
    };
  }, [api, t]);

  const recent = useMemo(
    () => filterRecentRecords(payload?.recent || [], filter),
    [filter, payload?.recent],
  );

  const handleVerdict = (
    record: DesktopBridgeMetricRecord,
    verdict: DesktopBridgeMetricVerdict,
  ) => {
    if (!api?.setMetricVerdict) return;
    const next = record.verdict === verdict ? null : verdict;
    void api
      .setMetricVerdict({
        t: record.t,
        commandId: record.commandId,
        verdict: next,
      })
      .then(() => loadMetrics())
      .catch((caught) =>
        setError(
          t('desktop.browser.insights.metrics.loadFailed', {
            error: errorMessage(caught),
          }),
        ),
      );
  };

  const clearMetrics = () => {
    if (!api?.clearMetrics) return;
    setConfirmClear(false);
    void api
      .clearMetrics()
      .then(() => loadMetrics())
      .catch((caught) =>
        setError(
          t('desktop.browser.insights.metrics.loadFailed', {
            error: errorMessage(caught),
          }),
        ),
      );
  };

  const exportMetrics = async () => {
    if (!api?.exportMetrics || exporting) return;
    setExporting(true);
    try {
      const content = await api.exportMetrics();
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `agentsphere-browser-metrics-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2_000);
    } catch (caught) {
      setError(
        t('desktop.browser.insights.metrics.exportFailed', {
          error: errorMessage(caught),
        }),
      );
    } finally {
      setExporting(false);
    }
  };

  if (loading && !payload) {
    return (
      <div className="browser-insights-empty">
        {t('desktop.common.loading')}
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="browser-insights-error">
        {error ||
          t('desktop.browser.insights.metrics.loadFailed', { error: '-' })}
      </div>
    );
  }

  const snapshot = payload.snapshot;
  if (!snapshot.hasData) {
    return (
      <div className="browser-insights-stack">
        {error ? <div className="browser-insights-error">{error}</div> : null}
        <div className="browser-insights-card browser-insights-empty-card">
          {t('desktop.browser.insights.metrics.empty')}
        </div>
      </div>
    );
  }

  const a0 = snapshot.byAlign['0'] || 0;
  const a1 = snapshot.byAlign['1'] || 0;
  const a2 = snapshot.byAlign['2'] || 0;
  const alignTotal = a0 + a1 + a2 || 1;
  const failureEntries = Object.entries(snapshot.byCategory || {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const failureMax = failureEntries[0]?.[1] || 1;
  const sparkPath = buildSparkPath(payload.latencies || []);

  return (
    <div className="browser-insights-stack">
      {error ? <div className="browser-insights-error">{error}</div> : null}
      <div className="browser-insights-card">
        <div className="browser-insights-info-row">
          <span className="browser-insights-info-label">
            {t('desktop.browser.insights.metrics.actions')}
          </span>
          <span className="browser-insights-info-value">
            {t('desktop.browser.insights.metrics.actionsValue', {
              ops: snapshot.ops,
              ok: snapshot.ok,
              fail: snapshot.fail,
            })}
          </span>
        </div>
        <div className="browser-insights-info-row">
          <span className="browser-insights-info-label">
            {t('desktop.browser.insights.metrics.since')}
          </span>
          <span className="browser-insights-info-value">
            {formatDateTime(snapshot.startedAt)}
          </span>
        </div>
        <div className="browser-insights-info-row">
          <span className="browser-insights-info-label">
            {t('desktop.browser.insights.metrics.state')}
          </span>
          <span className="browser-insights-info-value">
            {t(
              payload.enabled
                ? 'desktop.browser.insights.metrics.collecting'
                : 'desktop.browser.insights.metrics.paused',
            )}
          </span>
        </div>
        <div className="browser-insights-info-row">
          <span className="browser-insights-info-label">
            {t('desktop.browser.insights.metrics.decidable')}
          </span>
          <span className="browser-insights-info-value">
            {percentText(snapshot.decidableRate)}
          </span>
        </div>
      </div>

      <div className="browser-insights-card">
        <div className="browser-insights-card-title">
          {t('desktop.browser.insights.metrics.successRates')}
        </div>
        <MetricBar
          label={t('desktop.browser.insights.metrics.executed')}
          value={snapshot.execRate}
        />
        <MetricBar
          label={t('desktop.browser.insights.metrics.effective')}
          value={snapshot.effectRate}
        />
        <MetricBar
          label={t('desktop.browser.insights.metrics.typeExact')}
          value={snapshot.typeRate}
        />
      </div>

      <div className="browser-insights-card">
        <div className="browser-insights-card-title">
          {t('desktop.browser.insights.metrics.alignFallback')}
        </div>
        <div className="browser-insights-stack-bar">
          <i style={{ width: `${(a0 / alignTotal) * 100}%` }} />
          <i style={{ width: `${(a1 / alignTotal) * 100}%` }} />
          <i style={{ width: `${(a2 / alignTotal) * 100}%` }} />
        </div>
        <div className="browser-insights-legend">
          <span>
            {t('desktop.browser.insights.metrics.firstTry')} <b>{a0}</b>
          </span>
          <span>
            {t('desktop.browser.insights.metrics.secondTry')} <b>{a1}</b>
          </span>
          <span>
            {t('desktop.browser.insights.metrics.thirdTry')} <b>{a2}</b>
          </span>
          <span>
            {t('desktop.browser.insights.metrics.rescued')}{' '}
            <b>{percentText(snapshot.alignRescued)}</b>
          </span>
        </div>
      </div>

      <div className="browser-insights-card">
        <div className="browser-insights-card-title">
          {t('desktop.browser.insights.metrics.precisionSignals')}
        </div>
        <div className="browser-insights-metric-grid">
          <MetricTile
            label={t('desktop.browser.insights.metrics.misclickSuspect')}
            value={snapshot.misclickRate}
            showBar
            tone={lowIsBetterTone(snapshot.misclickRate)}
          />
          <MetricTile
            label={t('desktop.browser.insights.metrics.echoWrong')}
            value={snapshot.echoFailRate}
            showBar
            tone={lowIsBetterTone(snapshot.echoFailRate)}
          />
          <MetricTile
            label={t('desktop.browser.insights.metrics.ambiguousFallback')}
            value={snapshot.degradedRate}
          />
          <MetricTile
            label={t('desktop.browser.insights.metrics.labelRetargeted')}
            value={snapshot.retargetRate}
          />
          <MetricTile
            label={t('desktop.browser.insights.metrics.neverSettled')}
            value={snapshot.unsettledRate}
          />
          <MetricTile
            label={t('desktop.browser.insights.metrics.crossFrameCdp')}
            value={snapshot.crossFrameRate}
          />
        </div>
      </div>

      <div className="browser-insights-card">
        <div className="browser-insights-card-title">
          {t('desktop.browser.insights.metrics.failureBreakdown')}
          {failureEntries.length ? (
            <span className="browser-insights-muted">
              {' '}
              ({failureEntries.reduce((sum, [, count]) => sum + count, 0)})
            </span>
          ) : null}
        </div>
        {failureEntries.length ? (
          failureEntries.map(([category, count]) => (
            <div className="browser-insights-category-row" key={category}>
              <span>{category}</span>
              <span
                className={`browser-insights-category-bar is-${categoryTone(category)}`}
                style={{
                  width: `${Math.max(2, Math.round((count / failureMax) * 100))}%`,
                }}
              />
              <span className="browser-insights-num">{count}</span>
            </div>
          ))
        ) : (
          <div className="browser-insights-empty-inline">
            {t('desktop.browser.insights.metrics.noFailures')}
          </div>
        )}
      </div>

      <div className="browser-insights-card">
        <div className="browser-insights-card-title">
          {t('desktop.browser.insights.metrics.latency')}
        </div>
        <div className="browser-insights-legend">
          <span>
            {t('desktop.browser.insights.metrics.p50')}{' '}
            <b>{formatMs(snapshot.lat.p50)}</b>
          </span>
          <span>
            {t('desktop.browser.insights.metrics.p95')}{' '}
            <b>{formatMs(snapshot.lat.p95)}</b>
          </span>
          <span>
            {t('desktop.browser.insights.metrics.max')}{' '}
            <b>{formatMs(snapshot.lat.max)}</b>
          </span>
        </div>
        {sparkPath ? (
          <svg
            className="browser-insights-spark"
            viewBox="0 0 100 20"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={sparkPath} />
          </svg>
        ) : null}
      </div>

      <div className="browser-insights-card">
        <div className="browser-insights-card-title">
          {t('desktop.browser.insights.metrics.sessions')}
          <span className="browser-insights-muted">
            {' '}
            ({snapshot.sessions.count})
          </span>
        </div>
        <div className="browser-insights-legend">
          <span>
            {t('desktop.browser.insights.metrics.firstTryOk')}{' '}
            <b>{percentText(snapshot.sessions.firstTryRate)}</b>
          </span>
          <span>
            {t('desktop.browser.insights.metrics.avgActions')}{' '}
            <b>
              {snapshot.sessions.avgOps == null
                ? '-'
                : snapshot.sessions.avgOps.toFixed(1)}
            </b>
          </span>
        </div>
      </div>

      <div className="browser-insights-card">
        <div className="browser-insights-card-title">
          {t('desktop.browser.insights.metrics.recentDetail')}
          <span className="browser-insights-muted"> ({recent.length})</span>
        </div>
        <div className="browser-insights-filters">
          {METRICS_FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`browser-insights-filter-btn${filter === item.key ? ' is-active' : ''}`}
              onClick={() => setFilter(item.key)}
            >
              {t(item.labelId)}
            </button>
          ))}
        </div>
        <div className="browser-insights-metric-list">
          {recent.length ? (
            recent.map((record) => (
              <RecentMetricItem
                key={`${record.t}:${record.commandId}:${record.action}`}
                record={record}
                onVerdict={handleVerdict}
              />
            ))
          ) : (
            <div className="browser-insights-empty-inline">
              {t('desktop.browser.insights.metrics.noMatches')}
            </div>
          )}
        </div>
        {confirmClear ? (
          <div className="browser-insights-confirm">
            <span>{t('desktop.browser.insights.metrics.clearConfirm')}</span>
            <div className="browser-insights-confirm-actions">
              <button
                type="button"
                className="browser-insights-danger-btn"
                onClick={clearMetrics}
              >
                {t('desktop.browser.insights.metrics.confirmClear')}
              </button>
              <button
                type="button"
                className="browser-insights-ghost-btn"
                onClick={() => setConfirmClear(false)}
              >
                {t('desktop.common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="browser-insights-metric-actions">
            <button
              type="button"
              className="browser-insights-ghost-btn"
              disabled={exporting}
              onClick={() => void exportMetrics()}
            >
              {t('desktop.browser.insights.metrics.export')}
            </button>
            <button
              type="button"
              className="browser-insights-danger-btn"
              onClick={() => setConfirmClear(true)}
            >
              {t('desktop.browser.insights.metrics.clear')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
