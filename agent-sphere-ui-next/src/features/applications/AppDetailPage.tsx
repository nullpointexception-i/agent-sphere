import {
  ArrowLeftOutlined,
  MessageOutlined,
  PlayCircleOutlined,
  QuestionCircleOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button, Drawer, Spin } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { ROUTES } from '@/constants/routes';
import {
  APPLICATION_RUN_CANCELLABLE,
  APPLICATION_RUN_RESUMABLE,
  APPLICATION_RUN_STATUS,
  APPLICATION_STATUS,
  APPLICATION_TRIGGER,
  APPLICATION_TYPE,
  ENTITY_CONVERSATION_PURPOSE,
  ENTITY_TYPE,
  RUN_MODE,
  SCENE_TYPE,
  SYSTEM_PROJECTS_APP_KEY,
} from '@/constants/status';
import { ProjectWorkspace } from '@/features/projects/ProjectWorkspace';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { imApi } from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import { AppIcon } from './components/AppIcon';
import { ExternalAppHost } from './components/ExternalAppHost';
import { SchemaRenderer } from './components/SchemaRenderer';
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

interface AppDetailPageProps {
  appKey?: string;
  appId?: number;
  sceneKey?: string;
  sceneId?: number;
  projectId?: number;
  requirementId?: number;
  hideRuns?: boolean;
  variant?: 'page' | 'floating';
  onTitleChange?: (title: string) => void;
}

