import { CloseOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import {
  APPLICATION_RUN_CANCELLABLE,
  APPLICATION_RUN_RESUMABLE,
  APPLICATION_RUN_STATUS,
  APPLICATION_STATUS,
  APPLICATION_TYPE,
  SCENE_TYPE,
} from '@/constants/status';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import type { AppsDetailTarget } from './appsWorkspaceAdapter';
import { APPS_WORKSPACE_TAB_KIND } from './appsWorkspaceAdapter';
import { AppIcon } from './components/AppIcon';
import {
  applicationTypeLabelKey,
  entryModeLabelKey,
  runStatusLabelKey,
  sceneTypeLabelKey,
  triggerTypeLabelKey,
} from './model';
import { applicationQueryKeys } from './queryKeys';
import type {
  ApplicationRunVO,
  ApplicationSceneVO,
  ApplicationVO,
} from './types';
import './apps.css';

const RUN_STATUS_TONES: Record<string, TagTone> = {
  [APPLICATION_RUN_STATUS.QUEUED]: 'blue',
  [APPLICATION_RUN_STATUS.RUNNING]: 'teal',
  [APPLICATION_RUN_STATUS.WAITING_APPROVAL]: 'amber',
  [APPLICATION_RUN_STATUS.SUCCEEDED]: 'green',
  [APPLICATION_RUN_STATUS.FAILED]: 'red',
  [APPLICATION_RUN_STATUS.CANCELLED]: 'default',
};

export interface AppDetailSidePanelProps {
  target: AppsDetailTarget;
  onClose?: () => void;
}

export function AppDetailSidePanel({
  target,
  onClose,
}: AppDetailSidePanelProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const { message } = AntApp.useApp();
  const [runsPage, setRunsPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [busyRun, setBusyRun] = useState<{
    id: number;
    kind: 'cancel' | 'resume';
  } | null>(null);

  useEffect(() => {
    setRunsPage(PAGINATION.DEFAULT_PAGE);
  }, [target.appKey, target.appId, target.sceneId]);

  const appQuery = useQuery({
    queryKey: applicationQueryKeys.detail(
      tenantId,
      target.appKey,
      target.appId,
    ),
    queryFn: async (): Promise<ApplicationVO | null> => {
      if (target.appId) return applicationApi.detail(target.appId);
      if (!target.appKey) return null;
      const page = await applicationApi.listApps({
        page: PAGINATION.DEFAULT_PAGE,
        pageSize: PAGINATION.SELECTOR_LIMIT,
        keyword: target.appKey,
      });
      const records = (page?.records ?? []) as ApplicationVO[];
      return records.find((item) => item.appKey === target.appKey) ?? null;
    },
    enabled: Boolean(target.appKey || target.appId),
  });
  const app = appQuery.data;

  const sceneQuery = useQuery({
    queryKey: applicationQueryKeys.detailScene(
      tenantId,
      target.appKey,
      target.sceneId,
    ),
    queryFn: () => applicationApi.sceneDetail(target.sceneId as number),
    enabled:
      target.kind === APPS_WORKSPACE_TAB_KIND.SCENE && Boolean(target.sceneId),
  });
  const scene = (sceneQuery.data ?? null) as ApplicationSceneVO | null;

  const runsQuery = useQuery({
    queryKey: applicationQueryKeys.detailRuns(tenantId, app?.id, runsPage),
    queryFn: () =>
      applicationApi.runs({
        applicationId: app?.id,
        page: runsPage,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
      }),
    enabled: Boolean(app?.id),
  });
  const runs = (runsQuery.data?.records ?? []) as ApplicationRunVO[];

  const runAction = async (
    record: ApplicationRunVO,
    kind: 'cancel' | 'resume',
  ) => {
    if (!app?.id) return;
    setBusyRun({ id: record.id, kind });
    try {
      if (kind === 'cancel') {
        await applicationApi.cancelRun(record.id);
        message.success(intl.formatMessage({ id: 'apps.runCancelled' }));
      } else {
        await applicationApi.resumeRun(record.id);
        message.success(intl.formatMessage({ id: 'apps.runResumed' }));
      }
      void queryClient.invalidateQueries({
        queryKey: applicationQueryKeys.detailRuns(tenantId, app.id),
      });
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'apps.actionFailed' })),
      );
    } finally {
      setBusyRun(null);
    }
  };

  if (appQuery.isLoading) {
    return (
      <div className="apps-detail-side">
        <div className="loading-block">
          <Spin />
        </div>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="apps-detail-side">
        <div className="empty-block">
          {intl.formatMessage({ id: 'apps.notFound' })}
        </div>
      </div>
    );
  }

  return (
    <div className="apps-detail-side">
      <section className="apps-detail-side-card">
        <div className="apps-detail-side-head">
          <AppIcon
            icon={app.icon}
            name={app.name || app.appKey || 'A'}
            className="app-card-icon"
          />
          <div className="apps-detail-side-title">
            <strong>{app.name || app.nameKey || app.appKey}</strong>
            {app.appType !== APPLICATION_TYPE.SYSTEM ? (
              <span>{app.appKey}</span>
            ) : null}
          </div>
          {onClose ? (
            <button
              type="button"
              className="app-detail-panel-toggle apps-detail-side-close"
              aria-label={intl.formatMessage({
                id: 'apps.workspace.closeDetailPanel',
              })}
              title={intl.formatMessage({
                id: 'apps.workspace.closeDetailPanel',
              })}
              onClick={onClose}
            >
              <CloseOutlined />
            </button>
          ) : null}
        </div>
        <div className="apps-detail-side-tags">
          <TagPill
            tone={app.appType === APPLICATION_TYPE.SYSTEM ? 'purple' : 'blue'}
          >
            {intl.formatMessage({ id: applicationTypeLabelKey(app.appType) })}
          </TagPill>
          <TagPill
            tone={
              app.status === APPLICATION_STATUS.ACTIVE ? 'green' : 'default'
            }
          >
            {intl.formatMessage({
              id:
                app.status === APPLICATION_STATUS.ACTIVE
                  ? 'apps.statusValue.ACTIVE'
                  : 'apps.statusValue.DISABLED',
            })}
          </TagPill>
        </div>
        <p className="apps-detail-side-desc">
          {app.description || app.descriptionKey || '-'}
        </p>
        <div className="apps-detail-side-meta">
          <span>
            {intl.formatMessage({ id: 'apps.entryMode' })} ·{' '}
            {intl.formatMessage({ id: entryModeLabelKey(app.entryMode) })}
          </span>
          {app.sceneCount != null ? (
            <span>
              {intl.formatMessage(
                { id: 'apps.sceneCount' },
                { count: app.sceneCount },
              )}
            </span>
          ) : null}
          {app.memberCount != null ? (
            <span>
              {intl.formatMessage(
                { id: 'apps.memberCount' },
                { count: app.memberCount },
              )}
            </span>
          ) : null}
        </div>
      </section>

      {target.kind === APPS_WORKSPACE_TAB_KIND.SCENE ? (
        <section className="apps-detail-side-card apps-detail-side-scene">
          <div className="apps-detail-side-section-title">
            {intl.formatMessage({ id: 'apps.workspace.sceneInfo' })}
          </div>
          {sceneQuery.isLoading ? (
            <div className="loading-block">
              <Spin />
            </div>
          ) : scene ? (
            <>
              <div className="apps-detail-side-scene-head">
                <strong>
                  {scene.name || scene.nameKey || scene.sceneKey || '-'}
                </strong>
                <TagPill tone="teal">
                  {intl.formatMessage({
                    id: sceneTypeLabelKey(scene.sceneType),
                  })}
                </TagPill>
              </div>
              <p className="apps-detail-side-desc">
                {scene.description ||
                  scene.descriptionKey ||
                  scene.sceneKey ||
                  '-'}
              </p>
              {scene.welcome ? (
                <div className="app-scene-welcome">{scene.welcome}</div>
              ) : null}
              {scene.sceneType === SCENE_TYPE.CHAT ? (
                <div className="apps-detail-side-hint">
                  {intl.formatMessage({ id: 'apps.sceneChat.history' })}
                </div>
              ) : null}
            </>
          ) : (
            <div className="empty-block">
              {intl.formatMessage({ id: 'apps.sceneChat.unavailable' })}
            </div>
          )}
        </section>
      ) : null}

      <section className="apps-detail-side-runs">
        <div className="apps-detail-side-section-title">
          {intl.formatMessage({ id: 'apps.runs' })}
        </div>
        <DataTable
          rowKey="id"
          loading={runsQuery.isLoading}
          dataSource={runs}
          locale={{ emptyText: intl.formatMessage({ id: 'apps.runsEmpty' }) }}
          columns={[
            {
              title: intl.formatMessage({ id: 'apps.id' }),
              dataIndex: 'id',
              width: 64,
            },
            {
              title: intl.formatMessage({ id: 'apps.triggerType' }),
              dataIndex: 'triggerType',
              width: 100,
              render: (value: string | undefined) => (
                <span>
                  {intl.formatMessage({ id: triggerTypeLabelKey(value) })}
                </span>
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'status',
              width: 100,
              render: (value: string | undefined) => (
                <TagPill tone={(value && RUN_STATUS_TONES[value]) || 'default'}>
                  {intl.formatMessage({ id: runStatusLabelKey(value) })}
                </TagPill>
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.actions' }),
              width: 120,
              render: (_: unknown, record: ApplicationRunVO) => {
                const cancelling =
                  busyRun?.id === record.id && busyRun.kind === 'cancel';
                const resuming =
                  busyRun?.id === record.id && busyRun.kind === 'resume';
                return (
                  <div className="table-actions">
                    {record.status &&
                    APPLICATION_RUN_CANCELLABLE.has(record.status) ? (
                      <Button
                        size="small"
                        danger
                        loading={cancelling}
                        disabled={Boolean(busyRun) && !cancelling}
                        onClick={() => void runAction(record, 'cancel')}
                      >
                        {intl.formatMessage({ id: 'apps.cancelRun' })}
                      </Button>
                    ) : null}
                    {record.status &&
                    APPLICATION_RUN_RESUMABLE.has(record.status) ? (
                      <Button
                        size="small"
                        loading={resuming}
                        disabled={Boolean(busyRun) && !resuming}
                        onClick={() => void runAction(record, 'resume')}
                      >
                        {intl.formatMessage({ id: 'apps.resumeRun' })}
                      </Button>
                    ) : null}
                  </div>
                );
              },
            },
          ]}
        />
        <BackendPagination
          page={runsPage}
          pageSize={PAGINATION.COMPACT_PAGE_SIZE}
          total={runsQuery.data?.total ?? 0}
          onChange={setRunsPage}
        />
      </section>
    </div>
  );
}
