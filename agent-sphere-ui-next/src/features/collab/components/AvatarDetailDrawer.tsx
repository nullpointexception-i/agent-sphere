import {
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  ExperimentOutlined,
  HistoryOutlined,
  MessageOutlined,
  OrderedListOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Drawer,
  Form,
  Input,
  Select,
  Switch,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import type { SystemDicEntry } from '@/services/agentSphere/dict';
import {
  imApi,
  type SuperAgentRecord,
  superAgentApi,
} from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import {
  AGENT_STATUS_LABEL_KEYS,
  AVATAR_CREATE_LIMITS,
  SUPER_AGENT_ACTION,
  SUPER_AGENT_STATUS,
  SUPER_AGENT_TYPE,
} from '../constants';
import { agentActionForStatus } from '../model';
import { CloudAvatarPanel } from './CloudAvatarPanel';
import { CollabAvatar } from './CollabAvatar';
import { LocalAvatarPanel } from './LocalAvatarPanel';

interface AvatarDetailDrawerProps {
  open: boolean;
  agent: SuperAgentRecord | null;
  positions: SystemDicEntry[];
  onClose: () => void;
  onChanged: () => void;
  onUpdated: (agent: SuperAgentRecord) => void;
  onOpenChat: (conversationId: number) => void;
  onStartTraining: (agent: SuperAgentRecord) => void;
  onOpenTasks: (agent: SuperAgentRecord) => void;
  onOpenActivity: (agent: SuperAgentRecord) => void;
  variant?: 'drawer' | 'inline';
}

export function AvatarDetailDrawer({
  open,
  agent,
  positions,
  onClose,
  onChanged,
  onUpdated,
  onOpenChat,
  onStartTraining,
  onOpenTasks,
  onOpenActivity,
  variant = 'drawer',
}: AvatarDetailDrawerProps) {
  const intl = useIntl();
  const t = (id: string) => intl.formatMessage({ id });
  const { message, modal } = AntApp.useApp();
  const { permissions } = useAuth();
  const canViewActivity = hasPermission(
    permissions,
    PERMISSIONS.SUPER_AGENT_READ,
  );
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [editForm] = Form.useForm();
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [startingChat, setStartingChat] = useState(false);

  useEffect(() => {
    if (open) setMode('view');
  }, [open, agent?.id]);

  if (!agent) {
    if (variant === 'inline') {
      return <div className="collab-avatar-drawer-body is-inline" />;
    }
    return (
      <Drawer
        open={open}
        onClose={onClose}
        width="min(460px, 100vw)"
        destroyOnHidden
      />
    );
  }

  const isLocal = agent.agentType === SUPER_AGENT_TYPE.LOCAL;
  const archived = agent.status === SUPER_AGENT_STATUS.ARCHIVED;
  const active = agent.status === SUPER_AGENT_STATUS.ACTIVE;
  const positionLabel = agent.positionNameCn
    ? intl.locale === 'en-US'
      ? agent.positionNameEn || agent.positionNameCn
      : agent.positionNameCn
    : agent.positionCode || t('collab.positionUnset');

  const startEdit = () => {
    editForm.setFieldsValue({
      name: agent.name,
      positionCode: agent.positionCode,
      description: agent.description,
    });
    setMode('edit');
  };

  const saveEdit = async () => {
    let values: { name?: string; positionCode?: string; description?: string };
    try {
      values = await editForm.validateFields();
    } catch {
      return;
    }
    if (!values.name) return;
    setEditSubmitting(true);
    try {
      const updated = await superAgentApi.update(agent.id, {
        name: values.name.trim(),
        description: values.description?.trim() || undefined,
        positionCode: values.positionCode,
      });
      message.success(t('collab.saved'));
      onUpdated(updated);
      onChanged();
      setMode('view');
    } catch (error) {
      message.error(toErrorMessage(error, t('collab.saveFailed')));
    } finally {
      setEditSubmitting(false);
    }
  };

  const startChat = async () => {
    if (startingChat) return;
    if (!active) {
      message.warning(t('collab.chatPaused'));
      return;
    }
    setStartingChat(true);
    try {
      const conversation = await imApi.createAgentDm(agent.id);
      onClose();
      onOpenChat(Number(conversation.id));
    } catch (error) {
      message.error(toErrorMessage(error, t('collab.openChatFailed')));
    } finally {
      setStartingChat(false);
    }
  };

  const toggleVisibility = async (checked: boolean) => {
    if (visibilitySaving) return;
    setVisibilitySaving(true);
    try {
      const updated = await superAgentApi.setVisibility(agent.id, checked);
      onUpdated(updated);
      onChanged();
      message.success(checked ? t('collab.publicOn') : t('collab.publicOff'));
    } catch (error) {
      message.error(toErrorMessage(error, t('collab.saveFailed')));
    } finally {
      setVisibilitySaving(false);
    }
  };

  const toggleStatus = async () => {
    const action = agentActionForStatus(agent.status);
    if (!action || statusSaving) return;
    setStatusSaving(true);
    try {
      const updated =
        action === SUPER_AGENT_ACTION.PAUSE
          ? await superAgentApi.pause(agent.id)
          : await superAgentApi.resume(agent.id);
      onUpdated(updated);
      onChanged();
      message.success(t('collab.statusUpdated'));
    } catch (error) {
      message.error(toErrorMessage(error, t('collab.actionFailed')));
    } finally {
      setStatusSaving(false);
    }
  };

  const startTraining = () => {
    if (archived) {
      message.warning(t('collab.trainingArchived'));
      return;
    }
    if (isLocal) {
      return;
    }
    onClose();
    onStartTraining(agent);
  };

  const removeAgent = () => {
    modal.confirm({
      title: intl.formatMessage(
        { id: 'collab.deleteTitle' },
        { name: agent.name },
      ),
      content: t('collab.deleteContent'),
      okText: t('collab.delete'),
      cancelText: t('collab.keep'),
      onOk: async () => {
        try {
          await superAgentApi.archive(agent.id);
          message.success(t('collab.deleted'));
          onClose();
          onChanged();
        } catch (error) {
          message.error(toErrorMessage(error, t('collab.actionFailed')));
        }
      },
    });
  };

  const action = agentActionForStatus(agent.status);
  const statusLabel = t(
    AGENT_STATUS_LABEL_KEYS[agent.status || ''] || 'collab.agentStatus.unknown',
  );
  const statusDotClass =
    agent.status === SUPER_AGENT_STATUS.ACTIVE
      ? 'active'
      : agent.status === SUPER_AGENT_STATUS.PAUSED
        ? 'paused'
        : 'archived';

  const body = (
      <div
        className={`collab-avatar-drawer-body${variant === 'inline' ? ' is-inline' : ''}`}
      >
        <div className="collab-avatar-drawer-header">
          <CollabAvatar name={agent.name || ''} shape="square" size="lg" />
          <div className="collab-avatar-drawer-head-text">
            <div className="collab-avatar-drawer-name">
              {mode === 'view'
                ? agent.name || t('collab.untitledAvatar')
                : t('collab.editTitle')}
            </div>
            <div className="collab-avatar-drawer-sub">
              {mode === 'view'
                ? t('collab.detailTitle')
                : t('collab.editSubtitle')}
            </div>
          </div>
          <button
            type="button"
            className="collab-avatar-drawer-close"
            aria-label={t('common.close')}
            title={t('common.close')}
            onClick={onClose}
          >
            <CloseOutlined />
          </button>
        </div>

        {mode === 'view' ? (
          <>
            <div className="collab-avatar-drawer-scroll">
              <div className="collab-detail-section">
                <div className="collab-detail-label">
                  {t('collab.position')}
                </div>
                <span className="collab-role-tag">{positionLabel}</span>
              </div>

              <div className="collab-detail-section">
                <div className="collab-detail-label">
                  {t('collab.description')}
                </div>
                <div className="collab-detail-value">
                  {agent.description || t('collab.noDescription')}
                </div>
              </div>

              <div className="collab-detail-section">
                <div className="collab-detail-label">
                  {t('collab.statusLabel')}
                </div>
                <div className="collab-detail-status-row">
                  <span
                    className={`collab-detail-status-dot ${statusDotClass}`}
                  />
                  <span>{statusLabel}</span>
                </div>
              </div>

              {isLocal ? (
                <LocalAvatarPanel agent={agent} onUpdated={onUpdated} />
              ) : (
                <CloudAvatarPanel agent={agent} />
              )}

              <div className="collab-detail-section">
                <div className="collab-detail-label">
                  {t('collab.groupVisible')}
                </div>
                <div className="collab-detail-switch-row">
                  <Switch
                    checked={Boolean(agent.publicVisible)}
                    loading={visibilitySaving}
                    disabled={archived}
                    onChange={(checked) => void toggleVisibility(checked)}
                  />
                  <span className="collab-field-hint">
                    {t('collab.publicVisibleHint')}
                  </span>
                </div>
              </div>

              <div className="collab-detail-section">
                <div className="collab-detail-label">
                  {t('collab.createdAtLabel')}
                </div>
                <div className="collab-detail-value">
                  {agent.createdAt
                    ? dayjs(agent.createdAt).format('YYYY-MM-DD HH:mm')
                    : '-'}
                </div>
              </div>

              {!active ? (
                <div className="collab-detail-paused-hint">
                  {t('collab.chatPaused')}
                </div>
              ) : null}
            </div>

            <div className="collab-detail-footer-sticky">
              <Button
                type="primary"
                block
                icon={<MessageOutlined />}
                loading={startingChat}
                disabled={!active}
                className="collab-detail-primary"
                onClick={() => void startChat()}
              >
                {t('collab.startChat')}
              </Button>
              {!isLocal ? (
                <Button
                  block
                  icon={<ExperimentOutlined />}
                  disabled={archived}
                  className="collab-detail-secondary"
                  onClick={startTraining}
                >
                  {t('collab.training.mode')}
                </Button>
              ) : (
                <Button
                  block
                  icon={<OrderedListOutlined />}
                  className="collab-detail-secondary"
                  onClick={() => onOpenTasks(agent)}
                >
                  {t('collab.tasks.title')}
                </Button>
              )}
              {!isLocal && canViewActivity ? (
                <Button
                  block
                  icon={<HistoryOutlined />}
                  className="collab-detail-secondary"
                  onClick={() => {
                    onClose();
                    onOpenActivity(agent);
                  }}
                >
                  {t('collab.activity.entry')}
                </Button>
              ) : null}
              <div className="collab-detail-secondary-actions">
                <Button
                  icon={<EditOutlined />}
                  className="collab-detail-action collab-detail-action-edit"
                  onClick={startEdit}
                >
                  {t('collab.editProfile')}
                </Button>
                {action ? (
                  <Button
                    icon={
                      action === SUPER_AGENT_ACTION.PAUSE ? (
                        <PauseCircleOutlined />
                      ) : (
                        <PlayCircleOutlined />
                      )
                    }
                    loading={statusSaving}
                    className="collab-detail-action collab-detail-action-toggle"
                    onClick={() => void toggleStatus()}
                  >
                    {action === SUPER_AGENT_ACTION.PAUSE
                      ? t('collab.pauseAvatar')
                      : t('collab.resumeAvatar')}
                  </Button>
                ) : null}
                <Button
                  icon={<DeleteOutlined />}
                  disabled={archived}
                  className="collab-detail-action collab-detail-action-delete"
                  onClick={removeAgent}
                >
                  {t('collab.deleteAvatar')}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="collab-avatar-drawer-scroll collab-avatar-drawer-form">
              <Form form={editForm} layout="vertical">
                <Form.Item
                  name="name"
                  label={t('collab.avatarName')}
                  rules={[
                    {
                      required: true,
                      whitespace: true,
                      message: t('collab.fieldRequired'),
                    },
                  ]}
                >
                  <Input
                    maxLength={AVATAR_CREATE_LIMITS.nameMaxLength}
                    showCount
                    placeholder={t('collab.avatarNamePlaceholder')}
                  />
                </Form.Item>
                <Form.Item
                  name="positionCode"
                  label={t('collab.avatarPosition')}
                  rules={[
                    {
                      required: true,
                      message: t('collab.avatarPositionRequired'),
                    },
                  ]}
                >
                  <Select
                    placeholder={t('collab.avatarPositionPlaceholder')}
                    options={positions.map((item) => ({
                      value: item.code,
                      label:
                        (intl.locale === 'en-US' ? item.nameEn : item.nameCn) ||
                        item.code,
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="description"
                  label={t('collab.avatarDescription')}
                >
                  <Input.TextArea
                    rows={4}
                    maxLength={AVATAR_CREATE_LIMITS.descriptionMaxLength}
                    showCount
                    placeholder={t('collab.avatarDescriptionPlaceholder')}
                  />
                </Form.Item>
              </Form>
              <div className="collab-field-hint">{t('collab.editHint')}</div>
            </div>
            <div className="collab-detail-footer-sticky collab-detail-footer-row">
              <Button
                className="collab-detail-cancel"
                onClick={() => setMode('view')}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="primary"
                loading={editSubmitting}
                className="collab-detail-primary"
                onClick={() => void saveEdit()}
              >
                {t('collab.saveEdit')}
              </Button>
            </div>
          </>
        )}
      </div>
  );
  if (variant === 'inline') {
    return <div className="collab-avatar-drawer is-inline">{body}</div>;
  }
  return (
    <Drawer
      open={open}
      width="min(460px, 100vw)"
      closable={false}
      destroyOnHidden
      onClose={onClose}
      rootClassName="collab-avatar-drawer"
      styles={{ body: { padding: 0, overflow: 'hidden' } }}
    >
      {body}
    </Drawer>
  );
}
