import type { DesktopBridgeMetricRecord } from '@/utils/desktopBridge';

export type BrowserInsightsTab =
  'info' | 'devices' | 'metrics' | 'settings' | 'logs';
export type BrowserMetricsFilter = 'all' | 'suspect' | 'failed' | 'unaudited';

export const BROWSER_INSIGHTS_TABS: BrowserInsightsTab[] = [
  'info',
  'devices',
  'metrics',
  'settings',
  'logs',
];

export const METRICS_FILTER_CAP = 20;
export const BROWSER_METRICS_VERDICTS = [
  'correct',
  'wrong_element',
  'no_effect',
] as const;

const CATEGORY_TONE: Record<string, 'red' | 'amber' | 'gray'> = {
  not_found: 'red',
  occluded: 'red',
  ambiguous: 'amber',
  not_interactable: 'amber',
  timeout: 'gray',
};

export function percentText(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return `${value.toFixed(1)}%`;
}

export function barWidth(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function formatMs(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return value >= 1000
    ? `${(value / 1000).toFixed(2)}s`
    : `${Math.round(value)}ms`;
}

export function formatTime(value: number): string {
  if (!Number.isFinite(value)) return '';
  return new Date(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDateTime(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return new Date(value).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function lowIsBetterTone(
  value: number | null | undefined,
): 'warn' | 'bad' | null {
  if (value == null || !Number.isFinite(value)) return null;
  if (value <= 2) return null;
  if (value <= 5) return 'warn';
  return 'bad';
}

export function categoryTone(category: string): 'red' | 'amber' | 'gray' {
  return CATEGORY_TONE[category] || 'gray';
}

export function sortRecentRecords(
  records: DesktopBridgeMetricRecord[],
): DesktopBridgeMetricRecord[] {
  return records.slice().sort((a, b) => {
    const aSuspect = a.changed === true && a.selfChanged === false ? 1 : 0;
    const bSuspect = b.changed === true && b.selfChanged === false ? 1 : 0;
    if (aSuspect !== bSuspect) return bSuspect - aSuspect;
    const aAudit = a.needsAudit && !a.verdict ? 1 : 0;
    const bAudit = b.needsAudit && !b.verdict ? 1 : 0;
    if (aAudit !== bAudit) return bAudit - aAudit;
    return b.t - a.t;
  });
}

export function filterRecentRecords(
  records: DesktopBridgeMetricRecord[],
  filter: BrowserMetricsFilter,
): DesktopBridgeMetricRecord[] {
  let filtered = records;
  if (filter === 'suspect') {
    filtered = filtered.filter(
      (item) => item.changed === true && item.selfChanged === false,
    );
  } else if (filter === 'failed') {
    filtered = filtered.filter((item) => !item.ok);
  } else if (filter === 'unaudited') {
    filtered = filtered.filter((item) => item.needsAudit && !item.verdict);
  }
  return sortRecentRecords(filtered).slice(0, METRICS_FILTER_CAP);
}

export function isRecentSuspect(record: DesktopBridgeMetricRecord): boolean {
  return record.changed === true && record.selfChanged === false;
}

export function buildSparkPath(values: number[]): string {
  if (values.length < 2) return '';
  const max = Math.max(...values) || 1;
  const step = 100 / (values.length - 1);
  return values
    .map((value, index) => {
      const x = (index * step).toFixed(2);
      const y = (19 - (value / max) * 18).toFixed(2);
      return `${index === 0 ? 'M' : 'L'}${x} ${y}`;
    })
    .join(' ');
}

export const SOURCE_LABEL_KEYS: Record<string, string> = {
  CONSOLE: 'desktop.browser.insights.devices.sourceConsole',
  WIDGET: 'desktop.browser.insights.devices.sourceWidget',
  DESKTOP: 'desktop.browser.insights.devices.sourceDesktop',
  DESKTOP_EMBEDDED: 'desktop.browser.insights.devices.sourceDesktop',
};
