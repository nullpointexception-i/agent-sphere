import {
  ArrowLeftOutlined,
  ExperimentOutlined,
  PlusOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { history, useIntl, useParams } from '@umijs/max';
import { App as AntApp, Button, Result, Spin, Tag } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { ROUTES } from '@/constants/routes';
import { SessionChat } from '@/features/chat/SessionChat';
import {
  type SuperAgentInstances,
  type SuperAgentRecord,
  superAgentApi,
  type TrainingSessionVO,
} from '@/services/agentSphere/im';
import { instanceApi } from '@/services/agentSphere/instances';
import { toErrorMessage } from '@/services/http';
import { parsePositiveInt } from '@/utils/number';
import { CollabAvatar } from './components/CollabAvatar';
import {
  type CapabilityDrawerTab,
  WorkerCapabilityDrawer,
} from './components/WorkerCapabilityDrawer';
import {
  SUPER_AGENT_STATUS,
  SUPER_AGENT_TYPE,
  TRAINING_CAPABILITY_TYPES,
} from './constants';
import './collab.css';

interface CapabilityCounts {
  [key: string]: number;
}

export function TrainingPage() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const params = useParams<{ agentId?: string }>();
  const agentId = parsePositiveInt(params.agentId);
  const [agent, setAgent] = useState<SuperAgentRecord | null>(null);
  const [instances, setInstances] = useState<SuperAgentInstances | null>(null);
  const [session, setSession] = useState<TrainingSessionVO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [capabilityDrawerOpen, setCapabilityDrawerOpen] = useState(false);
  const [capabilityDrawerTab, setCapabilityDrawerTab] =
    useState<CapabilityDrawerTab>('view');
  const [capabilityCounts, setCapabilityCounts] = useState<CapabilityCounts>(
    {},
  );
  const [capabilitiesLoading, setCapabilitiesLoading] = useState(false);

  const t = useCallback((id: string) => intl.formatMessage({ id }), [intl]);

  const load = useCallback(async () => {
    if (!agentId) {
      setError(t('collab.training.loadFailed'));
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [detail, instanceInfo, training] = await Promise.all([
        superAgentApi.detail(agentId),
        superAgentApi.instances(agentId).catch(() => null),
        superAgentApi.trainingSession(agentId),
      ]);
      setAgent(detail);
      setInstances(instanceInfo);
      setSession(training);
    } catch (reason) {
      setError(toErrorMessage(reason, t('collab.training.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [agentId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const workerInstanceId =
    instances?.workerInstance?.id ?? session?.workerInstanceId;

  const loadCapabilities = useCallback(async () => {
    if (!workerInstanceId) {
      setCapabilityCounts({});
      return;
    }
    setCapabilitiesLoading(true);
    try {
      const bindings = await instanceApi.capabilitiesFull(workerInstanceId);
      const counts: CapabilityCounts = {};
      for (const type of TRAINING_CAPABILITY_TYPES) counts[type] = 0;
      for (const binding of bindings ?? []) {
        const type = String(binding.capabilityType || '');
        counts[type] = (counts[type] ?? 0) + 1;
      }
      setCapabilityCounts(counts);
    } catch {
      setCapabilityCounts({});
    } finally {
      setCapabilitiesLoading(false);
    }
  }, [workerInstanceId]);

  useEffect(() => {
    void loadCapabilities();
  }, [loadCapabilities]);

  const totalCapabilities = useMemo(
    () =>
      TRAINING_CAPABILITY_TYPES.reduce(
        (sum, type) => sum + (capabilityCounts[type] ?? 0),
        0,
      ),
    [capabilityCounts],
  );

  const resetSession = () => {
    if (!agentId || !session) return;
    modal.confirm({
      title: t('collab.training.resetTitle'),
      content: t('collab.training.resetContent'),
      okText: t('collab.training.resetOk'),
      cancelText: t('common.cancel'),
      onOk: async () => {
        setResetting(true);
        try {
          await superAgentApi.resetTrainingSession(agentId, session.sessionId);
          const next = await superAgentApi.trainingSession(agentId);
          setSession(next);
          message.success(t('collab.training.resetDone'));
        } catch (reason) {
          message.error(
            toErrorMessage(reason, t('collab.training.resetFailed')),
          );
        } finally {
          setResetting(false);
        }
      },
    });
  };

  const exitTraining = () => {
    history.push(agentId ? ROUTES.COLLAB_AVATAR(agentId) : ROUTES.COLLAB);
  };

  const openCapabilityDrawer = (tab: CapabilityDrawerTab) => {
    setCapabilityDrawerTab(tab);
    setCapabilityDrawerOpen(true);
  };

  const headerBack = (
    <Button type="text" icon={<ArrowLeftOutlined />} onClick={exitTraining}>
      {t('collab.training.exit')}
    </Button>
  );

  if (!agentId) {
    return (
      <div className="page-surface collab-training-page">
        {headerBack}
        <Result
          status="warning"
          title={t('collab.training.loadFailed')}
          extra={
            <Button type="primary" onClick={exitTraining}>
              {t('collab.training.backToCollab')}
            </Button>
          }
        />
      </div>
    );
  }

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

  if (error || !agent || !session) {
    return (
      <div className="page-surface collab-training-page">
        {headerBack}
        <Result
          status="warning"
          title={t('collab.training.loadFailed')}
          subTitle={error || undefined}
          extra={
            <Button type="primary" onClick={() => void load()}>
              {t('common.retry')}
            </Button>
          }
        />
      </div>
    );
  }

  if (agent.agentType === SUPER_AGENT_TYPE.LOCAL) {
    return (
      <div className="page-surface collab-training-page">
        {headerBack}
        <Result
          status="info"
          title={t('collab.training.localUnsupported')}
          extra={
            <Button type="primary" onClick={exitTraining}>
              {t('collab.training.backToCollab')}
            </Button>
          }
        />
      </div>
    );
  }

  const archived = agent.status === SUPER_AGENT_STATUS.ARCHIVED;

  return (
    <div className="page-surface collab-training-page">
      <div className="collab-training-shell">
        <div className="collab-training-head">
          <Button
            icon={<ArrowLeftOutlined />}
            className="collab-training-back"
            aria-label={t('collab.training.exit')}
            title={t('collab.training.exit')}
            onClick={exitTraining}
          />
          <CollabAvatar name={agent.name || ''} shape="square" size="lg" />
          <div className="collab-training-head-main">
            <div className="collab-training-name">
              {agent.name || t('collab.untitledAvatar')}
            </div>
            <div className="collab-training-sub">
              {t('collab.training.subtitle')}
            </div>
          </div>
          <Tag color="purple" icon={<ExperimentOutlined />}>
            {t('collab.training.mode')}
          </Tag>
          <TagPill tone="blue">Worker</TagPill>
          <TagPill tone={sseConnected ? 'green' : 'amber'}>
            {sseConnected
              ? t('collab.training.sseConnected')
              : t('collab.training.sseReconnecting')}
          </TagPill>
          <div className="collab-training-head-actions">
            <Button
              icon={<SettingOutlined />}
              onClick={() => openCapabilityDrawer('view')}
            >
              {t('collab.training.capabilities')} ({totalCapabilities})
            </Button>
            <Button
              icon={<ReloadOutlined />}
              disabled={archived}
              loading={resetting}
              onClick={resetSession}
            >
              {t('collab.training.newSession')}
            </Button>
            <Button onClick={exitTraining}>{t('collab.training.exit')}</Button>
          </div>
        </div>

        <div className="collab-training-body">
          <div className="collab-training-chat">
            <SessionChat
              key={session.sessionId}
              sessionId={session.sessionId}
              trainingMode
              embedded
              onSseStatusChange={setSseConnected}
            />
          </div>

          <aside className="collab-training-rail">
            <div className="collab-training-rail-title">
              {t('collab.training.workerCapabilities')}
            </div>
            <div className="collab-field-hint">
              {t('collab.training.workerHint')}
            </div>
            <div className="collab-training-warning">
              {t('collab.training.impact')}
            </div>
            <Spin spinning={capabilitiesLoading}>
              {TRAINING_CAPABILITY_TYPES.map((type) => (
                <div className="collab-training-cap-row" key={type}>
                  <span>{t(`collab.training.capType.${type}`)}</span>
                  <span className="collab-training-cap-count">
                    {capabilityCounts[type] ?? 0}
                  </span>
                </div>
              ))}
            </Spin>
            <Button
              block
              icon={<SettingOutlined />}
              disabled={!workerInstanceId}
              onClick={() => openCapabilityDrawer('view')}
            >
              {t('collab.capability.view')} ({totalCapabilities})
            </Button>
            <Button
              block
              type="primary"
              icon={<PlusOutlined />}
              disabled={!workerInstanceId}
              onClick={() => openCapabilityDrawer('add')}
            >
              {t('collab.capability.add')}
            </Button>
            {!workerInstanceId ? (
              <div className="collab-field-hint">
                {t('collab.training.workerMissing')}
              </div>
            ) : null}
          </aside>
        </div>
      </div>
      <WorkerCapabilityDrawer
        open={capabilityDrawerOpen}
        instanceId={workerInstanceId}
        instanceName={
          instances?.workerInstance?.name ||
          `${agent.name || t('collab.untitledAvatar')} Worker`
        }
        initialTab={capabilityDrawerTab}
        onClose={() => setCapabilityDrawerOpen(false)}
        onSaved={() => void loadCapabilities()}
      />
    </div>
  );
}
