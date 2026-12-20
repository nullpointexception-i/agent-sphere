import { MessageOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button, Drawer, Input, Spin } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { ROUTES } from '@/constants/routes';
import {
  APPLICATION_RUN_CANCELLABLE,
  APPLICATION_RUN_RESUMABLE,
  APPLICATION_RUN_STATUS,
  APPLICATION_TRIGGER,
  APPLICATION_TYPE,
  RUN_MODE,
} from '@/constants/status';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { ApplicationsErrorState } from './ErrorState';
import {
  applicationTypeLabelKey,
  entryModeLabelKey,
  runStatusLabelKey,
  sceneTypeLabelKey,
  triggerTypeLabelKey,
} from './model';
import type {
  ApplicationRunVO,
  ApplicationSceneVO,
  ApplicationVO,
} from './types';

const RUN_STATUS_TONES: Record<string, TagTone> = {
  [APPLICATION_RUN_STATUS.QUEUED]: 'blue',
  [APPLICATION_RUN_STATUS.RUNNING]: 'teal',
  [APPLICATION_RUN_STATUS.WAITING_APPROVAL]: 'amber',
  [APPLICATION_RUN_STATUS.SUCCEEDED]: 'green',
  [APPLICATION_RUN_STATUS.FAILED]: 'red',
  [APPLICATION_RUN_STATUS.CANCELLED]: 'default',
};

type SceneBusyAction = {
  sceneId: number;
  kind: 'chat' | 'run';
};

type RunBusyAction = {
  runId: number;
  kind: 'cancel' | 'resume';
};

