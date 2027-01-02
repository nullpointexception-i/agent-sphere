import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  BrowserLogEntry,
  BrowserMetricRecord,
  BrowserMetricsPayload,
  BrowserMetricsSnapshot,
  BrowserMetricVerdict,
  BrowserSettings,
} from '../../shared/types';

const METRICS_FILE = 'browser-metrics.json';
const LOGS_FILE = 'browser-logs.json';
const SCHEMA_VERSION = 1;
const RECENT_CAP = 300;
const LATENCY_CAP = 200;
const SESSION_CAP = 100;
const LOGS_CAP = 200;
const DEFAULT_SAMPLE_RATE = 0.05;

interface BrowserMetricsCounters {
  ops: number;
  ok: number;
  fail: number;
  changed: number;
  selfChanged: number;
  selfChangedUnknown: number;
  effectCounted: number;
  echoOk: number;
  echoFail: number;
  misclickSuspect: number;
  degraded: number;
  retargeted: number;
  settledFail: number;
}

interface BrowserMetricsState {
  v: number;
  startedAt: number;
  updatedAt: number;
  lastRecordAt: number;
  counters: BrowserMetricsCounters;
  byCategory: Record<string, number>;
  byAction: Record<string, { ops: number; ok: number }>;
  byAlign: Record<string, number>;
  byHitPath: Record<string, number>;
  sessions: Record<string, { ops: number; ok: number; firstOk: boolean | null }>;
  latencies: number[];
}

export interface BrowserWriteActionInput {
  commandId?: string;
  sessionId?: number | string | null;
  action: string;
  ok: boolean;
  cat?: string | null;
  ms?: number | null;
  alignUsed?: number | null;
  alignsTried?: number | null;
  hitPath?: string;
  degraded?: boolean;
  matches?: number | null;
  retargeted?: boolean;
  settled?: boolean | null;
  assertState?: string | null;
  interceptor?: string | null;
  tag?: string;
  text?: string;
  changed?: boolean;
  selfChanged?: boolean;
  echoOk?: boolean | null;
}

export interface BrowserNavigateInput {
  commandId?: string;
  sessionId?: number | string | null;
  ok: boolean;
  cat?: string | null;
  ms?: number | null;
  reused?: boolean;
}

function emptyCounters(): BrowserMetricsCounters {
  return {
    ops: 0,
    ok: 0,
    fail: 0,
    changed: 0,
    selfChanged: 0,
    selfChangedUnknown: 0,
    effectCounted: 0,
    echoOk: 0,
    echoFail: 0,
    misclickSuspect: 0,
    degraded: 0,
    retargeted: 0,
    settledFail: 0,
  };
}

function emptyState(): BrowserMetricsState {
  return {
    v: SCHEMA_VERSION,
    startedAt: Date.now(),
    updatedAt: Date.now(),
    lastRecordAt: 0,
    counters: emptyCounters(),
    byCategory: {},
    byAction: {},
    byAlign: { 0: 0, 1: 0, 2: 0 },
    byHitPath: { main: 0, cdp: 0, skipped: 0, none: 0 },
    sessions: {},
    latencies: [],
  };
}

function emptySnapshot(): BrowserMetricsSnapshot {
  return {
    hasData: false,
    startedAt: null,
    updatedAt: null,
    lastRecordAt: null,
    ops: 0,
    ok: 0,
    fail: 0,
    execRate: null,
    effectRate: null,
    typeRate: null,
    decidableRate: null,
    misclickRate: null,
    echoFailRate: null,
    degradedRate: null,
    retargetRate: null,
    unsettledRate: null,
    crossFrameRate: null,
    alignRescued: null,
    byAlign: { 0: 0, 1: 0, 2: 0 },
    byCategory: {},
    byAction: {},
    byHitPath: {},
    lat: { p50: null, p95: null, max: null },
    sessions: { count: 0, firstTryRate: null, avgOps: null },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeState(raw: unknown): BrowserMetricsState {
  if (!isRecord(raw) || !isRecord(raw.counters) || !Array.isArray(raw.latencies)) {
    return emptyState();
  }
  const base = emptyState();
  const counters = { ...base.counters };
  for (const key of Object.keys(counters) as Array<keyof BrowserMetricsCounters>) {
    const value = Number((raw.counters as Record<string, unknown>)[key]);
    counters[key] = Number.isFinite(value) ? value : 0;
  }
  return {
    v: Number(raw.v) || SCHEMA_VERSION,
    startedAt: Number(raw.startedAt) || base.startedAt,
    updatedAt: Number(raw.updatedAt) || base.updatedAt,
    lastRecordAt: Number(raw.lastRecordAt) || 0,
    counters,
    byCategory: isRecord(raw.byCategory)
      ? (raw.byCategory as Record<string, number>)
      : {},
    byAction: isRecord(raw.byAction)
      ? (raw.byAction as Record<string, { ops: number; ok: number }>)
      : {},
    byAlign: isRecord(raw.byAlign)
      ? (raw.byAlign as Record<string, number>)
      : { 0: 0, 1: 0, 2: 0 },
    byHitPath: isRecord(raw.byHitPath)
      ? (raw.byHitPath as Record<string, number>)
      : { main: 0, cdp: 0, skipped: 0, none: 0 },
    sessions: isRecord(raw.sessions)
      ? (raw.sessions as BrowserMetricsState['sessions'])
      : {},
    latencies: (raw.latencies as unknown[])
      .map((item) => Number(item))
      .filter((item) => Number.isFinite(item))
      .slice(-LATENCY_CAP),
  };
}

function normalizeRecent(raw: unknown): BrowserMetricRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is BrowserMetricRecord =>
      isRecord(item) && typeof item.action === 'string' && typeof item.t === 'number',
    )
    .slice(-RECENT_CAP);
}