export function AppDetailPage(props: AppDetailPageProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const { message } = AntApp.useApp();
  const [selectedScene, setSelectedScene] = useState<ApplicationSceneVO | null>(
    null,
  );
  const [busySceneId, setBusySceneId] = useState<number | null>(null);
  const [busyRun, setBusyRun] = useState<{
    id: number;
    kind: 'cancel' | 'resume';
  } | null>(null);
  const [runsPage, setRunsPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const deepLinkHandledRef = useRef(false);
  const onTitleChangeRef = useRef(props.onTitleChange);
  onTitleChangeRef.current = props.onTitleChange;

  const appQuery = useQuery({
    queryKey: applicationQueryKeys.detail(tenantId, props.appKey, props.appId),
    queryFn: async (): Promise<ApplicationVO | null> => {
      if (props.appId) return applicationApi.detail(props.appId);
      const key = props.appKey || '';
      if (!key) return null;
      const page = await applicationApi.listApps({
        page: PAGINATION.DEFAULT_PAGE,
        pageSize: PAGINATION.SELECTOR_LIMIT,
        keyword: key,
      });
      const records = (page?.records ?? []) as ApplicationVO[];
      return records.find((item) => item.appKey === key) ?? null;
    },
    enabled: Boolean(props.appKey || props.appId),
  });
  const app = appQuery.data;

  const appTitle = app?.name || app?.nameKey || app?.appKey || '';
  useEffect(() => {
    if (appTitle) onTitleChangeRef.current?.(appTitle);
  }, [appTitle]);

  const scenesQuery = useQuery({
    queryKey: applicationQueryKeys.detailScenes(tenantId, app?.id),
    queryFn: () => applicationApi.scenes(app?.id as number),
    enabled: Boolean(app?.id),
  });
  const scenes = (scenesQuery.data ?? []) as ApplicationSceneVO[];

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

  const pageSceneSchema = useMemo(() => {
    if (!selectedScene?.config) return null;
    try {
      const parsed = JSON.parse(selectedScene.config);
      return parsed?.schema || parsed;
    } catch {
      return null;
    }
  }, [selectedScene]);

  const openQaScene = async (scene: ApplicationSceneVO) => {
    try {
      const conversation = await imApi.ensureEntityConversation({
        bizType: ENTITY_TYPE.APPLICATION_SCENE,
        bizId: scene.id,
        bizPurpose: ENTITY_CONVERSATION_PURPOSE.CHAT,
      });
      if (conversation?.id) {
        history.push(ROUTES.COLLAB_DETAIL(Number(conversation.id)));
      }
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'apps.qaOpenFailed' })),
      );
    }
  };

  const triggerSceneRun = async (scene: ApplicationSceneVO) => {
    if (!app) return;
    setBusySceneId(scene.id);
    try {
      await applicationApi.createSceneRun(scene.id, {
        triggerType: APPLICATION_TRIGGER.MANUAL,
        runMode: RUN_MODE.READ_ONLY,
        input: {},
      });
      message.success(intl.formatMessage({ id: 'apps.runStarted' }));
      setRunsPage(PAGINATION.DEFAULT_PAGE);
      void queryClient.invalidateQueries({
        queryKey: applicationQueryKeys.detailRuns(tenantId, app.id),
      });
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'apps.runFailed' })),
      );
    } finally {
      setBusySceneId(null);
    }
  };

  const runSceneAction = async (scene: ApplicationSceneVO) => {
    if (!app) return;
    if (scene.sceneType === SCENE_TYPE.CHAT) {
      setBusySceneId(scene.id);
      try {
        const result = await applicationApi.createSceneChatSession(scene.id);
        if (result?.sessionId) {
          history.push(
            `${ROUTES.APP_SCENE_CHAT(app.appKey, scene.id)}?sessionId=${result.sessionId}`,
          );
        } else {
          throw new Error(intl.formatMessage({ id: 'apps.chatStartFailed' }));
        }
      } catch (error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'apps.chatStartFailed' }),
          ),
        );
      } finally {
        setBusySceneId(null);
      }
      return;
    }
    if (scene.sceneType === SCENE_TYPE.QA) {
      await openQaScene(scene);
      return;
    }
    if (scene.sceneType === SCENE_TYPE.PAGE) {
      setSelectedScene(scene);
      return;
    }
    if (
      scene.sceneType === SCENE_TYPE.PERIODIC ||
      scene.sceneType === SCENE_TYPE.ACTION
    ) {
      await triggerSceneRun(scene);
    }
  };

  useEffect(() => {
    if (deepLinkHandledRef.current || !scenes.length) return;
    const targetSceneId = props.sceneId;
    const targetSceneKey = props.sceneKey;
    if (!targetSceneId && !targetSceneKey) return;
    const target = scenes.find((scene) =>
      targetSceneId
        ? scene.id === targetSceneId
        : scene.sceneKey === targetSceneKey,
    );
    deepLinkHandledRef.current = true;
    if (!target) return;
    if (target.sceneType === SCENE_TYPE.QA) {
      void openQaScene(target);
    } else if (target.sceneType === SCENE_TYPE.PAGE) {
      setSelectedScene(target);
    } else if (
      target.sceneType === SCENE_TYPE.CHAT ||
      target.sceneType === SCENE_TYPE.PERIODIC ||
      target.sceneType === SCENE_TYPE.ACTION
    ) {
      void runSceneAction(target);
    }
  }, [scenes, props.sceneId, props.sceneKey]);

  const pageClassName = `page-surface app-detail-page${props.variant === 'floating' ? ' is-floating' : ''}${props.hideRuns ? ' hides-runs' : ''}`;

  if (appQuery.isLoading) {
    return (
      <div className={pageClassName}>
        <div className="loading-block">
          <Spin />
        </div>
      </div>
    );
  }
  if (appQuery.isError || !app) {
    return (
      <div className={pageClassName}>
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={() => history.push(ROUTES.APPS)}
        >
          {intl.formatMessage({ id: 'apps.backToApps' })}
        </Button>
        <div className="empty-block">
          {intl.formatMessage({ id: 'apps.notFound' })}
        </div>
      </div>
    );
  }

  if (app.appKey === SYSTEM_PROJECTS_APP_KEY) {
    return (
      <ProjectWorkspace
        initialProjectId={props.projectId}
        initialRequirementId={props.requirementId}
        onBack={
          props.variant === 'floating'
            ? undefined
            : () => history.push(ROUTES.APPS)
        }
      />
    );
  }

  if (app.appType === APPLICATION_TYPE.EXTERNAL) {
    return <ExternalAppHost app={app} />;
  }

  const sceneActionLabel = (scene: ApplicationSceneVO): string => {
    if (scene.sceneType === SCENE_TYPE.CHAT) {
      return intl.formatMessage({ id: 'apps.startChat' });
    }
    if (scene.sceneType === SCENE_TYPE.QA) {
      return intl.formatMessage({ id: 'apps.ask' });
    }
    if (scene.sceneType === SCENE_TYPE.PAGE) {
      return intl.formatMessage({ id: 'apps.openPage' });
    }
    if (
      scene.sceneType === SCENE_TYPE.PERIODIC ||
      scene.sceneType === SCENE_TYPE.ACTION
    ) {
      return intl.formatMessage({ id: 'apps.run' });
    }
    return '';
  };

  const sceneActionIcon = (scene: ApplicationSceneVO) => {
    if (scene.sceneType === SCENE_TYPE.CHAT) return <MessageOutlined />;
    if (scene.sceneType === SCENE_TYPE.QA) return <QuestionCircleOutlined />;
    if (scene.sceneType === SCENE_TYPE.PAGE) return <ThunderboltOutlined />;
    return <PlayCircleOutlined />;
  };

  const runAction = async (
    record: ApplicationRunVO,
    kind: 'cancel' | 'resume',
  ) => {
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

  return (
    <div className={pageClassName}>
      <div className="app-detail-head">
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={() => history.push(ROUTES.APPS)}
        >
          {intl.formatMessage({ id: 'apps.backToApps' })}
        </Button>
        <div className="app-detail-title">
          <AppIcon
            icon={app.icon}
            name={app.name || app.appKey || 'A'}
            className="app-card-icon app-detail-icon"
          />
          <div>
            <h2>{app.name || app.nameKey || app.appKey}</h2>
            <div className="app-detail-meta">
              {app.appType !== APPLICATION_TYPE.SYSTEM ? (
                <span>{app.appKey}</span>
              ) : null}
              <TagPill
                tone={
                  app.appType === APPLICATION_TYPE.SYSTEM ? 'purple' : 'blue'
                }
              >
                {intl.formatMessage({
                  id: applicationTypeLabelKey(app.appType),
                })}
              </TagPill>
              <ResourceScopeBadge scope={app.ownerScope} />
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
          </div>
        </div>
      </div>

      <p className="app-detail-desc">
        {app.description || app.descriptionKey || '-'}
      </p>
      <div className="app-detail-info">
        <span>
          {intl.formatMessage({ id: 'apps.entryMode' })}
          {' · '}
          {intl.formatMessage({ id: entryModeLabelKey(app.entryMode) })}
        </span>
        {app.memberCount != null ? (
          <span>
            {intl.formatMessage(
              { id: 'apps.memberCount' },
              { count: app.memberCount },
            )}
          </span>
        ) : null}
        {app.sceneCount != null ? (
          <span>
            {intl.formatMessage(
              { id: 'apps.sceneCount' },
              { count: app.sceneCount },
            )}
          </span>
        ) : null}
      </div>

      <div className="section-title">
        <span>{intl.formatMessage({ id: 'apps.scenes' })}</span>
      </div>
      {scenesQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : scenes.length === 0 ? (
        <div className="empty-block">
          {intl.formatMessage({ id: 'apps.scenesEmpty' })}
        </div>
      ) : (
        <div className="app-scene-grid">
          {scenes.map((scene) => {
            const actionLabel = sceneActionLabel(scene);
            const busy = busySceneId === scene.id;
            return (
              <div className="app-scene-card" key={scene.id}>
                <div className="app-scene-card-head">
                  <strong>
                    {scene.name || scene.nameKey || scene.sceneKey}
                  </strong>
                  <TagPill tone="teal">
                    {intl.formatMessage({
                      id: sceneTypeLabelKey(scene.sceneType),
                    })}
                  </TagPill>
                </div>
                <p>
                  {scene.description || scene.descriptionKey || scene.sceneKey}
                </p>
                {scene.welcome ? (
                  <div className="app-scene-welcome">{scene.welcome}</div>
                ) : null}
                {actionLabel ? (
                  <div className="app-scene-actions">
                    <Button
                      type="primary"
                      icon={sceneActionIcon(scene)}
                      loading={busy}
                      disabled={busySceneId !== null && !busy}
                      onClick={() => void runSceneAction(scene)}
                    >
                      {actionLabel}
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {!props.hideRuns ? (
        <>
          <div className="section-title">
            <span>{intl.formatMessage({ id: 'apps.runs' })}</span>
          </div>
          <DataTable
            rowKey="id"
            loading={runsQuery.isLoading}
            dataSource={runs}
            locale={{
              emptyText: intl.formatMessage({ id: 'apps.runsEmpty' }),
            }}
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
                  <TagPill
                    tone={(value && RUN_STATUS_TONES[value]) || 'default'}
                  >
                    {intl.formatMessage({ id: runStatusLabelKey(value) })}
                  </TagPill>
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.actions' }),
                width: 200,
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
        </>
      ) : null}

      <Drawer
        open={Boolean(selectedScene)}
        width={900}
        rootClassName="app-detail-drawer"
        title={
          selectedScene?.name ||
          selectedScene?.nameKey ||
          app.name ||
          app.appKey
        }
        onClose={() => setSelectedScene(null)}
        destroyOnHidden
      >
        {selectedScene?.welcome ? (
          <p className="app-scene-welcome">{selectedScene.welcome}</p>
        ) : null}
        <SchemaRenderer schema={pageSceneSchema} />
        {selectedScene ? (
          <Button
            style={{ marginTop: 16 }}
            icon={<QuestionCircleOutlined />}
            onClick={() => void openQaScene(selectedScene)}
          >
            {intl.formatMessage({ id: 'apps.askAboutPage' })}
          </Button>
        ) : null}
      </Drawer>
    </div>
  );
}
