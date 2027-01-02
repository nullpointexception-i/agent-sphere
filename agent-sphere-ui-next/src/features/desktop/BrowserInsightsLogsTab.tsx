import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { getIntl } from '@umijs/max';
import { useCallback, useEffect, useState } from 'react';
import type { DesktopBridgeLogEntry } from '@/utils/desktopBridge';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { formatTime } from './browserInsightsModel';

const COPY_FEEDBACK_MS = 1_000;
const MAX_VISIBLE_LOGS = 200;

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

export function BrowserInsightsLogsTab() {
  const t = useT();
  const bridge = getDesktopBridge();
  const api = bridge?.browser;
  const [logs, setLogs] = useState<DesktopBridgeLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [feedback, setFeedback] = useState<{
    key: string;
    ok: boolean;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (!api?.logs) {
        setLoading(false);
        return;
      }
      try {
        const next = await api.logs();
        if (!alive) return;
        setLogs(Array.isArray(next) ? next : []);
        setError('');
      } catch (caught) {
        if (alive) {
          setError(
            t('desktop.browser.insights.logs.loadFailed', {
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
      if (kind === 'logs') void load();
    });
    return () => {
      alive = false;
      off?.();
    };
  }, [api, t]);

  const visibleLogs = logs.slice(-MAX_VISIBLE_LOGS).reverse();

  const copyLine = async (line: string, key: string) => {
    let ok = false;
    try {
      if (bridge?.clipboard?.writeText) {
        ok = await bridge.clipboard.writeText(line);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(line);
        ok = true;
      }
    } catch {
      ok = false;
    }
    setFeedback({ key, ok });
    window.setTimeout(() => {
      setFeedback((current) => (current?.key === key ? null : current));
    }, COPY_FEEDBACK_MS);
  };

  const clearLogs = () => {
    if (!api?.clearLogs) return;
    setConfirmClear(false);
    void api
      .clearLogs()
      .then(() => setLogs([]))
      .catch((caught) =>
        setError(
          t('desktop.browser.insights.logs.loadFailed', {
            error: errorMessage(caught),
          }),
        ),
      );
  };

  if (loading && !logs.length) {
    return (
      <div className="browser-insights-empty">
        {t('desktop.common.loading')}
      </div>
    );
  }

  return (
    <div className="browser-insights-stack">
      {error ? <div className="browser-insights-error">{error}</div> : null}
      <div className="browser-insights-card browser-insights-log-card">
        <div className="browser-insights-log-list">
          {visibleLogs.length ? (
            visibleLogs.map((entry, index) => {
              const time = formatTime(entry.time);
              const status = t(
                entry.success
                  ? 'desktop.browser.insights.logs.ok'
                  : 'desktop.browser.insights.logs.fail',
              );
              const detail = entry.detail || '';
              const line = `${time} ${status} ${entry.action}${detail ? ` - ${detail}` : ''}`;
              const key = `${entry.time}:${entry.action}:${index}`;
              const sourceLabel =
                entry.source === 'AGENT'
                  ? t('desktop.browser.insights.logs.sourceAgent')
                  : entry.source === 'USER'
                    ? t('desktop.browser.insights.logs.sourceUser')
                    : '';
              return (
                <button
                  key={key}
                  type="button"
                  className={`browser-insights-log-row${feedback?.key === key ? (feedback.ok ? ' is-copied' : ' is-copy-failed') : ''}`}
                  title={line}
                  onClick={() => void copyLine(line, key)}
                >
                  <span className="browser-insights-log-time">{time}</span>
                  <span
                    className={`browser-insights-log-icon${entry.success ? ' is-ok' : ' is-fail'}`}
                    role="img"
                    aria-label={status}
                    title={status}
                  >
                    {entry.success ? (
                      <CheckCircleFilled />
                    ) : (
                      <CloseCircleFilled />
                    )}
                  </span>
                  <span className="browser-insights-log-action">
                    {entry.action}
                  </span>
                  {sourceLabel ? (
                    <span className="browser-insights-chip">{sourceLabel}</span>
                  ) : null}
                  <span className="browser-insights-log-detail">{detail}</span>
                  {feedback?.key === key ? (
                    <span className="browser-insights-log-feedback">
                      {t(
                        feedback.ok
                          ? 'desktop.browser.insights.logs.copied'
                          : 'desktop.browser.insights.logs.copyFailed',
                      )}
                    </span>
                  ) : null}
                </button>
              );
            })
          ) : (
            <div className="browser-insights-empty-inline">
              {t('desktop.browser.insights.logs.empty')}
            </div>
          )}
        </div>
      </div>
      {confirmClear ? (
        <div className="browser-insights-confirm">
          <span>{t('desktop.browser.insights.logs.clearConfirm')}</span>
          <div className="browser-insights-confirm-actions">
            <button
              type="button"
              className="browser-insights-danger-btn"
              onClick={clearLogs}
            >
              {t('desktop.browser.insights.logs.confirmClear')}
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
        <button
          type="button"
          className="browser-insights-danger-btn"
          disabled={!logs.length}
          onClick={() => setConfirmClear(true)}
        >
          {t('desktop.browser.insights.logs.clear')}
        </button>
      )}
    </div>
  );
}
