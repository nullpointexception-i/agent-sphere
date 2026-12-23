import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, Modal, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { ApplicationsErrorState } from './ErrorState';
import { instanceStatusLabelKey } from './model';
import { applicationQueryKeys } from './queryKeys';
import type {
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

export function SceneInstanceModal({
  open,
  app,
  scene,
  canBind,
  onClose,
  onSaved,
}: SceneInstanceModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [systemPrompt, setSystemPrompt] = useState('');
  const [capabilitySpecs, setCapabilitySpecs] = useState('');
  const [instanceConfig, setInstanceConfig] = useState('');
  const [saving, setSaving] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const appId = app?.id;
  const sceneId = scene?.id;

  const currentQuery = useQuery({
    queryKey: applicationQueryKeys.sceneInstance(tenantId, appId, sceneId),
    queryFn: () =>
      applicationApi.manageSceneInstance(appId as number, sceneId as number),
    enabled: Boolean(open && appId && sceneId),
  });

  const current = currentQuery.data as ApplicationInstanceVO | null | undefined;

  useEffect(() => {
    if (!open) {
      setSystemPrompt('');
      setCapabilitySpecs('');
      setInstanceConfig('');
      return;
    }
    setSystemPrompt(current?.systemPrompt ?? '');
    setCapabilitySpecs(current?.capabilitySpecs ?? '');
    setInstanceConfig(current?.instanceConfig ?? '');
  }, [
    current?.capabilitySpecs,
    current?.instanceConfig,
    current?.systemPrompt,
    open,
    sceneId,
  ]);

  const sceneName = scene?.name || scene?.nameKey || scene?.sceneKey || '';

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.sceneInstance(tenantId, appId, sceneId),
    });
  };

  const submit = async () => {
    if (!appId || !sceneId) return;
    setSaving(true);
    try {
      await applicationApi.manageSaveSceneInstanceTemplate(appId, sceneId, {
        systemPrompt: systemPrompt.trim() || undefined,
        capabilitySpecs: capabilitySpecs.trim() || undefined,
        instanceConfig: instanceConfig.trim() || undefined,
      });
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

  const repair = async () => {
    if (!appId || !sceneId) return;
    setRepairing(true);
    try {
      const result = await applicationApi.manageRepairSceneInstance(
        appId,
        sceneId,
      );
      if (result?.status === 'FAILED') {
        message.error(
          result?.message ||
            intl.formatMessage({ id: 'apps.instanceRepairFailed' }),
        );
      } else {
        message.success(intl.formatMessage({ id: 'apps.instanceRepairDone' }));
      }
      invalidate();
      onSaved();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'apps.instanceRepairFailed' }),
        ),
      );
    } finally {
      setRepairing(false);
    }
  };

  const renderCurrent = () => {
    if (currentQuery.isLoading) {
      return (
        <div className="loading-block">
          <Spin />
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
    if (!current?.instanceId) {
      return (
        <div className="apps-section-empty">
          {intl.formatMessage({ id: 'apps.instanceUnbound' })}
        </div>
      );
    }
    return (
      <div className="app-instance-current">
        <div className="inline-actions">
          <strong>{current.instanceName || `#${current.instanceId}`}</strong>
          <TagPill tone="purple">
            {intl.formatMessage({ id: 'apps.sceneInstanceBuiltin' })}
          </TagPill>
          {current.instanceStatus ? (
            <TagPill tone="green">
              {intl.formatMessage({
                id: instanceStatusLabelKey(current.instanceStatus),
              })}
            </TagPill>
          ) : null}
        </div>
        {current.modelName || current.providerName ? (
          <div className="faint cell-sub">
            {[current.modelName, current.providerName]
              .filter(Boolean)
              .join(' · ')}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <Modal
      className="scene-instance-modal c-end-form-modal"
      open={open}
      title={intl.formatMessage(
        { id: 'apps.sceneInstanceTitle' },
        { name: sceneName },
      )}
      onCancel={onClose}
      confirmLoading={saving}
      width={680}
      destroyOnHidden
      footer={
        canBind ? (
          <div
            className="inline-actions"
            style={{ justifyContent: 'flex-end' }}
          >
            <Button onClick={onClose}>
              {intl.formatMessage({ id: 'apps.cancel' })}
            </Button>
            <Button
              loading={repairing}
              disabled={saving}
              onClick={() => void repair()}
            >
              {intl.formatMessage({ id: 'apps.instanceRepair' })}
            </Button>
            <Button
              type="primary"
              loading={saving}
              disabled={repairing}
              onClick={() => void submit()}
            >
              {intl.formatMessage({ id: 'apps.instanceTemplateSave' })}
            </Button>
          </div>
        ) : (
          <Button onClick={onClose}>
            {intl.formatMessage({ id: 'common.close' })}
          </Button>
        )
      }
    >
      <div className="hint-banner">
        {intl.formatMessage({
          id: canBind
            ? 'apps.instanceBindingManagedHint'
            : 'apps.instanceBindingReadOnlyHint',
        })}
      </div>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'apps.instanceCurrent' })}</span>
      </div>
      {renderCurrent()}
      {canBind ? (
        <>
          <div className="section-title">
            <span>{intl.formatMessage({ id: 'apps.instanceTemplate' })}</span>
          </div>
          <div className="scene-instance-form">
            <label htmlFor="scene-instance-system-prompt">
              <span>{intl.formatMessage({ id: 'apps.instancePrompt' })}</span>
              <Input.TextArea
                id="scene-instance-system-prompt"
                value={systemPrompt}
                onChange={(event) => setSystemPrompt(event.target.value)}
                autoSize={{ minRows: 2, maxRows: 5 }}
                maxLength={20000}
              />
            </label>
            <label htmlFor="scene-instance-capability-specs">
              <span>
                {intl.formatMessage({ id: 'apps.instanceCapabilitySpecs' })}
              </span>
              <Input.TextArea
                id="scene-instance-capability-specs"
                value={capabilitySpecs}
                onChange={(event) => setCapabilitySpecs(event.target.value)}
                autoSize={{ minRows: 2, maxRows: 5 }}
                maxLength={8000}
                placeholder='[{"type":"mcp","key":"example"}]'
              />
            </label>
            <label htmlFor="scene-instance-config">
              <span>{intl.formatMessage({ id: 'apps.instanceConfig' })}</span>
              <Input.TextArea
                id="scene-instance-config"
                value={instanceConfig}
                onChange={(event) => setInstanceConfig(event.target.value)}
                autoSize={{ minRows: 2, maxRows: 5 }}
                maxLength={8000}
                placeholder="{}"
              />
            </label>
          </div>
        </>
      ) : null}
    </Modal>
  );
}
