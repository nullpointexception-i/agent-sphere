import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Modal } from 'antd';
import { useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { APPLICATION_STATUS, SCENE_TYPE } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { ApplicationsErrorState } from '@/features/applications/ErrorState';
import {
  isSystemApplication,
  nextToggleStatus,
  sceneTypeLabelKey,
  statusValueLabelKey,
} from '@/features/applications/model';
import { applicationQueryKeys } from '@/features/applications/queryKeys';
import { SceneFormModal } from '@/features/applications/SceneFormModal';
import { SceneInstanceModal } from '@/features/applications/SceneInstanceModal';
import type {
  ApplicationSceneVO,
  ApplicationVO,
} from '@/features/applications/types';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { SYSTEM_APP_SCENES_MODAL_WIDTH } from '../constants';

interface SystemAppScenesModalProps {
  app: ApplicationVO | null;
  canManage: boolean;
  onClose: () => void;
}

export function SystemAppScenesModal({
  app,
  canManage,
  onClose,
}: SystemAppScenesModalProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationSceneVO | null>(null);
  const [instanceScene, setInstanceScene] = useState<ApplicationSceneVO | null>(
    null,
  );
  const [busySceneId, setBusySceneId] = useState<number | null>(null);

  const appId = app?.id;
  const appName = app?.name || app?.nameKey || app?.appKey || '';
  const canRead = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_SCENE_READ,
  );
  const canMutateBase = canManage && Boolean(app) && !isSystemApplication(app);
  const canCreate =
    canMutateBase &&
    hasPermission(permissions, PERMISSIONS.APPLICATION_SCENE_CREATE);
  const canUpdate =
    canMutateBase &&
    hasPermission(permissions, PERMISSIONS.APPLICATION_SCENE_UPDATE);
  const canDelete =
    canMutateBase &&
    hasPermission(permissions, PERMISSIONS.APPLICATION_SCENE_DELETE);
  const canReadInstance = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_READ,
  );
  const canBindInstance =
    canMutateBase && hasPermission(permissions, PERMISSIONS.APPLICATION_UPDATE);

  const scenesQuery = useQuery({
    queryKey: applicationQueryKeys.manageScenes(tenantId, appId),
    queryFn: () => applicationApi.manageScenes(appId as number),
    enabled: Boolean(appId) && canRead,
  });
  const scenes = (scenesQuery.data ?? []) as ApplicationSceneVO[];

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.manageScenes(tenantId, appId),
    });
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.managePrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.scenes(tenantId, appId),
    });
  };

  const toggleScene = async (scene: ApplicationSceneVO) => {
    setBusySceneId(scene.id);
    try {
      await applicationApi.manageSetSceneStatus(
        scene.id,
        nextToggleStatus(scene.status),
      );
      message.success(intl.formatMessage({ id: 'apps.saved' }));
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'apps.actionFailed' })),
      );
    } finally {
      setBusySceneId(null);
    }
  };

  const removeScene = (scene: ApplicationSceneVO) => {
    const sceneName = scene.name || scene.nameKey || scene.sceneKey;
    modal.confirm({
      title: intl.formatMessage({ id: 'apps.deleteSceneTitle' }),
      content: intl.formatMessage(
        { id: 'apps.deleteSceneDesc' },
        { name: sceneName },
      ),
      okText: intl.formatMessage({ id: 'apps.confirm' }),
      cancelText: intl.formatMessage({ id: 'apps.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await applicationApi.manageDeleteScene(scene.id);
          message.success(intl.formatMessage({ id: 'apps.deleted' }));
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'apps.deleteFailed' }),
            ),
          );
        }
      },
    });
  };

  const renderScenes = () => {
    if (!canRead) {
      return (
        <div className="empty-block">
          {intl.formatMessage({ id: 'apps.scenesEmpty' })}
        </div>
      );
    }
    if (scenesQuery.isError && !scenes.length) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            scenesQuery.error,
            intl.formatMessage({ id: 'apps.loadFailed' }),
          )}
          onRetry={() => void scenesQuery.refetch()}
        />
      );
    }
    return (
      <DataTable<ApplicationSceneVO>
        rowKey="id"
        loading={scenesQuery.isLoading}
        dataSource={scenes}
        locale={{ emptyText: intl.formatMessage({ id: 'apps.scenesEmpty' }) }}
        columns={[
          {
            title: intl.formatMessage({ id: 'common.name' }),
            dataIndex: 'name',
            render: (value: string | undefined, record: ApplicationSceneVO) => (
              <div>
                <strong>{value || record.nameKey || record.sceneKey}</strong>
                <div className="faint cell-sub">
                  {record.description || record.sceneKey}
                </div>
              </div>
            ),
          },
          {
            title: intl.formatMessage({ id: 'common.type' }),
            dataIndex: 'sceneType',
            width: 120,
            render: (value: string | undefined) => (
              <TagPill tone="teal">
                {intl.formatMessage({ id: sceneTypeLabelKey(value) })}
              </TagPill>
            ),
          },
          {
            title: intl.formatMessage({ id: 'common.status' }),
            dataIndex: 'status',
            width: 110,
            render: (value: string | undefined) => (
              <TagPill
                tone={value === APPLICATION_STATUS.ACTIVE ? 'green' : 'default'}
              >
                {intl.formatMessage({ id: statusValueLabelKey(value) })}
              </TagPill>
            ),
          },
          {
            title: intl.formatMessage({ id: 'apps.sortOrder' }),
            dataIndex: 'sortOrder',
            width: 90,
          },
          {
            title: intl.formatMessage({ id: 'common.actions' }),
            width: 300,
            render: (_: unknown, record) => (
              <div className="table-actions">
                {record.sceneType === SCENE_TYPE.CHAT && canReadInstance ? (
                  <Button size="small" onClick={() => setInstanceScene(record)}>
                    {intl.formatMessage({
                      id: canBindInstance
                        ? 'apps.bindInstance'
                        : 'apps.viewInstance',
                    })}
                  </Button>
                ) : null}
                {canUpdate ? (
                  <>
                    <Button
                      size="small"
                      onClick={() => {
                        setEditing(record);
                        setEditorOpen(true);
                      }}
                    >
                      {intl.formatMessage({ id: 'common.edit' })}
                    </Button>
                    <Button
                      size="small"
                      loading={busySceneId === record.id}
                      disabled={
                        busySceneId !== null && busySceneId !== record.id
                      }
                      onClick={() => void toggleScene(record)}
                    >
                      {intl.formatMessage({
                        id:
                          record.status === APPLICATION_STATUS.ACTIVE
                            ? 'apps.disable'
                            : 'apps.enable',
                      })}
                    </Button>
                  </>
                ) : null}
                {canDelete ? (
                  <Button
                    size="small"
                    danger
                    onClick={() => removeScene(record)}
                  >
                    {intl.formatMessage({ id: 'common.delete' })}
                  </Button>
                ) : null}
              </div>
            ),
          },
        ]}
      />
    );
  };

  return (
    <>
      <Modal
        className="c-end-form-modal system-app-scenes-modal"
        open={Boolean(app)}
        title={intl.formatMessage(
          { id: 'apps.scenesModalTitle' },
          { name: appName },
        )}
        onCancel={onClose}
        footer={null}
        width={SYSTEM_APP_SCENES_MODAL_WIDTH}
        destroyOnHidden
      >
        {isSystemApplication(app) ? (
          <div className="hint-banner">
            {intl.formatMessage({ id: 'apps.systemReadOnlyHint' })}
          </div>
        ) : null}
        <div className="section-title">
          <span>{intl.formatMessage({ id: 'apps.scenes' })}</span>
          {canCreate ? (
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setEditorOpen(true);
              }}
            >
              {intl.formatMessage({ id: 'apps.createScene' })}
            </Button>
          ) : null}
        </div>
        {renderScenes()}

        {appId && editorOpen ? (
          <SceneFormModal
            open={editorOpen}
            appId={appId}
            scene={editing}
            onClose={() => setEditorOpen(false)}
            onSaved={() => {
              setEditorOpen(false);
              invalidate();
            }}
          />
        ) : null}
      </Modal>

      {instanceScene ? (
        <SceneInstanceModal
          open={Boolean(instanceScene)}
          app={app}
          scene={instanceScene}
          canBind={canBindInstance}
          onClose={() => setInstanceScene(null)}
          onSaved={invalidate}
        />
      ) : null}
    </>
  );
}