export function DiscoverTab() {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [searchText, setSearchText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selectedApp, setSelectedApp] = useState<ApplicationVO | null>(null);
  const [runsPage, setRunsPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [busySceneAction, setBusySceneAction] =
    useState<SceneBusyAction | null>(null);
  const [busyRunAction, setBusyRunAction] = useState<RunBusyAction | null>(
    null,
  );

  const appsQuery = useQuery({
    queryKey: ['apps-discover', page, keyword],
    queryFn: () =>
      applicationApi.listApps({
        page,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
      }),
  });
  const scenesQuery = useQuery({
    queryKey: ['app-scenes', selectedApp?.id],
    queryFn: () => applicationApi.scenes(selectedApp?.id as number),
    enabled: Boolean(selectedApp?.id),
  });
  const runsQuery = useQuery({
    queryKey: ['app-runs', selectedApp?.id, runsPage],
    queryFn: () =>
      applicationApi.runs({
        applicationId: selectedApp?.id as number,
        page: runsPage,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
      }),
    enabled: Boolean(selectedApp?.id),
  });

  const apps = (appsQuery.data?.records ?? []) as ApplicationVO[];
  const scenes = (scenesQuery.data ?? []) as ApplicationSceneVO[];
  const runs = (runsQuery.data?.records ?? []) as ApplicationRunVO[];

  const search = (value: string) => {
    setSearchText(value);
    setKeyword(value.trim());
    setPage(PAGINATION.DEFAULT_PAGE);
  };

  const openApp = (app: ApplicationVO) => {
    setRunsPage(PAGINATION.DEFAULT_PAGE);
    setSelectedApp(app);
  };

  const startSceneChat = async (scene: ApplicationSceneVO) => {
    setBusySceneAction({ sceneId: scene.id, kind: 'chat' });
    try {
      const result = await applicationApi.createSceneChatSession(scene.id);
      if (!result?.sessionId) {
        throw new Error(intl.formatMessage({ id: 'apps.chatStartFailed' }));
      }
      history.push(ROUTES.CHAT_DETAIL(result.sessionId));
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'apps.chatStartFailed' }),
        ),
      );
    } finally {
      setBusySceneAction(null);
    }
  };

  const runScene = async (scene: ApplicationSceneVO) => {
    setBusySceneAction({ sceneId: scene.id, kind: 'run' });
    try {
      await applicationApi.createSceneRun(scene.id, {
        triggerType: APPLICATION_TRIGGER.MANUAL,
        runMode: RUN_MODE.READ_ONLY,
        input: {},
      });
      message.success(intl.formatMessage({ id: 'apps.runStarted' }));
      void queryClient.invalidateQueries({
        queryKey: ['app-runs', selectedApp?.id],
      });
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'apps.runFailed' })),
      );
    } finally {
      setBusySceneAction(null);
    }
  };

  const runAction = async (
    run: ApplicationRunVO,
    kind: 'cancel' | 'resume',
    action: () => Promise<unknown>,
    successKey: string,
  ) => {
    setBusyRunAction({ runId: run.id, kind });
    try {
      await action();
      message.success(intl.formatMessage({ id: successKey }));
      void queryClient.invalidateQueries({
        queryKey: ['app-runs', selectedApp?.id],
      });
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'apps.actionFailed' })),
      );
    } finally {
      setBusyRunAction(null);
    }
  };

  const renderApps = () => {
    if (appsQuery.isLoading) {
      return (
        <div className="loading-block">
          <Spin />
        </div>
      );
    }
    if (appsQuery.isError) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            appsQuery.error,
            intl.formatMessage({ id: 'apps.loadFailed' }),
          )}
          onRetry={() => void appsQuery.refetch()}
        />
      );
    }
    if (!apps.length) {
      return (
        <div className="empty-block">
          {intl.formatMessage({ id: 'apps.empty' })}
        </div>
      );
    }
    return (
      <>
        <div className="app-grid">
          {apps.map((app) => (
            <button
              type="button"
              className="app-card"
              key={app.id}
              onClick={() => openApp(app)}
            >
              <div className="app-card-icon">
                {app.icon || (app.name || app.appKey || 'A').slice(0, 1)}
              </div>
              <div className="app-card-main">
                <div className="app-card-head">
                  <strong>{app.name || app.nameKey || app.appKey}</strong>
                  <TagPill
                    tone={
                      app.appType === APPLICATION_TYPE.SYSTEM
                        ? 'purple'
                        : 'blue'
                    }
                  >
                    {intl.formatMessage({
                      id: applicationTypeLabelKey(app.appType),
                    })}
                  </TagPill>
                </div>
                <p>{app.description || app.descriptionKey || '-'}</p>
                <span className="faint cell-sub">
                  {app.appKey} /{' '}
                  {intl.formatMessage({ id: entryModeLabelKey(app.entryMode) })}
                </span>
              </div>
            </button>
          ))}
        </div>
        <BackendPagination
          page={page}
          pageSize={PAGINATION.COMPACT_PAGE_SIZE}
          total={appsQuery.data?.total ?? 0}
          onChange={(next) => setPage(next)}
        />
      </>
    );
  };

  const renderScenes = () => {
    if (selectedApp && scenesQuery.isError && !scenes.length) {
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
      <DataTable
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
            title: intl.formatMessage({ id: 'common.actions' }),
            width: 230,
            render: (_: unknown, record: ApplicationSceneVO) => {
              const chatBusy =
                busySceneAction?.sceneId === record.id &&
                busySceneAction.kind === 'chat';
              const runBusy =
                busySceneAction?.sceneId === record.id &&
                busySceneAction.kind === 'run';
              return (
                <div className="table-actions">
                  <Button
                    size="small"
                    icon={<MessageOutlined />}
                    loading={chatBusy}
                    disabled={Boolean(busySceneAction) && !chatBusy}
                    onClick={() => void startSceneChat(record)}
                  >
                    {intl.formatMessage({ id: 'apps.startChat' })}
                  </Button>
                  <Button
                    size="small"
                    icon={<PlayCircleOutlined />}
                    loading={runBusy}
                    disabled={Boolean(busySceneAction) && !runBusy}
                    onClick={() => void runScene(record)}
                  >
                    {intl.formatMessage({ id: 'apps.run' })}
                  </Button>
                </div>
              );
            },
          },
        ]}
      />
    );
  };

  const renderRuns = () => {
    if (selectedApp && runsQuery.isError && !runs.length) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            runsQuery.error,
            intl.formatMessage({ id: 'apps.loadFailed' }),
          )}
          onRetry={() => void runsQuery.refetch()}
        />
      );
    }
    return (
      <>
        <DataTable
          rowKey="id"
          loading={runsQuery.isLoading}
          dataSource={runs}
          locale={{ emptyText: intl.formatMessage({ id: 'apps.runsEmpty' }) }}
          columns={[
            {
              title: intl.formatMessage({ id: 'apps.id' }),
              dataIndex: 'id',
              width: 80,
            },
            {
              title: intl.formatMessage({ id: 'apps.triggerType' }),
              dataIndex: 'triggerType',
              width: 130,
              render: (value: string | undefined) => (
                <span>
                  {intl.formatMessage({ id: triggerTypeLabelKey(value) })}
                </span>
              ),
            },
            {
              title: intl.formatMessage({ id: 'apps.scene' }),
              dataIndex: 'sceneId',
              width: 160,
              render: (value: number) => {
                const scene = scenes.find((item) => item.id === value);
                return scene?.name || scene?.sceneKey || value || '-';
              },
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'status',
              width: 150,
              render: (value: string | undefined) => (
                <TagPill tone={(value && RUN_STATUS_TONES[value]) || 'default'}>
                  {intl.formatMessage({ id: runStatusLabelKey(value) })}
                </TagPill>
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.actions' }),
              width: 210,
              render: (_: unknown, record: ApplicationRunVO) => {
                const cancelBusy =
                  busyRunAction?.runId === record.id &&
                  busyRunAction.kind === 'cancel';
                const resumeBusy =
                  busyRunAction?.runId === record.id &&
                  busyRunAction.kind === 'resume';
                return (
                  <div className="table-actions">
                    {record.status &&
                    APPLICATION_RUN_CANCELLABLE.has(record.status) ? (
                      <Button
                        size="small"
                        danger
                        loading={cancelBusy}
                        disabled={Boolean(busyRunAction) && !cancelBusy}
                        onClick={() =>
                          void runAction(
                            record,
                            'cancel',
                            () => applicationApi.cancelRun(record.id),
                            'apps.runCancelled',
                          )
                        }
                      >
                        {intl.formatMessage({ id: 'apps.cancelRun' })}
                      </Button>
                    ) : null}
                    {record.status &&
                    APPLICATION_RUN_RESUMABLE.has(record.status) ? (
                      <Button
                        size="small"
                        loading={resumeBusy}
                        disabled={Boolean(busyRunAction) && !resumeBusy}
                        onClick={() =>
                          void runAction(
                            record,
                            'resume',
                            () => applicationApi.resumeRun(record.id),
                            'apps.runResumed',
                          )
                        }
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
          onChange={(next) => setRunsPage(next)}
        />
      </>
    );
  };

  return (
    <>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'apps.available' })}</span>
        <Input.Search
          size="small"
          allowClear
          style={{ width: 220 }}
          value={searchText}
          placeholder={intl.formatMessage({ id: 'common.search' })}
          onChange={(event) => {
            const value = event.target.value;
            setSearchText(value);
            if (!value) search('');
          }}
          onSearch={search}
        />
      </div>
      {renderApps()}

      <Drawer
        open={Boolean(selectedApp)}
        onClose={() => setSelectedApp(null)}
        size={860}
        title={selectedApp?.name || selectedApp?.nameKey || selectedApp?.appKey}
      >
        {selectedApp ? (
          <>
            <div className="color-card soft">
              <div className="obs-row">
                <span>{intl.formatMessage({ id: 'apps.appKey' })}</span>
                <strong>{selectedApp.appKey}</strong>
              </div>
              <div className="obs-row">
                <span>{intl.formatMessage({ id: 'apps.entryMode' })}</span>
                <strong>
                  {intl.formatMessage({
                    id: entryModeLabelKey(selectedApp.entryMode),
                  })}
                </strong>
              </div>
              <div className="obs-row">
                <span>{intl.formatMessage({ id: 'apps.entryUrl' })}</span>
                <strong>{selectedApp.entryUrl || '-'}</strong>
              </div>
              <div className="obs-row">
                <span>{intl.formatMessage({ id: 'common.description' })}</span>
                <strong>
                  {selectedApp.description || selectedApp.descriptionKey || '-'}
                </strong>
              </div>
            </div>

            <div className="section-title">
              {intl.formatMessage({ id: 'apps.scenes' })}
            </div>
            {renderScenes()}

            <div className="section-title">
              {intl.formatMessage({ id: 'apps.runs' })}
            </div>
            {renderRuns()}
          </>
        ) : null}
      </Drawer>
    </>
  );
}
