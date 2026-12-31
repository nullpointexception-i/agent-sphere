import { history, useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import {
  type SuperAgentInstances,
  type SuperAgentRecord,
  superAgentApi,
  type TrainingSessionVO,
} from '@/services/agentSphere/im';
import { instanceApi } from '@/services/agentSphere/instances';
import { toErrorMessage } from '@/services/http';
import {
  SUPER_AGENT_STATUS,
  SUPER_AGENT_TYPE,
  TRAINING_CAPABILITY_TYPES,
} from './constants';
import { TrainingWorkspace } from './TrainingWorkspace';

interface CapabilityCounts {
  [key: string]: number;
}

export interface TrainingTabContentProps {
  agentId?: number;
  variant?: 'docked' | 'floating';
  onExit?: () => void;
  onTitleChange?: (title: string) => void;
}

export function TrainingTabContent({
  agentId,
  variant = 'docked',
  onExit,
  onTitleChange,
}: TrainingTabContentProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const [agent, setAgent] = useState<SuperAgentRecord | null>(null);
  const [instances, setInstances] = useState<SuperAgentInstances | null>(null);
  const [session, setSession] = useState<TrainingSessionVO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [capabilitiesLoading, setCapabilitiesLoading] = useState(false);
  const [capabilityCounts, setCapabilityCounts] = useState<CapabilityCounts>(
    {},
  );
  const onTitleChangeRef = useRef(onTitleChange);
  onTitleChangeRef.current = onTitleChange;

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

  useEffect(() => {
    if (agent?.name) onTitleChangeRef.current?.(agent.name);
  }, [agent?.name]);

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
    if (onExit) {
      onExit();
      return;
    }
    history.push(agentId ? ROUTES.COLLAB_AVATAR(agentId) : ROUTES.COLLAB);
  };

  const archived = agent?.status === SUPER_AGENT_STATUS.ARCHIVED;
  const workerRouteId = instances?.workerInstance?.modelRouteId;

  return (
    <div
      className={`collab-training-content${variant === 'floating' ? ' is-floating' : ''}`}
    >
      <TrainingWorkspace
        name={agent?.name || ''}
        subtitle={t('collab.training.subtitle')}
        roleLabel="Worker"
        backLabel={t('collab.training.backToCollab')}
        exitLabel={t('collab.training.exit')}
        loadFailedLabel={t('collab.training.loadFailed')}
        unsupportedTitle={
          agent?.agentType === SUPER_AGENT_TYPE.LOCAL
            ? t('collab.training.localUnsupported')
            : null
        }
        loading={loading}
        error={error}
        onExit={exitTraining}
        onRetry={() => void load()}
        sessionId={session?.sessionId}
        instanceId={workerInstanceId}
        instanceName={instances?.workerInstance?.name || agent?.name}
        lockedInstance={
          workerInstanceId
            ? {
                id: workerInstanceId,
                name: instances?.workerInstance?.name || agent?.name,
                modelRouteId: workerRouteId,
              }
            : undefined
        }
        lockedRoute={workerRouteId ? { id: workerRouteId } : undefined}
        capabilities={capabilityCounts}
        capabilitiesLoading={capabilitiesLoading}
        onCapabilitiesChanged={() => void loadCapabilities()}
        capabilityTitle={t('collab.training.workerCapabilities')}
        capabilityHint={t('collab.training.workerHint')}
        capabilityImpact={t('collab.training.impact')}
        capabilityMissingHint={t('collab.training.workerMissing')}
        resetting={resetting}
        resetDisabled={archived}
        onReset={resetSession}
      />
    </div>
  );
}
