import {
  ArrowLeftOutlined,
  MessageOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, Result, Spin } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { ROUTES } from '@/constants/routes';
import {
  APPLICATION_STATUS,
  SCENE_TYPE,
  SESSION_TYPE,
} from '@/constants/status';
import { SessionChat } from '@/features/chat/SessionChat';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { fetchApplicationByKey } from './lookup';
import { sceneTypeLabelKey, statusValueLabelKey } from './model';
import { applicationQueryKeys } from './queryKeys';
import type {
  ApplicationInstanceVO,
  ApplicationSceneSessionVO,
  ApplicationSceneVO,
} from './types';
import './apps.css';

export interface SceneChatContentProps {
  appKey: string;
  sceneId?: number;
  sessionId?: number;
  variant?: 'docked' | 'floating';
  onBack?: () => void;
  onOpenSession?: (sessionId: number) => void;
  onTitleChange?: (title: string) => void;
}

export function SceneChatContent({
  appKey,
  sceneId,
  sessionId,
  variant = 'docked',
  onBack,
  onOpenSession,
  onTitleChange,
}: SceneChatContentProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const querySessionId = sessionId ?? 0;
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [creating, setCreating] = useState(false);

  const appQuery = useQuery({
    queryKey: applicationQueryKeys.detail(tenantId, appKey),
    queryFn: () => fetchApplicationByKey(appKey),
    enabled: Boolean(appKey),
  });
  const app = appQuery.data ?? null;

  const sceneQuery = useQuery({
    queryKey: applicationQueryKeys.detailScene(tenantId, appKey, sceneId),
    queryFn: () => applicationApi.sceneDetail(sceneId as number),
    enabled: Boolean(sceneId),
  });
  const scene = (sceneQuery.data ?? null) as ApplicationSceneVO | null;
  const sceneValid = Boolean(
    app &&
      scene &&
      scene.applicationId === app.id &&
      scene.sceneType === SCENE_TYPE.CHAT &&
      scene.status === APPLICATION_STATUS.ACTIVE,
  );

  const instanceQuery = useQuery({
    queryKey: applicationQueryKeys.detailSceneInstance(
      tenantId,
      appKey,
      sceneId,
    ),
    queryFn: () => applicationApi.sceneInstance(sceneId as number),
    enabled: sceneValid,
  });
  const instance = (instanceQuery.data ?? null) as ApplicationInstanceVO | null;

  const sessionsQuery = useQuery({
    queryKey: applicationQueryKeys.sceneSessions(
      tenantId,
      sceneId,
      page,
      keyword,
    ),
    queryFn: () =>
      applicationApi.sceneSessions(sceneId as number, {
        page,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
      }),
    enabled: sceneValid,
  });
  const sessions = (sessionsQuery.data?.records ??
    []) as ApplicationSceneSessionVO[];

  const sceneName = scene?.name || scene?.nameKey || scene?.sceneKey || '';
  const onTitleChangeRef = useRef(onTitleChange);
  onTitleChangeRef.current = onTitleChange;
  useEffect(() => {
    if (sceneName) onTitleChangeRef.current?.(sceneName);
  }, [sceneName]);

  const lockedInstance = useMemo(() => {
    if (!instance?.instanceId) return undefined;
    return {
      id: Number(instance.instanceId),
      name: instance.instanceName || sceneName,
      modelRouteId: instance.modelRouteId ?? undefined,
    };
  }, [
    instance?.instanceId,
    instance?.instanceName,
    instance?.modelRouteId,
    sceneName,
  ]);

  const lockedRoute = useMemo(() => {
    if (!instance?.modelRouteId) return undefined;
    return {
      id: Number(instance.modelRouteId),
      modelName: instance.modelName || undefined,
      providerName: instance.providerName || undefined,
    };
  }, [instance?.modelRouteId, instance?.modelName, instance?.providerName]);

  const sessionPath = (nextSessionId: number) =>
    `${ROUTES.APP_SCENE_CHAT(appKey, sceneId as number)}?sessionId=${nextSessionId}`;

  const openSession = (nextSessionId: number) => {
    if (onOpenSession) {
      onOpenSession(nextSessionId);
      return;
    }
    history.push(sessionPath(nextSessionId));
  };

  const createChatSession = async () => {
    if (!sceneId) return;
    setCreating(true);
    try {
      const result = await applicationApi.createSceneChatSession(sceneId);
      if (!result?.sessionId) {
        throw new Error(intl.formatMessage({ id: 'apps.chatStartFailed' }));
      }
      await queryClient.invalidateQueries({
        queryKey: applicationQueryKeys.sceneSessions(tenantId, sceneId),
      });
      openSession(result.sessionId);
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'apps.chatStartFailed' }),
        ),
      );
    } finally {
      setCreating(false);
    }
  };

  const backToApp = () => {
    if (onBack) {
      onBack();
      return;
    }
    history.push(appKey ? ROUTES.APP_DETAIL(appKey) : ROUTES.APPS);
  };

  const containerClassName = `page-surface app-scene-workspace${variant === 'floating' ? ' is-floating' : ''}`;

  if (appQuery.isLoading || sceneQuery.isLoading) {
    return (
      <div className={containerClassName}>
        <div className="loading-block">
          <Spin />
        </div>
      </div>
    );
  }

  if (!sceneValid || !app || !scene) {
    return (
      <div className={containerClassName}>
        <Button icon={<ArrowLeftOutlined />} onClick={backToApp}>
          {intl.formatMessage({ id: 'apps.sceneChat.backToApp' })}
        </Button>
        <Result
          status="warning"
          title={intl.formatMessage({ id: 'apps.sceneChat.unavailable' })}
        />
      </div>
    );
  }

  const header = (
    <div className="app-scene-topbar">
      <Button icon={<ArrowLeftOutlined />} onClick={backToApp}>
        {intl.formatMessage({ id: 'apps.sceneChat.backToApp' })}
      </Button>
      <div className="app-scene-topbar-main">
        <h2>{sceneName}</h2>
        <div className="app-detail-meta">
          <span>{app.name || app.appKey}</span>
          <TagPill tone="teal">
            {intl.formatMessage({ id: sceneTypeLabelKey(scene.sceneType) })}
          </TagPill>
          <TagPill tone="green">
            {intl.formatMessage({ id: statusValueLabelKey(scene.status) })}
          </TagPill>
          {instance?.instanceName ? (
            <TagPill tone="blue">{instance.instanceName}</TagPill>
          ) : null}
        </div>
      </div>
      <div className="app-scene-topbar-actions">
        <Button
          type="primary"
          icon={<PlusOutlined />}
          loading={creating}
          onClick={() => void createChatSession()}
        >
          {intl.formatMessage({ id: 'apps.sceneChat.newSession' })}
        </Button>
      </div>
    </div>
  );

  const renderHistory = () => (
    <aside className="app-scene-history">
      <div className="app-scene-history-head">
        <strong>{intl.formatMessage({ id: 'apps.sceneChat.history' })}</strong>
        <Input.Search
          size="small"
          allowClear
          placeholder={intl.formatMessage({ id: 'common.search' })}
          onSearch={(value) => {
            setKeyword(value.trim());
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
      </div>
      <DataTable
        rowKey="id"
        loading={sessionsQuery.isLoading}
        dataSource={sessions}
        locale={{
          emptyText: intl.formatMessage({ id: 'apps.sceneChat.historyEmpty' }),
        }}
        columns={[
          {
            title: intl.formatMessage({ id: 'apps.sceneChat.session' }),
            dataIndex: 'title',
            render: (
              value: string | undefined,
              record: ApplicationSceneSessionVO,
            ) => (
              <button
                type="button"
                className={`app-scene-history-item${
                  querySessionId === record.id ? ' active' : ''
                }`}
                onClick={() => openSession(record.id)}
              >
                <span className="app-scene-history-title">
                  {value || `#${record.id}`}
                </span>
                <span className="app-scene-history-meta">
                  <TagPill
                    tone={
                      record.sessionType === SESSION_TYPE.TRAINING
                        ? 'purple'
                        : 'blue'
                    }
                  >
                    {intl.formatMessage({
                      id:
                        record.sessionType === SESSION_TYPE.TRAINING
                          ? 'apps.sceneChat.sessionType.training'
                          : 'apps.sceneChat.sessionType.chat',
                    })}
                  </TagPill>
                  <span className="faint">{record.updatedAt || '-'}</span>
                </span>
              </button>
            ),
          },
        ]}
      />
      <BackendPagination
        page={page}
        pageSize={PAGINATION.COMPACT_PAGE_SIZE}
        total={sessionsQuery.data?.total ?? 0}
        onChange={setPage}
      />
    </aside>
  );

  const renderChat = () => {
    if (!querySessionId) {
      return (
        <div className="app-scene-chat-empty">
          <MessageOutlined />
          <h3>{sceneName}</h3>
          <p>{scene.welcome || scene.description || app.description || ''}</p>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            loading={creating}
            onClick={() => void createChatSession()}
          >
            {intl.formatMessage({ id: 'apps.sceneChat.start' })}
          </Button>
        </div>
      );
    }
    if (instanceQuery.isLoading) {
      return (
        <div className="loading-block">
          <Spin />
        </div>
      );
    }
    if (instanceQuery.isError || !lockedInstance) {
      return (
        <Result
          status="warning"
          title={intl.formatMessage({ id: 'apps.sceneChat.instanceMissing' })}
          extra={
            <Button onClick={() => void instanceQuery.refetch()}>
              {intl.formatMessage({ id: 'common.retry' })}
            </Button>
          }
        />
      );
    }
    return (
      <SessionChat
        key={querySessionId}
        sessionId={querySessionId}
        embedded
        lockedInstance={lockedInstance}
        lockedRoute={lockedRoute}
      />
    );
  };

  return (
    <div className={containerClassName}>
      {header}
      <div className="app-scene-body">
        {renderHistory()}
        <main className="app-scene-chat-panel">{renderChat()}</main>
      </div>
    </div>
  );
}