function normalizeLogs(raw: unknown): BrowserLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is BrowserLogEntry =>
      isRecord(item) && typeof item.action === 'string' && typeof item.time === 'number',
    )
    .slice(-LOGS_CAP);
}

function pct(num: number, den: number): number | null {
  if (!den) return null;
  return (num / den) * 100;
}

function percentile(sorted: number[], value: number): number | null {
  if (!sorted.length) return null;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((value / 100) * sorted.length) - 1),
  );
  return sorted[idx];
}

function buildSnapshot(state: BrowserMetricsState | null): BrowserMetricsSnapshot {
  if (!state || !state.counters || state.counters.ops === 0) {
    return emptySnapshot();
  }
  const counters = state.counters;
  const typeAction = state.byAction.type || { ops: 0, ok: 0 };
  const decidable = counters.selfChanged + counters.selfChangedUnknown;
  const sorted = state.latencies.slice().sort((a, b) => a - b);
  let sessionCount = 0;
  let firstTryOk = 0;
  let totalOps = 0;
  for (const value of Object.values(state.sessions || {})) {
    sessionCount += 1;
    totalOps += value.ops;
    if (value.firstOk) firstTryOk += 1;
  }
  const alignRescuedTotal =
    (state.byAlign['1'] || 0) + (state.byAlign['2'] || 0);
  const alignOkTotal = (state.byAlign['0'] || 0) + alignRescuedTotal;
  return {
    hasData: true,
    startedAt: state.startedAt,
    updatedAt: state.updatedAt,
    lastRecordAt: state.lastRecordAt,
    ops: counters.ops,
    ok: counters.ok,
    fail: counters.fail,
    execRate: pct(counters.ok, counters.ops),
    effectRate: pct(counters.effectCounted, counters.ok),
    typeRate: pct(counters.echoOk, typeAction.ok),
    decidableRate: pct(counters.selfChanged, decidable),
    misclickRate: pct(counters.misclickSuspect, counters.selfChanged),
    echoFailRate: pct(counters.echoFail, typeAction.ok),
    degradedRate: pct(counters.degraded, counters.ops),
    retargetRate: pct(counters.retargeted, counters.ops),
    unsettledRate: pct(counters.settledFail, counters.ops),
    crossFrameRate: pct(state.byHitPath.cdp, counters.ops),
    alignRescued: pct(alignRescuedTotal, alignOkTotal),
    byAlign: {
      0: state.byAlign['0'] || 0,
      1: state.byAlign['1'] || 0,
      2: state.byAlign['2'] || 0,
    },
    byCategory: { ...state.byCategory },
    byAction: { ...state.byAction },
    byHitPath: { ...state.byHitPath },
    lat: {
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      max: sorted.length ? sorted[sorted.length - 1] : null,
    },
    sessions: {
      count: sessionCount,
      firstTryRate: pct(firstTryOk, sessionCount),
      avgOps: sessionCount ? totalOps / sessionCount : null,
    },
  };
}

