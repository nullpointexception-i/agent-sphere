import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button, Modal, Spin } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { SceneInstanceEffectiveCapabilities } from './components/SceneInstanceEffectiveCapabilities';
import { SceneInstanceOverview } from './components/SceneInstanceOverview';
import { SceneInstanceTemplatePanel } from './components/SceneInstanceTemplatePanel';
import { ApplicationsErrorState } from './ErrorState';
import { applicationQueryKeys } from './queryKeys';
import {
  analyzeSceneInstanceForm,
  buildSceneInstanceTemplatePayload,
  countCapabilitySpecs,
  countSamplingParams,
  instanceConfigFromObject,
  isSceneInstanceDirty,
  isSceneTrainingAvailable,
  normalizeRepairStatus,
  SCENE_INSTANCE_LIMITS,
  SCENE_INSTANCE_REPAIR_STATUS,
  SCENE_INSTANCE_TAB,
  type SceneInstanceFormValues,
  type SceneInstanceTab,
} from './sceneInstanceModel';
import './sceneInstance.css';
import type {
  ApplicationInstanceCandidateVO,
  ApplicationInstanceVO,
  ApplicationSceneVO,
  ApplicationVO,
} from './types';

interface SceneInstanceModalProps {
  open: boolean;
  app: ApplicationVO | null;
  scene: ApplicationSceneVO | null;
  canBind: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const EMPTY_FORM: SceneInstanceFormValues = {
  systemPrompt: '',
  capabilitySpecs: '',
  instanceConfig: '',
  templateInstanceId: null,
};

export function SceneInstanceModal({
  open,
  app,
  scene,
  canBind,
  onClose,
  onSaved,
}: SceneInstanceModalProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [activeTab, setActiveTab] = useState<SceneInstanceTab>(
    SCENE_INSTANCE_TAB.TEMPLATE,
  );
  const [systemPrompt, setSystemPrompt] = useState('');
  const [capabilitySpecs, setCapabilitySpecs] = useState('');
  const [instanceConfig, setInstanceConfig] = useState('');
  const [templateInstanceId, setTemplateInstanceId] = useState<number | null>(
    null,
  );
  const [initialValues, setInitialValues] =
    useState<SceneInstanceFormValues>(EMPTY_FORM);
  const [formReady, setFormReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [repairFeedback, setRepairFeedback] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const formKeyRef = useRef<string | null>(null);
  const appId = app?.id;
  const sceneId = scene?.id;

  const currentQuery = useQuery({
    queryKey: applicationQueryKeys.sceneInstance(tenantId, appId, sceneId),
    queryFn: () =>
      applicationApi.manageSceneInstance(appId as number, sceneId as number),
    enabled: Boolean(open && appId && sceneId),
  });

  const candidatesQuery = useQuery({
    queryKey: applicationQueryKeys.sceneInstanceCandidates(
      tenantId,
      appId,
      sceneId,
    ),
    queryFn: () =>
      applicationApi.manageSceneInstanceCandidates(
        appId as number,
        sceneId as number,
      ),
    enabled: Boolean(open && appId && sceneId && canBind),
  });

  const current = currentQuery.data as ApplicationInstanceVO | null | undefined;
  const bound = Boolean(current?.instanceId);
  const instanceId = current?.instanceId ?? undefined;

  useEffect(() => {
    if (!open) {
      formKeyRef.current = null;
      setFormReady(false);
      setActiveTab(SCENE_INSTANCE_TAB.TEMPLATE);
      setRepairFeedback(null);
      return;
    }
    const key = `${appId ?? ''}:${sceneId ?? ''}`;
    if (formKeyRef.current !== key) {
      formKeyRef.current = key;
      setFormReady(false);
      setActiveTab(SCENE_INSTANCE_TAB.TEMPLATE);
      setRepairFeedback(null);
    }
  }, [open, appId, sceneId]);

  useEffect(() => {
    if (!open || formReady) return;
    if (currentQuery.isLoading || currentQuery.isError) return;
    const initial: SceneInstanceFormValues = {
      systemPrompt: current?.systemPrompt ?? '',
      capabilitySpecs: current?.capabilitySpecs ?? '',
      instanceConfig: current?.instanceConfig ?? '',
      templateInstanceId: current?.templateInstanceId ?? null,
    };
    setInitialValues(initial);
    setSystemPrompt(initial.systemPrompt);
    setCapabilitySpecs(initial.capabilitySpecs);
    setInstanceConfig(initial.instanceConfig);
    setTemplateInstanceId(initial.templateInstanceId);
    setFormReady(true);
  }, [open, formReady, currentQuery.isLoading, currentQuery.isError, current]);

  const formValues: SceneInstanceFormValues = useMemo(
    () => ({
      systemPrompt,
      capabilitySpecs,
      instanceConfig,
      templateInstanceId,
    }),
    [systemPrompt, capabilitySpecs, instanceConfig, templateInstanceId],
  );
  const analysis = useMemo(
    () => analyzeSceneInstanceForm(formValues),
    [formValues],
  );
  const dirty = formReady && isSceneInstanceDirty(formValues, initialValues);
  const trainingAvailable = isSceneTrainingAvailable({
    bound,
    instanceId,
    canBind,
    appStatus: app?.status,
    sceneType: scene?.sceneType,
    sceneStatus: scene?.status,
  });
  const trainingDisabled =
    saving ||
    repairing ||
    currentQuery.isLoading ||
    currentQuery.isError ||
    currentQuery.isFetching ||
    !formReady;
  const candidates: ApplicationInstanceCandidateVO[] = Array.isArray(
    candidatesQuery.data,
  )
    ? (candidatesQuery.data as ApplicationInstanceCandidateVO[])
    : [];

  const sceneName = scene?.name || scene?.nameKey || scene?.sceneKey || '';
  const effectiveTabSelected = activeTab === SCENE_INSTANCE_TAB.CAPABILITIES;

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.sceneInstance(tenantId, appId, sceneId),
    });
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.sceneInstanceCandidates(
        tenantId,
        appId,
        sceneId,
      ),
    });
    if (instanceId) {
      void queryClient.invalidateQueries({
        queryKey: instanceQueryKeys.capabilitiesFull(tenantId, instanceId),
      });
    }
  };

  const navigateToTraining = () => {
    if (!app?.appKey || !sceneId) return;
    onClose();
    history.push(ROUTES.APP_SCENE_TRAINING(app.appKey, sceneId));
  };

  const requestTraining = () => {
    if (trainingDisabled || !trainingAvailable) return;
    if (!dirty) {
      navigateToTraining();
      return;
    }
    modal.confirm({
      title: intl.formatMessage({
        id: 'apps.sceneInstance.trainingUnsavedTitle',
      }),
      content: intl.formatMessage({
        id: 'apps.sceneInstance.trainingUnsavedContent',
      }),
      okText: intl.formatMessage({
        id: 'apps.sceneInstance.trainingConfirm',
      }),
      cancelText: intl.formatMessage({ id: 'apps.sceneInstance.keepEditing' }),
      onOk: () => navigateToTraining(),
    });
  };

  const requestClose = () => {
    if (saving || repairing) return;
    if (!dirty) {
      onClose();
      return;
    }
    modal.confirm({
      title: intl.formatMessage({ id: 'apps.sceneInstance.unsavedTitle' }),
      content: intl.formatMessage({ id: 'apps.sceneInstance.unsavedContent' }),
      okText: intl.formatMessage({ id: 'apps.sceneInstance.discard' }),
      cancelText: intl.formatMessage({ id: 'apps.sceneInstance.keepEditing' }),
      onOk: () => onClose(),
    });
  };

  const submit = async () => {
    if (!appId || !sceneId) return;
    const latest = analyzeSceneInstanceForm(formValues);
    if (!latest.valid) {
      setActiveTab(SCENE_INSTANCE_TAB.TEMPLATE);
      message.error(
        intl.formatMessage({ id: 'apps.sceneInstance.validationFailed' }),
      );
      return;
    }
    setSaving(true);
    try {
      await applicationApi.manageSaveSceneInstanceTemplate(
        appId,
        sceneId,
        buildSceneInstanceTemplatePayload(formValues),
      );
      setInitialValues(formValues);
      setFormReady(true);
      setRepairFeedback(null);
      message.success(intl.formatMessage({ id: 'apps.instanceTemplateSaved' }));
      invalidate();
      onSaved();
      onClose();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'apps.instanceTemplateFailed' }),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const performRepair = async () => {
    if (!appId || !sceneId) return;
    setRepairing(true);
    setRepairFeedback(null);
    try {
      const result = (await applicationApi.manageRepairSceneInstance(
        appId,
        sceneId,
      )) as { status?: string; message?: string } | null | undefined;
      const status = normalizeRepairStatus(result?.status);
      if (status === SCENE_INSTANCE_REPAIR_STATUS.FAILED) {
        const text =
          result?.message ||
          intl.formatMessage({ id: 'apps.instanceRepairFailed' });
        setRepairFeedback({ tone: 'error', message: text });
        message.error(text);
      } else if (status === SCENE_INSTANCE_REPAIR_STATUS.SKIPPED) {
        const text = intl.formatMessage({
          id: 'apps.sceneInstance.repairSkipped',
        });
        setRepairFeedback({ tone: 'info', message: text });
        message.info(text);
      } else {
        const text = intl.formatMessage({ id: 'apps.instanceRepairDone' });
        setRepairFeedback({ tone: 'success', message: text });
        message.success(text);
      }
      invalidate();
      onSaved();
    } catch (error) {
      const text = toErrorMessage(
        error,
        intl.formatMessage({ id: 'apps.instanceRepairFailed' }),
      );
      setRepairFeedback({ tone: 'error', message: text });
      message.error(text);
    } finally {
      setRepairing(false);
    }
  };

  const confirmRepair = () => {
    modal.confirm({
      title: intl.formatMessage({
        id: 'apps.sceneInstance.repairConfirmTitle',
      }),
      content: intl.formatMessage({
        id: 'apps.sceneInstance.repairConfirmContent',
      }),
      okText: intl.formatMessage({ id: 'apps.instanceRepair' }),
      cancelText: intl.formatMessage({ id: 'apps.cancel' }),
      onOk: () => performRepair(),
    });
  };

  const onCapabilitySpecsChange = (text: string) => {
    setCapabilitySpecs(text);
  };

  const onInstanceConfigObjectChange = (value: Record<string, unknown>) => {
    setInstanceConfig(instanceConfigFromObject(value));
  };

  const renderBody = () => {
    if (currentQuery.isLoading) {
      return (
        <div className="scene-agent-loading-state" role="status">
          <Spin />
          <span>
            {intl.formatMessage({ id: 'apps.sceneInstance.loading' })}
          </span>
          <div className="scene-agent-skeleton" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      );
    }
    if (currentQuery.isError) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            currentQuery.error,
            intl.formatMessage({ id: 'apps.instanceLoadFailed' }),
          )}
          onRetry={() => void currentQuery.refetch()}
        />
      );
    }
    if (!formReady) {
      return (
        <div className="scene-agent-loading-state" role="status">
          <Spin />
        </div>
      );
    }
    const showTabs = bound || canBind;
    const helperText = intl.formatMessage({
      id: 'apps.sceneInstance.autoHint',
    });
    return (
      <div className="scene-agent-body">
        <SceneInstanceOverview
          instance={current}
          bound={bound}
          helperText={helperText}
          promptChars={systemPrompt.length}
          promptMax={SCENE_INSTANCE_LIMITS.systemPrompt}
          capabilityCount={countCapabilitySpecs(analysis.capabilitySpecs)}
          samplingCount={countSamplingParams(analysis.instanceConfig)}
          refreshing={currentQuery.isFetching && !currentQuery.isLoading}
          refreshDisabled={saving || repairing || currentQuery.isFetching}
          onRefresh={() => void currentQuery.refetch()}
          showTraining={trainingAvailable}
          trainingDisabled={trainingDisabled}
          onTraining={requestTraining}
        />
        {repairFeedback ? (
          <div
            className={`scene-agent-feedback is-${repairFeedback.tone}`}
            role={repairFeedback.tone === 'error' ? 'alert' : 'status'}
          >
            {repairFeedback.message}
          </div>
        ) : null}
        {!bound && !canBind ? (
          <div className="scene-agent-empty-state">
            {intl.formatMessage({
              id: 'apps.sceneInstance.unboundReadOnlyHint',
            })}
          </div>
        ) : null}
        {!bound && canBind ? (
          <div className="scene-agent-empty-state scene-agent-unbound-cta">
            <p className="scene-agent-empty-text">
              {intl.formatMessage({
                id: 'apps.sceneInstance.unboundHint',
              })}
            </p>
            <Button
              type="primary"
              loading={saving}
              disabled={repairing}
              onClick={() => void submit()}
            >
              {intl.formatMessage({
                id: 'apps.sceneInstance.applyTemplateCreate',
              })}
            </Button>
          </div>
        ) : null}
        {showTabs ? (
          <>
            <div
              className="scene-agent-tabs"
              role="tablist"
              aria-label={intl.formatMessage({
                id: 'apps.sceneInstance.tabsLabel',
              })}
            >
              <button
                type="button"
                role="tab"
                id="scene-agent-tab-template"
                aria-selected={!effectiveTabSelected}
                aria-controls="scene-agent-panel-template"
                className={`scene-agent-tab${!effectiveTabSelected ? ' is-active' : ''}`}
                onClick={() => setActiveTab(SCENE_INSTANCE_TAB.TEMPLATE)}
              >
                {intl.formatMessage({
                  id: 'apps.sceneInstance.tabTemplate',
                })}
              </button>
              <button
                type="button"
                role="tab"
                id="scene-agent-tab-capabilities"
                aria-selected={effectiveTabSelected}
                aria-controls="scene-agent-panel-capabilities"
                className={`scene-agent-tab${effectiveTabSelected ? ' is-active' : ''}`}
                onClick={() => setActiveTab(SCENE_INSTANCE_TAB.CAPABILITIES)}
              >
                {intl.formatMessage({
                  id: 'apps.sceneInstance.tabCapabilities',
                })}
              </button>
            </div>
            {effectiveTabSelected ? (
              <div
                id="scene-agent-panel-capabilities"
                role="tabpanel"
                aria-labelledby="scene-agent-tab-capabilities"
              >
                <SceneInstanceEffectiveCapabilities instanceId={instanceId} />
              </div>
            ) : (
              <div
                id="scene-agent-panel-template"
                role="tabpanel"
                aria-labelledby="scene-agent-tab-template"
              >
                <SceneInstanceTemplatePanel
                  readOnly={!canBind}
                  appConfig={app?.config}
                  values={formValues}
                  analysis={analysis}
                  promptMax={SCENE_INSTANCE_LIMITS.systemPrompt}
                  onPromptChange={setSystemPrompt}
                  onCapabilitySpecsChange={onCapabilitySpecsChange}
                  onInstanceConfigTextChange={setInstanceConfig}
                  onInstanceConfigObjectChange={onInstanceConfigObjectChange}
                  onTemplateInstanceChange={setTemplateInstanceId}
                  candidates={candidates}
                  candidatesLoading={candidatesQuery.isLoading}
                  candidatesError={candidatesQuery.isError}
                  onRetryCandidates={() => void candidatesQuery.refetch()}
                />
              </div>
            )}
          </>
        ) : null}
      </div>
    );
  };

  const footer = (
    <div className="scene-agent-footer-actions">
      {canBind ? (
        <>
          <Button onClick={requestClose} disabled={saving || repairing}>
            {intl.formatMessage({ id: 'apps.cancel' })}
          </Button>
          {bound ? (
            <Button
              loading={repairing}
              disabled={saving || !formReady || currentQuery.isError}
              onClick={confirmRepair}
            >
              {intl.formatMessage({ id: 'apps.instanceRepair' })}
            </Button>
          ) : null}
          <Button
            type="primary"
            loading={saving}
            disabled={
              repairing ||
              !formReady ||
              currentQuery.isLoading ||
              currentQuery.isError
            }
            onClick={() => void submit()}
          >
            {intl.formatMessage({ id: 'apps.instanceTemplateSave' })}
          </Button>
        </>
      ) : (
        <Button onClick={requestClose} disabled={saving || repairing}>
          {intl.formatMessage({ id: 'common.close' })}
        </Button>
      )}
    </div>
  );

  return (
    <Modal
      className="scene-instance-modal c-end-form-modal"
      open={open}
      title={intl.formatMessage(
        { id: 'apps.sceneInstanceTitle' },
        { name: sceneName },
      )}
      onCancel={requestClose}
      width={780}
      destroyOnHidden
      footer={footer}
    >
      {renderBody()}
    </Modal>
  );
}
