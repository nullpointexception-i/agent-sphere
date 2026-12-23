import { history, useIntl, useParams } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { APPLICATION_STATUS, SCENE_TYPE } from '@/constants/status';
import { TRAINING_CAPABILITY_TYPES } from '@/features/collab/constants';
import { TrainingWorkspace } from '@/features/collab/TrainingWorkspace';
import { applicationApi } from '@/services/agentSphere/applications';
import { instanceApi } from '@/services/agentSphere/instances';
import { toErrorMessage } from '@/services/http';
import { parsePositiveInt } from '@/utils/number';
import { fetchApplicationByKey } from './lookup';
import type { ApplicationSceneVO, ApplicationVO } from './types';

const INITIAL_CAPABILITIES: Record<string, number> = {};

export function SceneTrainingPage() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const params = useParams<{ appKey?: string; sceneId?: string }>();
  const appKey = params.appKey || '';
  const sceneId = parsePositiveInt(params.sceneId);
  const [app, setApp] = useState<ApplicationVO | null>(null);
  const [scene, setScene] = useState<ApplicationSceneVO | null>(null);
  const [session, setSession] = useState<{
    sessionId: number;
    instanceId: number;
    modelRouteId?: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [capabilitiesLoading, setCapabilitiesLoading] = useState(false);
  const [capabilities, setCapabilities] =
    useState<Record<string, number>>(INITIAL_CAPABILITIES);

  const t = useCallback((id: string) => intl.formatMessage({ id }), [intl]);

  const load = useCallback(async () => {
    if (!appKey || !sceneId) {
      setError(t('apps.sceneTraining.loadFailed'));
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const appRecord = await fetchApplicationByKey(appKey);
      if (!appRecord?.id) {
        throw new Error(t('apps.notFound'));
      }
      setApp(appRecord);
      const sceneRecord = (await applicationApi.sceneDetail(
        sceneId,
      )) as ApplicationSceneVO;
      if (!sceneRecord || sceneRecord.applicationId !== appRecord.id) {
        throw new Error(t('apps.sceneTraining.invalidScene'));
      }
      if (
        sceneRecord.sceneType !== SCENE_TYPE.CHAT ||
        sceneRecord.status !== APPLICATION_STATUS.ACTIVE
      ) {
        throw new Error(t('apps.sceneTraining.sceneUnavailable'));
      }
      setScene(sceneRecord);
      const training = await applicationApi.ensureSceneTrainingSession(sceneId);
      setSession({
        sessionId: Number(training.sessionId),
        instanceId: Number(training.instanceId),
        modelRouteId:
          training.modelRouteId != null
            ? Number(training.modelRouteId)
            : undefined,
      });
    } catch (reason) {
      setError(toErrorMessage(reason, t('apps.sceneTraining.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [appKey, sceneId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const instanceId = session?.instanceId;

  const loadCapabilities = useCallback(async () => {
    if (!instanceId) {
      setCapabilities(INITIAL_CAPABILITIES);
      return;
    }
    setCapabilitiesLoading(true);
    try {
      const bindings = await instanceApi.capabilitiesFull(instanceId);
      const counts: Record<string, number> = {};
      for (const type of TRAINING_CAPABILITY_TYPES) counts[type] = 0;
      for (const binding of bindings ?? []) {
        const type = String(binding.capabilityType || '');
        counts[type] = (counts[type] ?? 0) + 1;
      }
      setCapabilities(counts);
    } catch {
      setCapabilities(INITIAL_CAPABILITIES);
    } finally {
      setCapabilitiesLoading(false);
    }
  }, [instanceId]);

  useEffect(() => {
    void loadCapabilities();
  }, [loadCapabilities]);

  const resetSession = () => {
    if (!sceneId || !session) return;
    modal.confirm({
      title: t('apps.sceneTraining.resetTitle'),
      content: t('apps.sceneTraining.resetContent'),
      okText: t('collab.training.resetOk'),
      cancelText: t('common.cancel'),
      onOk: async () => {
        setResetting(true);
        try {
          await applicationApi.resetSceneTrainingSession(
            sceneId,
            session.sessionId,
          );
          const next = await applicationApi.ensureSceneTrainingSession(sceneId);
          setSession({
            sessionId: Number(next.sessionId),
            instanceId: Number(next.instanceId),
            modelRouteId:
              next.modelRouteId != null ? Number(next.modelRouteId) : undefined,
          });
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
    history.push(appKey ? ROUTES.APP_DETAIL(appKey) : ROUTES.APPS);
  };

  const sceneName = scene?.name || scene?.nameKey || scene?.sceneKey || '';

  return (
    <TrainingWorkspace
      name={sceneName || app?.name || ''}
      subtitle={t('apps.sceneTraining.subtitle')}
      roleLabel={t('apps.sceneTraining.instanceTag')}
      backLabel={t('apps.sceneTraining.backToApp')}
      exitLabel={t('collab.training.exit')}
      loadFailedLabel={t('apps.sceneTraining.loadFailed')}
      loading={loading}
      error={error}
      onExit={exitTraining}
      onRetry={() => void load()}
      sessionId={session?.sessionId}
      instanceId={instanceId}
      instanceName={sceneName || app?.name}
      lockedInstance={
        instanceId
          ? {
              id: instanceId,
              name: sceneName || app?.name,
              modelRouteId: session?.modelRouteId,
            }
          : undefined
      }
      lockedRoute={
        session?.modelRouteId ? { id: session.modelRouteId } : undefined
      }
      capabilities={capabilities}
      capabilitiesLoading={capabilitiesLoading}
      onCapabilitiesChanged={() => void loadCapabilities()}
      capabilityReadOnly
      capabilityTitle={t('apps.sceneTraining.capabilities')}
      capabilityHint={t('apps.sceneTraining.capabilityHint')}
      capabilityImpact={t('apps.sceneTraining.capabilityImpact')}
      capabilityMissingHint={t('apps.sceneTraining.instanceMissing')}
      resetting={resetting}
      onReset={resetSession}
    />
  );
}