function applyCommon(state: BrowserMetricsState, record: BrowserMetricRecord, now: number): void {
  const counters = state.counters;
  counters.ops += 1;
  if (record.ok) counters.ok += 1;
  else counters.fail += 1;
  if (!record.ok && record.cat) {
    state.byCategory[record.cat] = (state.byCategory[record.cat] || 0) + 1;
  }
  const action = state.byAction[record.action] || (state.byAction[record.action] = { ops: 0, ok: 0 });
  action.ops += 1;
  if (record.ok) action.ok += 1;
  if (Number.isFinite(record.ms)) {
    state.latencies.push(Math.round(Number(record.ms)));
    if (state.latencies.length > LATENCY_CAP) {
      state.latencies.splice(0, state.latencies.length - LATENCY_CAP);
    }
  }
  if (record.sessionId != null) {
    const session = state.sessions[String(record.sessionId)] || (state.sessions[String(record.sessionId)] = { ops: 0, ok: 0, firstOk: null });
    session.ops += 1;
    if (record.ok) session.ok += 1;
    if (session.firstOk === null) session.firstOk = record.ok;
    const ids = Object.keys(state.sessions);
    if (ids.length > SESSION_CAP) {
      for (let i = 0; i < ids.length - SESSION_CAP; i += 1) delete state.sessions[ids[i]];
    }
  }
  state.updatedAt = now;
  state.lastRecordAt = now;
}

function normalizeVerdict(value: unknown): BrowserMetricVerdict | null {
  return value === 'correct' || value === 'wrong_element' || value === 'no_effect'
    ? value
    : null;
}

/** Local-only browser diagnostics store: automation metrics, audit verdicts and operation logs. */
export class BrowserInsightsStore {
  private state: BrowserMetricsState = emptyState();
  private recent: BrowserMetricRecord[] = [];
  private logs: BrowserLogEntry[] = [];
  private writeChain: Promise<void> = Promise.resolve();
  private readonly ready: Promise<void>;

  constructor(private readonly directory: string) {
    this.ready = this.load();
  }

  private file(name: string): string {
    return path.join(this.directory, name);
  }

