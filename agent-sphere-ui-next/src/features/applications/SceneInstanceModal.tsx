import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Modal, Radio, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { TagPill } from '@/components/ui/TagPill';
import { RESOURCE_SCOPE } from '@/constants/status';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { ApplicationsErrorState } from './ErrorState';
import {
  instanceStatusLabelKey,
  normalizeApplicationOwnerScope,
} from './model';
import { applicationQueryKeys } from './queryKeys';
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
  const [selectedId, setSelectedId] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);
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
    enabled: Boolean(open && canBind && appId && sceneId),
  });

  const current = currentQuery.data as ApplicationInstanceVO | null | undefined;
  const candidates = (candidatesQuery.data ??
    []) as ApplicationInstanceCandidateVO[];

  useEffect(() => {
    if (!open) {
      setSelectedId(undefined);
      return;
    }
    setSelectedId(current?.instanceId ?? undefined);
  }, [current?.instanceId, open, sceneId]);

  useEffect(() => {
    if (!open || !canBind || !candidatesQuery.isFetched) return;
    if (selectedId == null) return;
    if (!candidates.some((candidate) => candidate.id === selectedId)) {
      setSelectedId(undefined);
    }
  }, [canBind, candidates, candidatesQuery.isFetched, open, selectedId]);

  const scope = normalizeApplicationOwnerScope(app?.ownerScope);
  const hintId = !canBind
    ? 'apps.instanceBindingReadOnlyHint'
    : scope === RESOURCE_SCOPE.USER
      ? 'apps.instanceBindingPersonalHint'
      : 'apps.instanceBindingSharedHint';
  const sceneName = scene?.name || scene?.nameKey || scene?.sceneKey || '';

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
  };

  const submit = async () => {
    if (!appId || !sceneId || selectedId == null) return;
    setSaving(true);
    try {
      await applicationApi.manageBindSceneInstance(appId, sceneId, selectedId);
      message.success(intl.formatMessage({ id: 'apps.instanceBindingSaved' }));
      invalidate();
      onSaved();
      onClose();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'apps.instanceBindingFailed' }),
        ),
      );
    } finally {
      setSaving(false);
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

  const renderCandidates = () => {
    if (!canBind) return null;
    if (candidatesQuery.isLoading) {
      return (
        <div className="loading-block">
          <Spin />
        </div>
      );
    }
    if (candidatesQuery.isError) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            candidatesQuery.error,
            intl.formatMessage({ id: 'apps.instanceCandidatesFailed' }),
          )}
          onRetry={() => void candidatesQuery.refetch()}
        />
      );
    }
    if (!candidates.length) {
      return (
        <div className="apps-section-empty">
          {intl.formatMessage({ id: 'apps.instanceCandidatesEmpty' })}
        </div>
      );
    }
    return (
      <Radio.Group
        className="app-instance-list"
        value={selectedId}
        onChange={(event) => setSelectedId(Number(event.target.value))}
      >
        {candidates.map((candidate) => (
          <Radio key={candidate.id} value={candidate.id}>
            <span className="app-instance-option-body">
              <span className="inline-actions">
                <strong>{candidate.name || `#${candidate.id}`}</strong>
                <ResourceScopeBadge scope={candidate.ownerScope} />
                {candidate.status ? (
                  <TagPill tone="default">
                    {intl.formatMessage({
                      id: instanceStatusLabelKey(candidate.status),
                    })}
                  </TagPill>
                ) : null}
              </span>
              {candidate.modelName || candidate.providerName ? (
                <span className="faint cell-sub">
                  {[candidate.modelName, candidate.providerName]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              ) : null}
            </span>
          </Radio>
        ))}
      </Radio.Group>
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
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'apps.bindInstance' })}
      cancelText={intl.formatMessage({ id: 'apps.cancel' })}
      okButtonProps={{ disabled: !canBind || selectedId == null }}
      footer={
        canBind ? undefined : (
          <Button onClick={onClose}>
            {intl.formatMessage({ id: 'common.close' })}
          </Button>
        )
      }
      width={620}
      destroyOnHidden
    >
      <div className="hint-banner">{intl.formatMessage({ id: hintId })}</div>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'apps.instanceCurrent' })}</span>
      </div>
      {renderCurrent()}
      {canBind ? (
        <>
          <div className="section-title">
            <span>{intl.formatMessage({ id: 'apps.instanceCandidates' })}</span>
          </div>
          {renderCandidates()}
        </>
      ) : null}
    </Modal>
  );
}
