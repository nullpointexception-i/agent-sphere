import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Spin } from 'antd';
import { useMemo, useState } from 'react';
import { TIMING } from '@/constants/timing';
import {
  TokenTrendChart,
  type TokenTrendPoint,
  type TokenTrendSeries,
} from '@/features/chat/components/TokenTrendChart';
import {
  RUN_TREND_SERIES,
  RUN_USAGE_SERIES_LIMIT,
  type RunUsagePoint,
  tokenTrendStats,
  tokenTrendWindowUsage,
} from '@/features/chat/runModel';
import { useTenantId } from '@/hooks/useTenantId';
import { runApi } from '@/services/agentSphere/runs';
import { cacheHitRate, formatTokens } from '@/utils/format';
import { tenantQueryKey } from '@/utils/queryKeys';

interface RunTokenTrendPanelProps {
  runId: number;
  sessionId: number;
}

export function RunTokenTrendPanel(props: RunTokenTrendPanelProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const [mode, setMode] = useState<'main' | 'all'>('main');
  const [hiddenSeries, setHiddenSeries] = useState<Set<string>>(
    () => new Set(),
  );

  const seriesQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'run-usage-series',
      props.runId,
      props.sessionId,
    ),
    queryFn: ({ signal }) =>
      runApi.usageSeries(
        {
          runId: props.runId,
          sessionId: props.sessionId,
          afterId: 0,
          limit: RUN_USAGE_SERIES_LIMIT,
        },
        { signal },
      ),
    refetchInterval: TIMING.USAGE_REFRESH_MS,
    placeholderData: keepPreviousData,
  });

  const points = (seriesQuery.data?.points || []) as RunUsagePoint[];
  const { mainPoints, latest, peak, average } = tokenTrendStats(points);
  const visiblePoints = mode === 'main' ? mainPoints : points;
  const windowCacheRate = cacheHitRate(tokenTrendWindowUsage(visiblePoints));
  const series: TokenTrendSeries[] = useMemo(
    () =>
      RUN_TREND_SERIES.map((item) => ({
        key: item.key,
        color: item.color,
        label: intl.formatMessage({ id: item.labelKey }),
      })),
    [intl],
  );
  const chartPoints: TokenTrendPoint[] = useMemo(() => {
    const sequenceById = new Map(
      points.map((point, index) => [point.id, index + 1]),
    );
    return visiblePoints.map((point, index) => ({
      ...point,
      sequence: sequenceById.get(point.id) ?? index + 1,
    }));
  }, [points, visiblePoints]);

  const toggleSeries = (key: string) => {
    setHiddenSeries((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (seriesQuery.isLoading && !points.length) {
    return (
      <div className="loading-block">
        <Spin />
      </div>
    );
  }
  if (seriesQuery.isError && !points.length) {
    return (
      <div className="empty-block">
        {intl.formatMessage({ id: 'chat.runTrend.loadFailed' })}
      </div>
    );
  }
  if (!points.length) {
    return (
      <div className="empty-block">
        {intl.formatMessage({ id: 'chat.runTrend.empty' })}
      </div>
    );
  }

  const stats = [
    {
      key: 'latest',
      label: intl.formatMessage({ id: 'chat.runTrend.latestContext' }),
      value: formatTokens(latest?.promptTokens),
    },
    {
      key: 'peak',
      label: intl.formatMessage({ id: 'chat.runTrend.peak' }),
      value: formatTokens(peak),
    },
    {
      key: 'average',
      label: intl.formatMessage({ id: 'chat.runTrend.average' }),
      value: formatTokens(average),
    },
    {
      key: 'cache',
      label: intl.formatMessage({ id: 'chat.runTrend.windowCacheRate' }),
      value: windowCacheRate != null ? `${windowCacheRate}%` : '-',
      title: intl.formatMessage(
        { id: 'chat.runCacheDetail' },
        {
          hit: formatTokens(
            tokenTrendWindowUsage(visiblePoints).cacheHitTokens,
          ),
          miss: formatTokens(
            tokenTrendWindowUsage(visiblePoints).cacheMissTokens,
          ),
        },
      ),
    },
  ];

  return (
    <div className="run-trend-panel">
      <div className="run-trend-card">
        <div className="run-trend-stats">
          {stats.map((item) => (
            <div className="run-trend-stat" key={item.key} title={item.title}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </div>
          ))}
        </div>
        <div className="run-trend-head">
          <div className="token-trend-legend">
            {series.map((item) => {
              const hidden = hiddenSeries.has(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`token-trend-legend-item ${hidden ? 'hidden' : ''}`}
                  aria-pressed={!hidden}
                  onClick={() => toggleSeries(item.key)}
                >
                  <span
                    className="token-trend-legend-line"
                    style={{ background: item.color }}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
          <div className="run-trend-mode">
            <button
              type="button"
              className={`run-trend-mode-btn ${mode === 'main' ? 'active' : ''}`}
              aria-pressed={mode === 'main'}
              onClick={() => setMode('main')}
            >
              {intl.formatMessage({ id: 'chat.runTrend.modeMain' })}
            </button>
            <button
              type="button"
              className={`run-trend-mode-btn ${mode === 'all' ? 'active' : ''}`}
              aria-pressed={mode === 'all'}
              onClick={() => setMode('all')}
            >
              {intl.formatMessage({ id: 'chat.runTrend.modeAll' })}
            </button>
          </div>
        </div>
        {chartPoints.length ? (
          <TokenTrendChart
            points={chartPoints}
            series={series}
            hiddenSeries={hiddenSeries}
            xAxisLabel={intl.formatMessage({ id: 'chat.runTrend.xAxis' })}
            yAxisLabel={intl.formatMessage({ id: 'chat.runTrend.yAxis' })}
            ariaLabel={intl.formatMessage({ id: 'chat.runTrendTab' })}
          />
        ) : (
          <div className="run-trend-empty">
            {intl.formatMessage({ id: 'chat.runTrend.empty' })}
          </div>
        )}
        <div className="run-trend-hint">
          {intl.formatMessage(
            { id: 'chat.runTrend.windowHint' },
            { limit: RUN_USAGE_SERIES_LIMIT },
          )}
          {seriesQuery.data?.hasMore
            ? intl.formatMessage({ id: 'chat.runTrend.older' })
            : ''}
        </div>
      </div>
    </div>
  );
}
