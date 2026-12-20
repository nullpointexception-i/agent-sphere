import { useIntl } from '@umijs/max';
import {
  AUTOMATION_STATUS,
  type AutomationDetailView,
  type AutomationView,
} from '@/features/chat/automationModel';
import {
  AUTOMATION_ACTION_LABEL_KEYS,
  AUTOMATION_STATUS_LABEL_KEYS,
} from '@/features/chat/constants';

interface AutomationDetailsProps {
  view: AutomationView;
}

function statusTone(status: string): string {
  if (status === AUTOMATION_STATUS.ACTIVE) return 'green';
  if (status === AUTOMATION_STATUS.PAUSED) return 'amber';
  if (status === AUTOMATION_STATUS.CANCELLED) return 'red';
  return 'blue';
}

function AutomationItem({
  detail,
  action,
}: {
  detail: AutomationDetailView;
  action?: string;
}) {
  const intl = useIntl();
  const actionKey = action ? AUTOMATION_ACTION_LABEL_KEYS[action] : undefined;
  const statusKey = detail.status
    ? AUTOMATION_STATUS_LABEL_KEYS[detail.status]
    : undefined;
  const hasRule = Boolean(detail.cron || detail.timezone);
  const hasCounters =
    detail.fireCount != null || detail.maxRuns != null || Boolean(detail.endAt);
  const tone = statusTone(detail.status);

  return (
    <div className="automation-item">
      <div className="automation-item-head">
        <div className="automation-item-title">
          <strong>
            {detail.name ||
              intl.formatMessage({ id: 'chat.automation.unnamed' })}
          </strong>
          {detail.id ? (
            <span className="automation-id">#{detail.id}</span>
          ) : null}
        </div>
        <div className="automation-item-tags">
          {actionKey ? (
            <span className="automation-action-pill">
              {intl.formatMessage({ id: actionKey })}
            </span>
          ) : null}
          {detail.status ? (
            <span className={`automation-status-pill ${tone}`}>
              {statusKey
                ? intl.formatMessage({ id: statusKey })
                : detail.status}
            </span>
          ) : null}
        </div>
      </div>
      {hasRule || detail.nextFireTimes.length || hasCounters ? (
        <div className="automation-meta-grid">
          {hasRule ? (
            <div className="automation-meta-row">
              <span className="automation-meta-label">
                {intl.formatMessage({ id: 'chat.automation.rule' })}
              </span>
              <span className="automation-meta-value">
                {detail.cron ? (
                  <code className="automation-cron">{detail.cron}</code>
                ) : null}
                {detail.timezone ? (
                  <span className="automation-timezone">{detail.timezone}</span>
                ) : null}
              </span>
            </div>
          ) : null}
          {detail.nextFireTimes.length ? (
            <div className="automation-meta-row">
              <span className="automation-meta-label">
                {intl.formatMessage({ id: 'chat.automation.nextRuns' })}
              </span>
              <span className="automation-meta-value automation-run-times">
                {detail.nextFireTimes.map((time) => (
                  <span className="automation-run-time" key={time}>
                    {time}
                  </span>
                ))}
              </span>
            </div>
          ) : null}
          {hasCounters ? (
            <div className="automation-meta-row">
              <span className="automation-meta-label">
                {intl.formatMessage({ id: 'chat.automation.stats' })}
              </span>
              <span className="automation-meta-value automation-stats">
                {detail.fireCount != null ? (
                  <span>
                    {intl.formatMessage(
                      { id: 'chat.automation.fireCount' },
                      { count: detail.fireCount },
                    )}
                  </span>
                ) : null}
                {detail.maxRuns != null ? (
                  <span>
                    {intl.formatMessage(
                      { id: 'chat.automation.maxRuns' },
                      { count: detail.maxRuns },
                    )}
                  </span>
                ) : null}
                {detail.endAt ? (
                  <span>
                    {intl.formatMessage(
                      { id: 'chat.automation.endAt' },
                      { time: detail.endAt },
                    )}
                  </span>
                ) : null}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
      {detail.prompt ? (
        <div className="automation-prompt">
          <div className="automation-prompt-label">
            {intl.formatMessage({ id: 'chat.automation.prompt' })}
          </div>
          <div className="automation-prompt-text">{detail.prompt}</div>
        </div>
      ) : null}
      {detail.lastError ? (
        <div className="automation-error">
          {intl.formatMessage(
            { id: 'chat.automation.lastError' },
            { message: detail.lastError },
          )}
        </div>
      ) : null}
    </div>
  );
}

export function AutomationDetails({ view }: AutomationDetailsProps) {
  const intl = useIntl();
  const failed = view.success === false;
  const detail = view.automation;
  const requestedId = view.requestedAutomationId || detail?.id || '';

  if (view.automations.length) {
    return (
      <div className="automation-body">
        <div className="automation-list-head">
          {intl.formatMessage(
            { id: 'chat.automation.listCount' },
            { count: view.automations.length },
          )}
        </div>
        <div className="automation-list">
          {view.automations.map((item, index) => (
            <AutomationItem
              detail={item}
              key={item.id || `${item.name}-${index}`}
            />
          ))}
        </div>
      </div>
    );
  }

  if (detail) {
    return (
      <div className="automation-body">
        <AutomationItem detail={detail} action={view.action} />
        {failed && view.message ? (
          <div className="automation-error">{view.message}</div>
        ) : null}
      </div>
    );
  }

  if (failed || view.message) {
    return (
      <div className="automation-body">
        <div className={`automation-result ${failed ? 'is-error' : ''}`}>
          {requestedId ? (
            <span className="automation-id">#{requestedId}</span>
          ) : null}
          <span>{view.message}</span>
        </div>
      </div>
    );
  }

  return null;
}
