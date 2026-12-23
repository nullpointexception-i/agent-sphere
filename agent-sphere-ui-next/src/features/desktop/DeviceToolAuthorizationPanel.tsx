import {
  LoadingOutlined,
  SafetyCertificateOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useEffect, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { TOOL_AUTHORIZATION } from '@/constants/status';
import { deviceApi } from '@/services/agentSphere/devices';
import { toErrorMessage } from '@/services/http';

export interface DeviceToolAuthorizationPanelProps {
  device: {
    id: number;
    toolAuthorization?: string;
  };
  onUpdated?: () => void | Promise<unknown>;
}

type AuthorizationMode =
  | typeof TOOL_AUTHORIZATION.PROMPT
  | typeof TOOL_AUTHORIZATION.ALLOW_ALL;

const AUTHORIZATION_MODES: AuthorizationMode[] = [
  TOOL_AUTHORIZATION.PROMPT,
  TOOL_AUTHORIZATION.ALLOW_ALL,
];

function normalizeMode(value?: string): AuthorizationMode {
  return value === TOOL_AUTHORIZATION.ALLOW_ALL
    ? TOOL_AUTHORIZATION.ALLOW_ALL
    : TOOL_AUTHORIZATION.PROMPT;
}

export function DeviceToolAuthorizationPanel({
  device,
  onUpdated,
}: DeviceToolAuthorizationPanelProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const [mode, setMode] = useState<AuthorizationMode>(() =>
    normalizeMode(device.toolAuthorization),
  );
  const [pending, setPending] = useState<AuthorizationMode>();
  const busy = Boolean(pending);

  useEffect(() => {
    setMode(normalizeMode(device.toolAuthorization));
  }, [device.toolAuthorization]);

  const applyAuthorization = async (next: AuthorizationMode) => {
    setPending(next);
    try {
      await deviceApi.setToolAuthorization(device.id, next);
      setMode(next);
      message.success(
        intl.formatMessage({ id: 'desktop.status.toolAuthorizationSaved' }),
      );
      try {
        await onUpdated?.();
      } catch {
        // Refreshing the list is best-effort after the server accepted the change.
      }
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'desktop.common.actionFailed' }),
        ),
      );
    } finally {
      setPending(undefined);
    }
  };

  const selectMode = (next: AuthorizationMode) => {
    if (busy || next === mode) return;
    if (next === TOOL_AUTHORIZATION.ALLOW_ALL) {
      modal.confirm({
        title: intl.formatMessage({
          id: 'desktop.localDevices.authorization.confirmTitle',
        }),
        content: intl.formatMessage({
          id: 'desktop.localDevices.authorization.confirmContent',
        }),
        okText: intl.formatMessage({
          id: 'desktop.localDevices.authorization.confirmOk',
        }),
        cancelText: intl.formatMessage({ id: 'desktop.common.cancel' }),
        okButtonProps: { danger: true },
        onOk: () => applyAuthorization(next),
      });
      return;
    }
    void applyAuthorization(next);
  };

  const allowAll = mode === TOOL_AUTHORIZATION.ALLOW_ALL;

  return (
    <div
      className="desktop-auth-panel"
      role="radiogroup"
      aria-label={intl.formatMessage({
        id: 'desktop.localDevices.authorization.title',
      })}
      aria-busy={busy}
    >
      <div className="desktop-auth-head">
        <span className="desktop-auth-title">
          {intl.formatMessage({ id: 'desktop.status.toolAuthorization' })}
        </span>
        <span className="desktop-auth-current">
          <span className="desktop-auth-current-label">
            {intl.formatMessage({
              id: 'desktop.localDevices.authorization.current',
            })}
          </span>
          <TagPill tone={allowAll ? 'amber' : 'green'}>
            {intl.formatMessage({
              id: allowAll
                ? 'desktop.status.toolAuthorizationAll'
                : 'desktop.status.toolAuthorizationPrompt',
            })}
          </TagPill>
        </span>
      </div>

      <div className="desktop-auth-options">
        {AUTHORIZATION_MODES.map((option) => {
          const optionAllowAll = option === TOOL_AUTHORIZATION.ALLOW_ALL;
          const selected = option === mode;
          const applying = pending === option;
          const titleId = optionAllowAll
            ? 'desktop.status.toolAuthorizationAll'
            : 'desktop.status.toolAuthorizationPrompt';
          const badgeId = optionAllowAll
            ? 'desktop.localDevices.authorization.allowAllBadge'
            : 'desktop.localDevices.authorization.promptBadge';
          const descriptionId = optionAllowAll
            ? 'desktop.localDevices.authorization.allowAllDesc'
            : 'desktop.localDevices.authorization.promptDesc';
          return (
            <label
              key={option}
              className={`desktop-auth-option ${selected ? 'selected' : ''} ${
                optionAllowAll ? 'is-danger' : ''
              } ${busy ? 'is-disabled' : ''}`}
            >
              <input
                type="radio"
                name={`tool-authorization-${device.id}`}
                className="desktop-auth-option-input"
                aria-checked={selected}
                checked={selected}
                disabled={busy}
                onChange={() => selectMode(option)}
              />
              <span className="desktop-auth-option-icon">
                {applying ? (
                  <LoadingOutlined spin />
                ) : optionAllowAll ? (
                  <UnlockOutlined />
                ) : (
                  <SafetyCertificateOutlined />
                )}
              </span>
              <span className="desktop-auth-option-copy">
                <span className="desktop-auth-option-title">
                  <span>{intl.formatMessage({ id: titleId })}</span>
                  <span className="desktop-auth-option-badge">
                    {intl.formatMessage({ id: badgeId })}
                  </span>
                </span>
                <span className="desktop-auth-option-desc">
                  {intl.formatMessage({ id: descriptionId })}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {busy ? (
        <span className="desktop-auth-pending" role="status">
          {intl.formatMessage({
            id: 'desktop.localDevices.authorization.updating',
          })}
        </span>
      ) : null}
    </div>
  );
}
