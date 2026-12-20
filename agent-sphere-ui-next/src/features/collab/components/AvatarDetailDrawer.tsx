import {
  DeleteOutlined,
  EditOutlined,
  ExperimentOutlined,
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
  Space,
  Switch,
  Tooltip,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import type { SystemDicEntry } from '@/services/agentSphere/dict';
import {
  imApi,
  type SuperAgentRecord,
  superAgentApi,
} from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import {
  AGENT_STATUS_LABEL_KEYS,
  AGENT_STATUS_TONES,
  AGENT_TYPE_LABEL_KEYS,
  AGENT_TYPE_TONES,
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
}: AvatarDetailDrawerProps) {
  const intl = useIntl();
  const t = (id: string) => intl.formatMessage({ id });
  const { message, modal } = AntApp.useApp();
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
    return <Drawer open={open} onClose={onClose} width={460} destroyOnHidden />;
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
      okButtonProps: { danger: true },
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

  return (
    <Drawer
      open={open}
      width={460}
      destroyOnHidden
      onClose={onClose}
      title={
        <div className="collab-detail-head-title">
          <CollabAvatar name={agent.name || ''} shape="square" size="md" />
          <div>
            <div className="collab-detail-head-name">
              {mode === 'view'
                ? agent.name || t('collab.untitledAvatar')
                : t('collab.editTitle')}
            </div>
            <div className="collab-detail-head-sub">
              {mode === 'view'
                ? t('collab.detailTitle')
                : t('collab.editSubtitle')}
            </div>
          </div>
        </div>
      }
    >
      {mode === 'view' ? (
        <div className="collab-detail-body">
          <div className="collab-detail-section">
            <div className="collab-detail-label">{t('collab.position')}</div>
            <span className="collab-role-tag">{positionLabel}</span>
          </div>

          <div className="collab-detail-section">
            <div className="collab-detail-label">{t('collab.description')}</div>
            <div className="collab-detail-value">
              {agent.description || t('collab.noDescription')}
            </div>
          </div>

          <div className="collab-detail-section">
            <div className="collab-detail-label">{t('collab.statusLabel')}</div>
            <Space wrap size={6}>
              <TagPill
                tone={
                  AGENT_TYPE_TONES[agent.agentType || SUPER_AGENT_TYPE.CLOUD] ||
                  'default'
                }
              >
                {t(
                  AGENT_TYPE_LABEL_KEYS[
                    agent.agentType || SUPER_AGENT_TYPE.CLOUD
                  ] || 'collab.agentType.unknown',
                )}
              </TagPill>
              <TagPill
                tone={AGENT_STATUS_TONES[agent.status || ''] || 'default'}
              >
                {t(
                  AGENT_STATUS_LABEL_KEYS[agent.status || ''] ||
                    'collab.agentStatus.unknown',
                )}
              </TagPill>
              {agent.publicVisible ? (
                <TagPill tone="teal">{t('collab.publicVisible')}</TagPill>
              ) : null}
            </Space>
          </div>

          {isLocal ? (
            <LocalAvatarPanel agent={agent} onUpdated={onUpdated} />
          ) : (
            <CloudAvatarPanel agent={agent} />
          )}

          <div className="collab-detail-section">
            <div className="collab-detail-label">
              {t('collab.publicVisible')}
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

          <div className="collab-detail-actions">
            <Button
              type="primary"
              icon={<MessageOutlined />}
              loading={startingChat}
              disabled={!active}
              onClick={() => void startChat()}
            >
              {t('collab.chatWithAgent')}
            </Button>
            <Button icon={<EditOutlined />} onClick={startEdit}>
              {t('common.edit')}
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
                onClick={() => void toggleStatus()}
              >
                {action === SUPER_AGENT_ACTION.PAUSE
                  ? t('collab.pause')
                  : t('collab.resume')}
              </Button>
            ) : null}
            {!isLocal ? (
              <Button
                icon={<ExperimentOutlined />}
                disabled={archived}
                onClick={startTraining}
              >
                {t('collab.training.entry')}
              </Button>
            ) : (
              <Tooltip title={t('collab.tasks.open')}>
                <Button
                  icon={<OrderedListOutlined />}
                  onClick={() => onOpenTasks(agent)}
                >
                  {t('collab.tasks.title')}
                </Button>
              </Tooltip>
            )}
            <Button
              danger
              icon={<DeleteOutlined />}
              disabled={archived}
              onClick={removeAgent}
            >
              {t('collab.delete')}
            </Button>
          </div>
        </div>
      ) : (
        <>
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
                { required: true, message: t('collab.avatarPositionRequired') },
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
            <Form.Item name="description" label={t('collab.avatarDescription')}>
              <Input.TextArea
                rows={4}
                maxLength={AVATAR_CREATE_LIMITS.descriptionMaxLength}
                showCount
                placeholder={t('collab.avatarDescriptionPlaceholder')}
              />
            </Form.Item>
          </Form>
          <div className="collab-field-hint">{t('collab.editHint')}</div>
          <div className="collab-detail-footer">
            <Button onClick={() => setMode('view')}>
              {t('common.cancel')}
            </Button>
            <Button
              type="primary"
              loading={editSubmitting}
              onClick={() => void saveEdit()}
            >
              {t('collab.saveEdit')}
            </Button>
          </div>
        </>
      )}
    </Drawer>
  );
}
