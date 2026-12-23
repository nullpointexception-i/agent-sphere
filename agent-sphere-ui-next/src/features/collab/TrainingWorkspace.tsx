import {
  ArrowLeftOutlined,
  ExperimentOutlined,
  PlusOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button, Result, Spin, Tag } from 'antd';
import { useMemo, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import {
  type LockedInstance,
  type LockedRoute,
  SessionChat,
} from '@/features/chat/SessionChat';
import { CollabAvatar } from './components/CollabAvatar';
import {
  type CapabilityDrawerTab,
  WorkerCapabilityDrawer,
} from './components/WorkerCapabilityDrawer';
import { TRAINING_CAPABILITY_TYPES } from './constants';
import './collab.css';

export interface TrainingWorkspaceProps {
  name: string;
  subtitle: string;
  roleLabel: string;
  backLabel: string;
  exitLabel: string;
  loadFailedLabel: string;
  unsupportedTitle?: string | null;
  loading: boolean;
  error?: string | null;
  onExit: () => void;
  onRetry: () => void;
  sessionId?: number | null;
  instanceId?: number | null;
  instanceName?: string;
  lockedInstance?: LockedInstance;
  lockedRoute?: LockedRoute;
  capabilities: Record<string, number>;
  capabilitiesLoading: boolean;
  onCapabilitiesChanged: () => void;
  capabilityReadOnly?: boolean;
  capabilityTitle: string;
  capabilityHint: string;
  capabilityImpact: string;
  capabilityMissingHint: string;
  resetting: boolean;
  resetDisabled?: boolean;
  onReset: () => void;
  onSseStatusChange?: (connected: boolean) => void;
}

export function TrainingWorkspace({
  name,
  subtitle,
  roleLabel,
  backLabel,
  exitLabel,
  loadFailedLabel,
  unsupportedTitle,
  loading,
  error,
  onExit,
  onRetry,
  sessionId,
  instanceId,
  instanceName,
  lockedInstance,
  lockedRoute,
  capabilities,
  capabilitiesLoading,
  onCapabilitiesChanged,
  capabilityReadOnly = false,
  capabilityTitle,
  capabilityHint,
  capabilityImpact,
  capabilityMissingHint,
  resetting,
  resetDisabled = false,
  onReset,
  onSseStatusChange,
}: TrainingWorkspaceProps) {
  const intl = useIntl();
  const [sseConnected, setSseConnected] = useState(false);
  const [capabilityDrawerOpen, setCapabilityDrawerOpen] = useState(false);
  const [capabilityDrawerTab, setCapabilityDrawerTab] =
    useState<CapabilityDrawerTab>('view');
  const totalCapabilities = useMemo(
    () =>
      TRAINING_CAPABILITY_TYPES.reduce(
        (sum, type) => sum + (capabilities[type] ?? 0),
        0,
      ),
    [capabilities],
  );

  const openCapabilityDrawer = (tab: CapabilityDrawerTab) => {
    setCapabilityDrawerTab(tab);
    setCapabilityDrawerOpen(true);
  };

  const headerBack = (
    <Button type="text" icon={<ArrowLeftOutlined />} onClick={onExit}>
      {exitLabel}
    </Button>
  );

  if (loading) {
    return (
      <div className="page-surface collab-training-page">
        {headerBack}
        <div className="loading-block">
          <Spin />
        </div>
      </div>
    );
  }

  if (error || !sessionId) {
    return (
      <div className="page-surface collab-training-page">
        {headerBack}
        <Result
          status="warning"
          title={loadFailedLabel}
          subTitle={error || undefined}
          extra={
            <Button type="primary" onClick={onRetry}>
              {intl.formatMessage({ id: 'common.retry' })}
            </Button>
          }
        />
      </div>
    );
  }

  if (unsupportedTitle) {
    return (
      <div className="page-surface collab-training-page">
        {headerBack}
        <Result
          status="info"
          title={unsupportedTitle}
          extra={
            <Button type="primary" onClick={onExit}>
              {backLabel}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="page-surface collab-training-page">
      <div className="collab-training-shell">
        <div className="collab-training-head">
          <Button
            icon={<ArrowLeftOutlined />}
            className="collab-training-back"
            aria-label={exitLabel}
            title={exitLabel}
            onClick={onExit}
          />
          <CollabAvatar name={name} shape="square" size="lg" />
          <div className="collab-training-head-main">
            <div className="collab-training-name">
              {name || intl.formatMessage({ id: 'collab.untitledAvatar' })}
            </div>
            <div className="collab-training-sub">{subtitle}</div>
          </div>
          <Tag color="purple" icon={<ExperimentOutlined />}>
            {intl.formatMessage({ id: 'collab.training.mode' })}
          </Tag>
          <TagPill tone="blue">{roleLabel}</TagPill>
          <TagPill tone={sseConnected ? 'green' : 'amber'}>
            {sseConnected
              ? intl.formatMessage({ id: 'collab.training.sseConnected' })
              : intl.formatMessage({ id: 'collab.training.sseReconnecting' })}
          </TagPill>
          <div className="collab-training-head-actions">
            <Button
              icon={<SettingOutlined />}
              onClick={() => openCapabilityDrawer('view')}
            >
              {intl.formatMessage({ id: 'collab.training.capabilities' })} (
              {totalCapabilities})
            </Button>
            <Button
              icon={<ReloadOutlined />}
              disabled={resetDisabled}
              loading={resetting}
              onClick={onReset}
            >
              {intl.formatMessage({ id: 'collab.training.newSession' })}
            </Button>
            <Button onClick={onExit}>{exitLabel}</Button>
          </div>
        </div>

        <div className="collab-training-body">
          <div className="collab-training-chat">
            <SessionChat
              key={sessionId}
              sessionId={sessionId}
              trainingMode
              embedded
              lockedInstance={lockedInstance}
              lockedRoute={lockedRoute}
              onSseStatusChange={(connected) => {
                setSseConnected(connected);
                onSseStatusChange?.(connected);
              }}
            />
          </div>

          <aside className="collab-training-rail">
            <div className="collab-training-rail-title">{capabilityTitle}</div>
            <div className="collab-field-hint">{capabilityHint}</div>
            <div className="collab-training-warning">{capabilityImpact}</div>
            <Spin spinning={capabilitiesLoading}>
              {TRAINING_CAPABILITY_TYPES.map((type) => (
                <div className="collab-training-cap-row" key={type}>
                  <span>
                    {intl.formatMessage({
                      id: `collab.training.capType.${type}`,
                    })}
                  </span>
                  <span className="collab-training-cap-count">
                    {capabilities[type] ?? 0}
                  </span>
                </div>
              ))}
            </Spin>
            <Button
              block
              icon={<SettingOutlined />}
              disabled={!instanceId}
              onClick={() => openCapabilityDrawer('view')}
            >
              {intl.formatMessage({ id: 'collab.capability.view' })} (
              {totalCapabilities})
            </Button>
            {!capabilityReadOnly ? (
              <Button
                block
                type="primary"
                icon={<PlusOutlined />}
                disabled={!instanceId}
                onClick={() => openCapabilityDrawer('add')}
              >
                {intl.formatMessage({ id: 'collab.capability.add' })}
              </Button>
            ) : null}
            {!instanceId ? (
              <div className="collab-field-hint">{capabilityMissingHint}</div>
            ) : null}
          </aside>
        </div>
      </div>
      <WorkerCapabilityDrawer
        open={capabilityDrawerOpen}
        instanceId={instanceId ?? undefined}
        instanceName={instanceName || name}
        initialTab={capabilityDrawerTab}
        readOnly={capabilityReadOnly}
        hint={capabilityHint}
        onClose={() => setCapabilityDrawerOpen(false)}
        onSaved={onCapabilitiesChanged}
      />
    </div>
  );
}
