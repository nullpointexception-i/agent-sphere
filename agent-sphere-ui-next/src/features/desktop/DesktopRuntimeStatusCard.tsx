import { useIntl } from '@umijs/max';
import { TagPill } from '@/components/ui/TagPill';
import type { DesktopBridgeStatus } from '@/utils/desktopBridge';
import {
  DESKTOP_RUNTIME_STATE_LABEL_KEYS,
  DESKTOP_RUNTIME_TONE,
} from './desktopConstants';

export interface DesktopRuntimeStatusCardProps {
  runtime: DesktopBridgeStatus;
}

export function DesktopRuntimeStatusCard({
  runtime,
}: DesktopRuntimeStatusCardProps) {
  const intl = useIntl();
  const stateKey = DESKTOP_RUNTIME_STATE_LABEL_KEYS[runtime.state] || '';

  return (
    <section className="local-devices-card local-devices-runtime-card">
      <div className="local-devices-section-head">
        <h4 className="local-devices-section-title">
          {intl.formatMessage({ id: 'desktop.status.localRuntime' })}
        </h4>
      </div>
      <div className="local-devices-runtime-tags">
        <TagPill tone={DESKTOP_RUNTIME_TONE[runtime.state] || 'default'}>
          {stateKey ? intl.formatMessage({ id: stateKey }) : runtime.state}
        </TagPill>
        <TagPill tone={runtime.deviceOnline ? 'green' : 'red'}>
          {intl.formatMessage({
            id: runtime.deviceOnline
              ? 'desktop.status.deviceOnline'
              : 'desktop.status.deviceOffline',
          })}
        </TagPill>
        <TagPill tone={runtime.connectionOnline ? 'green' : 'default'}>
          {runtime.connectionName ?? '-'} ·{' '}
          {intl.formatMessage({
            id: runtime.connectionOnline
              ? 'desktop.status.connectionOnline'
              : 'desktop.status.connectionOffline',
          })}
        </TagPill>
        {runtime.lastHeartbeatError ? (
          <span className="local-devices-runtime-error">
            {runtime.lastHeartbeatError}
          </span>
        ) : null}
      </div>
      {runtime.message ? (
        <p className="local-devices-runtime-message">{runtime.message}</p>
      ) : null}
    </section>
  );
}
