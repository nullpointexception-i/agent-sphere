import {
  BulbOutlined,
  MessageOutlined,
  ReloadOutlined,
  RobotOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { history, useIntl } from '@umijs/max';
import {
  App as AntApp,
  Avatar,
  Badge,
  Button,
  Drawer,
  Empty,
  Input,
  List,
  Space,
  Spin,
  Switch,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { ASSISTANT_TAB, PROJECT_WORKSPACE_LIMITS } from '@/constants/project';
import { ROUTES } from '@/constants/routes';
import {
  type ProjectAssistantAvatarVO,
  type ProjectAssistantInboxVO,
  type ProjectAssistantSettingsVO,
  type ProjectBaselineVO,
  type ProjectContextEventVO,
  projectAssistantApi,
} from '@/services/agentSphere/project';

interface ProjectAssistantDrawerProps {
  open: boolean;
  projectId?: number;
  projectName?: string;
  initialTab?: string;
  onClose: () => void;
}

export function ProjectAssistantDrawer({
  open,
  projectId,
  projectName,
  initialTab,
  onClose,
}: ProjectAssistantDrawerProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const t = (id: string) => intl.formatMessage({ id });
  const [activeTab, setActiveTab] = useState(initialTab || ASSISTANT_TAB.CHAT);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState(false);
  const [baseline, setBaseline] = useState<ProjectBaselineVO | null>(null);
  const [contextEvents, setContextEvents] = useState<ProjectContextEventVO[]>(
    [],
  );
  const [baselineLoading, setBaselineLoading] = useState(false);
  const [settings, setSettings] = useState<ProjectAssistantSettingsVO | null>(
    null,
  );
  const [inbox, setInbox] = useState<ProjectAssistantInboxVO[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [avatars, setAvatars] = useState<ProjectAssistantAvatarVO[]>([]);
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    if (open && initialTab) setActiveTab(initialTab);
  }, [open, initialTab]);

  const loadSession = useCallback(async () => {
    if (!projectId) return;
    setSessionLoading(true);
    setSessionError(false);
    try {
      const session = await projectAssistantApi.session(projectId);
      setSessionId(session.sessionId);
    } catch {
      setSessionError(true);
      message.error(t('projects.assistant.sessionFailed'));
    } finally {
      setSessionLoading(false);
    }
  }, [projectId, message, intl]);

  const loadBaseline = useCallback(async () => {
    if (!projectId) return;
    setBaselineLoading(true);
    try {
      const [status, events] = await Promise.all([
        projectAssistantApi.baseline(projectId),
        projectAssistantApi.context(
          projectId,
          PROJECT_WORKSPACE_LIMITS.CONTEXT_LIMIT,
        ),
      ]);
      setBaseline(status);
      setContextEvents(events || []);
    } catch {
      message.error(t('projects.assistant.loadFailed'));
    } finally {
      setBaselineLoading(false);
    }
  }, [projectId, message, intl]);

  const loadInbox = useCallback(async () => {
    setInboxLoading(true);
    try {
      setInbox(await projectAssistantApi.inbox());
    } catch {
      setInbox([]);
    } finally {
      setInboxLoading(false);
    }
  }, []);

  const loadAvatars = useCallback(async () => {
    if (!projectId) return;
    try {
      setAvatars(await projectAssistantApi.avatars(projectId));
    } catch {
      setAvatars([]);
    }
  }, [projectId]);

  const loadSettings = useCallback(async () => {
    if (!projectId) return;
    try {
      setSettings(await projectAssistantApi.settings(projectId));
    } catch {
      setSettings(null);
    }
  }, [projectId]);

  useEffect(() => {
    if (!open || !projectId) return;
    setSessionId(null);
    void loadBaseline();
    void loadInbox();
    void loadAvatars();
    void loadSettings();
    if (activeTab === ASSISTANT_TAB.CHAT) {
      void loadSession();
    }
  }, [
    open,
    projectId,
    activeTab,
    loadSession,
    loadBaseline,
    loadInbox,
    loadAvatars,
    loadSettings,
  ]);

  const analyze = async () => {
    if (!projectId) return;
    setAnalyzing(true);
    try {
      await projectAssistantApi.analyzeBaseline(projectId);
      message.success(t('projects.assistant.analyzeStarted'));
      window.setTimeout(() => {
        void loadBaseline();
      }, PROJECT_WORKSPACE_LIMITS.BASELINE_REFRESH_DELAY_MS);
    } catch {
      message.error(t('projects.assistant.loadFailed'));
    } finally {
      setAnalyzing(false);
    }
  };

  const toggleAutoAnalyze = async (checked: boolean) => {
    if (!projectId) return;
    try {
      await projectAssistantApi.updateSettings(projectId, checked);
      setSettings((previous) => ({
        ...previous,
        projectId,
        autoAnalyze: checked,
      }));
      window.setTimeout(() => {
        void loadBaseline();
      }, PROJECT_WORKSPACE_LIMITS.SETTINGS_REFRESH_DELAY_MS);
    } catch {
      message.error(t('projects.assistant.settingsFailed'));
    }
  };

  const submitAnswer = async (item: ProjectAssistantInboxVO) => {
    if (!answerText.trim()) return;
    try {
      await projectAssistantApi.answer(item.clarificationId, answerText.trim());
      message.success(t('projects.assistant.answered'));
      setAnsweringId(null);
      setAnswerText('');
      void loadInbox();
    } catch {
      message.error(t('projects.assistant.answerFailed'));
    }
  };

  const panelStyle = {
    height: 'calc(100vh - 170px)',
    overflow: 'auto',
    padding: 16,
    boxSizing: 'border-box' as const,
  };

  const chatTab = (
    <div
      style={{
        height: 'calc(100vh - 160px)',
        minHeight: 320,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: 24,
      }}
    >
      {sessionLoading ? (
        <Spin />
      ) : !sessionId ? (
        <Empty
          description={
            sessionError
              ? t('projects.assistant.sessionFailed')
              : t('projects.loading')
          }
        >
          <Button icon={<ReloadOutlined />} onClick={() => void loadSession()}>
            {t('projects.assistant.refresh')}
          </Button>
        </Empty>
      ) : (
        <>
          <Typography.Paragraph
            type="secondary"
            style={{ textAlign: 'center' }}
          >
            {t('projects.assistant.chatHint')}
          </Typography.Paragraph>
          <Button
            type="primary"
            icon={<MessageOutlined />}
            onClick={() => history.push(ROUTES.CHAT_DETAIL(sessionId))}
          >
            {t('projects.assistant.openChat')}
          </Button>
        </>
      )}
    </div>
  );

  const baselineTab = (
    <div style={panelStyle}>
      <Space
        style={{
          marginBottom: 12,
          width: '100%',
          justifyContent: 'space-between',
        }}
      >
        <Space>
          <Button
            type="primary"
            icon={<BulbOutlined />}
            loading={analyzing}
            onClick={() => void analyze()}
          >
            {analyzing
              ? t('projects.assistant.analyzing')
              : t('projects.assistant.analyze')}
          </Button>
          <Button icon={<ReloadOutlined />} onClick={() => void loadBaseline()}>
            {t('projects.assistant.refresh')}
          </Button>
        </Space>
        <Space>
          <span>{t('projects.assistant.autoAnalyze')}</span>
          <Switch
            checked={Boolean(settings?.autoAnalyze)}
            onChange={(checked) => void toggleAutoAnalyze(checked)}
          />
        </Space>
      </Space>
      <Typography.Paragraph type="secondary" style={{ marginTop: -4 }}>
        {t('projects.assistant.autoAnalyzeHint')}
      </Typography.Paragraph>
      <Spin spinning={baselineLoading}>
        <Space size={8} wrap style={{ marginBottom: 12 }}>
          <Tag color={baseline?.autoAnalyze ? 'green' : 'default'}>
            {baseline?.autoAnalyze
              ? t('projects.assistant.baseline.on')
              : t('projects.assistant.baseline.off')}
          </Tag>
          <Tag>
            {t('projects.assistant.baseline.pending')}:{' '}
            {baseline?.pendingEvents ?? 0}
          </Tag>
          <Tag color={baseline?.runningBatches ? 'processing' : 'default'}>
            {t('projects.assistant.baseline.running')}:{' '}
            {baseline?.runningBatches ?? 0}
          </Tag>
          {baseline?.lastBatchStatus ? (
            <Tag>
              {t('projects.assistant.baseline.last')}:{' '}
              {baseline.lastBatchStatus}
            </Tag>
          ) : null}
          {baseline?.lastBatchAt ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {baseline.lastBatchAt}
            </Typography.Text>
          ) : null}
        </Space>
        {baseline?.lastBatchError ? (
          <Typography.Paragraph type="danger" style={{ fontSize: 12 }}>
            {baseline.lastBatchError}
          </Typography.Paragraph>
        ) : null}
        {contextEvents.length === 0 ? (
          <Empty description={t('projects.assistant.noContext')} />
        ) : (
          <List
            dataSource={contextEvents}
            renderItem={(item) => (
              <List.Item>
                <List.Item.Meta
                  title={
                    <Space wrap>
                      <Tag>{item.eventType}</Tag>
                      {item.requirementId ? (
                        <Typography.Text type="secondary">
                          #{item.requirementId}
                        </Typography.Text>
                      ) : null}
                      {item.createdAt ? (
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          {item.createdAt}
                        </Typography.Text>
                      ) : null}
                    </Space>
                  }
                  description={
                    <div style={{ whiteSpace: 'pre-wrap' }}>{item.summary}</div>
                  }
                />
              </List.Item>
            )}
          />
        )}
      </Spin>
    </div>
  );

  const inboxTab = (
    <div style={panelStyle}>
      <Button
        icon={<ReloadOutlined />}
        style={{ marginBottom: 12 }}
        onClick={() => void loadInbox()}
      >
        {t('projects.assistant.refresh')}
      </Button>
      <Spin spinning={inboxLoading}>
        {inbox.length === 0 ? (
          <Empty description={t('projects.assistant.noInbox')} />
        ) : (
          <List
            dataSource={inbox}
            renderItem={(item) => (
              <List.Item>
                <List.Item.Meta
                  title={
                    <Space wrap>
                      <Tag color="processing">{item.projectName}</Tag>
                      <span>{item.title}</span>
                      {item.expiresAt ? (
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          {t('projects.assistant.expiresAt')}: {item.expiresAt}
                        </Typography.Text>
                      ) : null}
                    </Space>
                  }
                  description={
                    <div>
                      {item.description ? <div>{item.description}</div> : null}
                      {item.requesterName ? (
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          {t('projects.assistant.requester')}:{' '}
                          {item.requesterName}
                        </Typography.Text>
                      ) : null}
                      {answeringId === item.clarificationId ? (
                        <Space.Compact style={{ width: '100%', marginTop: 8 }}>
                          <Input
                            value={answerText}
                            placeholder={t(
                              'projects.assistant.answerPlaceholder',
                            )}
                            onChange={(event) =>
                              setAnswerText(event.target.value)
                            }
                            onPressEnter={() => void submitAnswer(item)}
                          />
                          <Button
                            type="primary"
                            onClick={() => void submitAnswer(item)}
                          >
                            {t('projects.assistant.answer')}
                          </Button>
                        </Space.Compact>
                      ) : (
                        <Button
                          type="link"
                          style={{ paddingLeft: 0 }}
                          onClick={() => {
                            setAnsweringId(item.clarificationId);
                            setAnswerText('');
                          }}
                        >
                          {t('projects.assistant.answer')}
                        </Button>
                      )}
                    </div>
                  }
                />
              </List.Item>
            )}
          />
        )}
      </Spin>
    </div>
  );

  const avatarTab = (
    <div style={panelStyle}>
      {avatars.length === 0 ? (
        <Empty description={t('projects.assistant.noAvatars')} />
      ) : (
        <List
          dataSource={avatars}
          renderItem={(item) => (
            <List.Item>
              <List.Item.Meta
                avatar={<Avatar icon={<TeamOutlined />} />}
                title={
                  <Space wrap>
                    <span>{item.name}</span>
                    {item.ownedByRequester ? (
                      <Tag color="green">{t('projects.assistant.owned')}</Tag>
                    ) : (
                      <Tag>{t('projects.assistant.public')}</Tag>
                    )}
                  </Space>
                }
                description={
                  <Typography.Text type="secondary">
                    {item.ownerName || item.ownerUserId} · {item.status}
                  </Typography.Text>
                }
              />
            </List.Item>
          )}
        />
      )}
    </div>
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={900}
      destroyOnHidden
      rootClassName="project-assistant-drawer"
      title={
        <Space>
          <RobotOutlined />
          <span>{t('projects.assistant.title')}</span>
          {projectName ? <Tag>{projectName}</Tag> : null}
          {inbox.length > 0 ? <Badge count={inbox.length} /> : null}
        </Space>
      }
      styles={{ body: { padding: 0, overflow: 'hidden' } }}
    >
      <Tabs
        activeKey={activeTab}
        onChange={(key) => {
          setActiveTab(key);
          if (key === ASSISTANT_TAB.CHAT && !sessionId && !sessionLoading) {
            void loadSession();
          }
        }}
        tabBarStyle={{ margin: 0, padding: '0 16px' }}
        items={[
          {
            key: ASSISTANT_TAB.CHAT,
            label: t('projects.assistant.chat'),
            children: chatTab,
          },
          {
            key: ASSISTANT_TAB.BASELINE,
            label: t('projects.assistant.baseline'),
            children: baselineTab,
          },
          {
            key: ASSISTANT_TAB.INBOX,
            label: (
              <Badge count={inbox.length} size="small" offset={[8, -2]}>
                {t('projects.assistant.inbox')}
              </Badge>
            ),
            children: inboxTab,
          },
          {
            key: ASSISTANT_TAB.AVATARS,
            label: t('projects.assistant.avatars'),
            children: avatarTab,
          },
        ]}
      />
    </Drawer>
  );
}