  private async readJson(name: string): Promise<unknown> {
    try {
      const text = await readFile(this.file(name), 'utf8');
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }

  private async load(): Promise<void> {
    const [metricsRaw, logsRaw] = await Promise.all([
      this.readJson(METRICS_FILE),
      this.readJson(LOGS_FILE),
    ]);
    if (isRecord(metricsRaw)) {
      this.state = normalizeState(metricsRaw.state);
      this.recent = normalizeRecent(metricsRaw.recent);
    }
    this.logs = normalizeLogs(logsRaw);
  }

  private persist(name: string, data: unknown): Promise<void> {
    const write = async (): Promise<void> => {
      try {
        await mkdir(this.directory, { recursive: true });
        const target = this.file(name);
        const tmp = `${target}.${process.pid}.tmp`;
        await writeFile(tmp, JSON.stringify(data));
        await rename(tmp, target);
      } catch {
        // Diagnostics persistence must never break browser automation.
      }
    };
    this.writeChain = this.writeChain.then(write, write);
    return this.writeChain;
  }

  private persistMetrics(): Promise<void> {
    return this.persist(METRICS_FILE, { state: this.state, recent: this.recent });
  }

  private persistLogs(): Promise<void> {
    return this.persist(LOGS_FILE, this.logs);
  }

  async getMetricsPayload(settings: BrowserSettings): Promise<BrowserMetricsPayload> {
    await this.ready;
    return {
      enabled: Boolean(settings.metricsEnabled),
      snapshot: buildSnapshot(this.state),
      recent: this.recent.map((item) => ({ ...item })),
      latencies: this.state.latencies.slice(),
    };
  }

  async setMetricVerdict(t: number, commandId: string, verdict: BrowserMetricVerdict | null): Promise<void> {
    await this.ready;
    const hit = this.recent.find((item) => item.t === t && item.commandId === commandId);
    if (!hit) return;
    hit.verdict = normalizeVerdict(verdict);
    await this.persistMetrics();
  }

  async clearMetrics(): Promise<void> {
    await this.ready;
    this.state = emptyState();
    this.recent = [];
    await this.persistMetrics();
  }

  async exportMetrics(): Promise<string> {
    await this.ready;
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      state: this.state,
      recent: this.recent,
    }, null, 2);
  }

  async getLogs(): Promise<BrowserLogEntry[]> {
    await this.ready;
    return this.logs.map((item) => ({ ...item }));
  }

  async addLog(entry: BrowserLogEntry): Promise<void> {
    await this.ready;
    this.logs.push(entry);
    if (this.logs.length > LOGS_CAP) {
      this.logs.splice(0, this.logs.length - LOGS_CAP);
    }
    await this.persistLogs();
  }

  async clearLogs(): Promise<void> {
    await this.ready;
    this.logs = [];
    await this.persistLogs();
  }

  async recordWriteAction(input: BrowserWriteActionInput, settings: BrowserSettings): Promise<void> {
    if (!settings.metricsEnabled) return;
    await this.ready;
    const now = Date.now();
    const sampleRate = settings.metricAudit
      ? Math.max(0, Math.min(100, Number(settings.metricSample) || 5)) / 100
      : 0;
    const selfChanged = input.selfChanged;
    const record: BrowserMetricRecord = {
      t: now,
      commandId: input.commandId || '',
      sessionId: input.sessionId ?? null,
      action: input.action || '',
      ok: Boolean(input.ok),
      cat: input.cat || null,
      ms: Number.isFinite(Number(input.ms)) ? Number(input.ms) : null,
      alignUsed: input.alignUsed == null ? null : input.alignUsed,
      alignsTried: input.alignsTried == null ? null : input.alignsTried,
      hitPath: input.hitPath || 'none',
      degraded: Boolean(input.degraded),
      matches: input.matches == null ? null : input.matches,
      retargeted: Boolean(input.retargeted),
      settled: input.settled === false ? false : null,
      assertState: input.assertState || null,
      interceptor: input.interceptor || null,
      tag: input.tag || '',
      text: input.text || '',
      changed: input.changed,
      selfChanged,
      echoOk: input.echoOk == null ? null : Boolean(input.echoOk),
      needsAudit: sampleRate > 0 && Math.random() < sampleRate,
      verdict: null,
    };
    applyCommon(this.state, record, now);
    const counters = this.state.counters;
    counters.changed += record.changed === true ? 1 : 0;
    if (selfChanged === undefined) counters.selfChangedUnknown += 1;
    else counters.selfChanged += 1;
    if (record.ok && (record.changed === true || selfChanged === true)) {
      counters.effectCounted += 1;
    }
    if (record.ok && record.changed === true && selfChanged === false) {
      counters.misclickSuspect += 1;
    }
    if (record.echoOk === true) counters.echoOk += 1;
    if (record.echoOk === false) counters.echoFail += 1;
    if (record.degraded) counters.degraded += 1;
    if (record.retargeted) counters.retargeted += 1;
    if (record.settled === false) counters.settledFail += 1;
    if (record.ok && record.alignUsed != null) {
      const key = String(record.alignUsed);
      this.state.byAlign[key] = (this.state.byAlign[key] || 0) + 1;
    }
    if (record.hitPath) {
      this.state.byHitPath[record.hitPath] =
        (this.state.byHitPath[record.hitPath] || 0) + 1;
    }
    this.recent.push(record);
    if (this.recent.length > RECENT_CAP) {
      this.recent.splice(0, this.recent.length - RECENT_CAP);
    }
    await this.persistMetrics();
  }

  async recordNavigate(input: BrowserNavigateInput, settings: BrowserSettings): Promise<void> {
    if (!settings.metricsEnabled) return;
    await this.ready;
    const now = Date.now();
    const record: BrowserMetricRecord = {
      t: now,
      commandId: input.commandId || '',
      sessionId: input.sessionId ?? null,
      action: 'navigate',
      ok: Boolean(input.ok),
      cat: input.cat || null,
      ms: Number.isFinite(Number(input.ms)) ? Number(input.ms) : null,
      alignUsed: null,
      alignsTried: null,
      hitPath: 'skipped',
      degraded: false,
      matches: null,
      retargeted: false,
      settled: null,
      assertState: null,
      interceptor: null,
      tag: '',
      text: input.reused ? '[reused tab]' : '',
      changed: undefined,
      selfChanged: undefined,
      echoOk: null,
      needsAudit: false,
      verdict: null,
    };
    applyCommon(this.state, record, now);
    this.recent.push(record);
    if (this.recent.length > RECENT_CAP) {
      this.recent.splice(0, this.recent.length - RECENT_CAP);
    }
    await this.persistMetrics();
  }

  async recordSimple(
    action: string,
    ok: boolean,
    cat: string | null,
    ms: number,
    sessionId: number | string | null,
    commandId: string,
    settings: BrowserSettings,
  ): Promise<void> {
    if (!settings.metricsEnabled) return;
    await this.ready;
    const now = Date.now();
    const record: BrowserMetricRecord = {
      t: now,
      commandId: commandId || '',
      sessionId: sessionId ?? null,
      action: action || '',
      ok: Boolean(ok),
      cat: cat || null,
      ms: Number.isFinite(Number(ms)) ? Number(ms) : null,
      alignUsed: null,
      alignsTried: null,
      hitPath: 'none',
      degraded: false,
      matches: null,
      retargeted: false,
      settled: null,
      assertState: null,
      interceptor: null,
      tag: '',
      text: '',
      changed: undefined,
      selfChanged: undefined,
      echoOk: null,
      needsAudit: false,
      verdict: null,
    };
    applyCommon(this.state, record, now);
    await this.persistMetrics();
  }
}
