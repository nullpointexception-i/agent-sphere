import { useIntl } from '@umijs/max';
import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  formatTrendTick,
  niceTrendMax,
  type RunUsagePoint,
} from '@/features/chat/runModel';
import { formatTrendTime } from '@/models/context';
import { formatTokens } from '@/utils/format';

export interface TokenTrendSeries {
  key: string;
  label: string;
  color: string;
}

export interface TokenTrendPoint extends RunUsagePoint {
  sequence: number;
}

interface TokenTrendChartProps {
  points: TokenTrendPoint[];
  series: TokenTrendSeries[];
  hiddenSeries: Set<string>;
  xAxisLabel: string;
  yAxisLabel: string;
  ariaLabel: string;
}

const CHART_HEIGHT = 236;
const MIN_WIDTH = 260;
const FALLBACK_WIDTH = 560;
const CHART_MARGIN = { top: 12, right: 14, bottom: 36, left: 46 };
const Y_TICK_COUNT = 4;
const MAX_X_TICKS = 6;

function niceTickValue(value: number): string {
  if (!Number.isFinite(value)) return '-';
  return formatTokens(value);
}

export function TokenTrendChart(props: TokenTrendChartProps) {
  const intl = useIntl();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const update = () => {
      const next = Math.max(
        MIN_WIDTH,
        Math.round(node.clientWidth || FALLBACK_WIDTH),
      );
      setWidth(next);
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const points = props.points;
  if (!points.length) return null;

  const visibleSeries = props.series.filter(
    (item) => !props.hiddenSeries.has(item.key),
  );
  const plotWidth = Math.max(
    10,
    width - CHART_MARGIN.left - CHART_MARGIN.right,
  );
  const plotHeight = CHART_HEIGHT - CHART_MARGIN.top - CHART_MARGIN.bottom;
  const xFor = (index: number) =>
    points.length <= 1
      ? CHART_MARGIN.left + plotWidth / 2
      : CHART_MARGIN.left + (index / (points.length - 1)) * plotWidth;
  const rawMax = points.reduce((max, point) => {
    for (const item of visibleSeries) {
      const value = Number(point[item.key]) || 0;
      if (value > max) max = value;
    }
    return max;
  }, 0);
  const yMax = niceTrendMax(rawMax);
  const yFor = (value: number) =>
    CHART_MARGIN.top +
    plotHeight -
    (yMax > 0 ? Math.min(1, Math.max(0, value / yMax)) * plotHeight : 0);

  const yTicks = Array.from(
    { length: Y_TICK_COUNT + 1 },
    (_, index) => (yMax * index) / Y_TICK_COUNT,
  );
  const xTickCount = Math.min(MAX_X_TICKS, Math.max(2, points.length));
  const xTickIndexes =
    points.length <= 1
      ? [0]
      : Array.from(
          new Set(
            Array.from({ length: xTickCount }, (_, index) =>
              Math.round((index * (points.length - 1)) / (xTickCount - 1)),
            ),
          ),
        );
  const hoverPoint =
    hoverIndex != null ? points[Math.min(points.length - 1, hoverIndex)] : null;
  const hoverX = hoverIndex != null ? xFor(hoverIndex) : null;
  const tooltipLeft =
    hoverX != null ? Math.min(82, Math.max(18, (hoverX / width) * 100)) : 0;

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const relativeX = event.clientX - rect.left;
    const ratio = Math.min(
      1,
      Math.max(0, (relativeX - CHART_MARGIN.left) / plotWidth),
    );
    const index =
      points.length <= 1 ? 0 : Math.round(ratio * (points.length - 1));
    setHoverIndex(index);
  };

  return (
    <div className="token-trend-chart-wrap" ref={wrapRef}>
      <svg
        className="token-trend-chart"
        width={width}
        height={CHART_HEIGHT}
        viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
        role="img"
        aria-label={props.ariaLabel}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoverIndex(null)}
      >
        <title>{props.ariaLabel}</title>
        {yTicks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={`y-${tick}`}>
              <line
                className="token-trend-grid"
                x1={CHART_MARGIN.left}
                x2={CHART_MARGIN.left + plotWidth}
                y1={y}
                y2={y}
              />
              <text
                className="token-trend-tick"
                x={CHART_MARGIN.left - 8}
                y={y + 3}
                textAnchor="end"
              >
                {niceTickValue(tick)}
              </text>
            </g>
          );
        })}
        {xTickIndexes.map((index) => {
          const x = xFor(index);
          return (
            <g key={`x-${index}`}>
              <line
                className="token-trend-grid token-trend-grid-v"
                x1={x}
                x2={x}
                y1={CHART_MARGIN.top}
                y2={CHART_MARGIN.top + plotHeight}
              />
              <text
                className="token-trend-tick"
                x={x}
                y={CHART_MARGIN.top + plotHeight + 16}
                textAnchor="middle"
              >
                {formatTrendTick(points[index]?.sequence ?? index + 1)}
              </text>
            </g>
          );
        })}
        <text
          className="token-trend-axis-title"
          x={CHART_MARGIN.left + plotWidth / 2}
          y={CHART_HEIGHT - 5}
          textAnchor="middle"
        >
          {props.xAxisLabel}
        </text>
        <text
          className="token-trend-axis-title"
          x={12}
          y={CHART_MARGIN.top + plotHeight / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${CHART_MARGIN.top + plotHeight / 2})`}
        >
          {props.yAxisLabel}
        </text>
        {visibleSeries.map((item) => {
          const path = points
            .map((point, index) => {
              const prefix = index === 0 ? 'M' : 'L';
              return `${prefix} ${xFor(index).toFixed(1)} ${yFor(Number(point[item.key]) || 0).toFixed(1)}`;
            })
            .join(' ');
          if (points.length === 1) {
            return (
              <circle
                key={item.key}
                cx={xFor(0)}
                cy={yFor(Number(points[0][item.key]) || 0)}
                r={3}
                fill={item.color}
              />
            );
          }
          return (
            <path
              key={item.key}
              className="token-trend-line"
              d={path}
              stroke={item.color}
            />
          );
        })}
        {hoverIndex != null ? (
          <>
            <line
              className="token-trend-hover-line"
              x1={xFor(hoverIndex)}
              x2={xFor(hoverIndex)}
              y1={CHART_MARGIN.top}
              y2={CHART_MARGIN.top + plotHeight}
            />
            {visibleSeries.map((item) => (
              <circle
                key={`dot-${item.key}`}
                cx={xFor(hoverIndex)}
                cy={yFor(Number(points[hoverIndex]?.[item.key]) || 0)}
                r={3}
                fill={item.color}
                stroke="#fff"
                strokeWidth={1.5}
              />
            ))}
          </>
        ) : null}
      </svg>
      {hoverPoint ? (
        <div
          className="token-trend-tooltip"
          style={{ left: `${tooltipLeft}%` }}
        >
          <div className="token-trend-tooltip-head">
            <strong>
              {intl.formatMessage(
                { id: 'chat.runTrend.tooltipSeq' },
                { seq: hoverPoint.sequence },
              )}
            </strong>
            <span>{formatTrendTime(hoverPoint.createdAt)}</span>
          </div>
          {visibleSeries.map((item) => (
            <div className="token-trend-tooltip-row" key={item.key}>
              <span>
                <i style={{ background: item.color }} />
                {item.label}
              </span>
              <strong>{formatTokens(Number(hoverPoint[item.key]) || 0)}</strong>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
