import {
  CloseOutlined,
  MinusOutlined,
  MoreOutlined,
  SearchOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Checkbox,
  Dropdown,
  Input,
  type MenuProps,
  Modal,
  Select,
  Switch,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import { imApi, superAgentApi, workspaceApi } from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import {
  COLLAB_QUERY_KEYS,
  GROUP_PURPOSE_MAX_LENGTH,
  GROUP_REMARK_MAX_LENGTH,
  GROUP_TITLE_MAX_LENGTH,
  IM_GATE_TRIGGER,
  IM_PARTICIPANT_ROLE,
  IM_SENDER_TYPE,
  SUPER_AGENT_STATUS,
} from '../constants';
import {
  conversationTitle,
  type ImConversationSetting,
  type ImConversationSummary,
  type ImGateConfig,
  type ImParticipant,
} from '../model';
import { CollabAvatar } from './CollabAvatar';
import { ContactMultiPicker } from './ContactMultiPicker';
import { GroupRouterHistorySection } from './GroupRouterHistorySection';

interface GroupSettingsPanelProps {
  conversationId: number;
  conversation?: ImConversationSummary | null;
  currentUserId?: number;
  onClose: () => void;
  onRefresh: () => Promise<void> | void;
}

type SettingSaveKey = 'muted' | 'pinned' | 'remark';

const EMPTY_PARTICIPANTS: ImParticipant[] = [];

function memberRoleLabelId(member: ImParticipant): string {
  if (member.role === IM_PARTICIPANT_ROLE.OWNER) return 'collab.roleOwner';
  if (member.role === IM_PARTICIPANT_ROLE.ADMIN) return 'collab.roleAdmin';
  if (member.participantType === IM_SENDER_TYPE.AGENT)
    return 'collab.agentSender';
  return 'collab.roleMember';
}

export function GroupSettingsPanel({
  conversationId,
  conversation,
  currentUserId,
  onClose,
  onRefresh,
}: GroupSettingsPanelProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [groupName, setGroupName] = useState(conversation?.title || '');
  const [announcement, setAnnouncement] = useState(conversation?.purpose || '');
  const [remarkValue, setRemarkValue] = useState(conversation?.remark || '');
  const [memberKeyword, setMemberKeyword] = useState('');
  const [gateTrigger, setGateTrigger] = useState<string>(
    IM_GATE_TRIGGER.MENTION,
  );
  const [gateStrict, setGateStrict] = useState(false);
  const [allowMemberInvite, setAllowMemberInvite] = useState(
    conversation?.allowMemberInvite !== false,
  );
  const [savingMeta, setSavingMeta] = useState(false);
  const [savingSettingKey, setSavingSettingKey] =
    useState<SettingSaveKey | null>(null);
  const [savingGateKey, setSavingGateKey] = useState<
    'trigger' | 'strict' | null
  >(null);
  const [savingInvite, setSavingInvite] = useState(false);
  const [memberActionBusy, setMemberActionBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addSelected, setAddSelected] = useState<number[]>([]);
  const [addAvatarIds, setAddAvatarIds] = useState<number[]>([]);
  const [addingMembers, setAddingMembers] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeKeyword, setRemoveKeyword] = useState('');
  const [removeSelected, setRemoveSelected] = useState<number[]>([]);
  const [removingMembers, setRemovingMembers] = useState(false);

  const settingQuery = useQuery<ImConversationSetting>({
    queryKey: COLLAB_QUERY_KEYS.conversationSetting(tenantId, conversationId),
    queryFn: () => imApi.setting(conversationId),
    enabled: Boolean(conversationId),
  });
  const gateQuery = useQuery<ImGateConfig>({
    queryKey: COLLAB_QUERY_KEYS.conversationGateConfig(
      tenantId,
      conversationId,
    ),
    queryFn: () => imApi.gateConfig(conversationId),
    enabled: Boolean(conversationId),
  });
  const addAvatarsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.groupAddAvatars(tenantId),
    enabled: addOpen,
    queryFn: async () => {
      const [mine, contactsPage] = await Promise.all([
        superAgentApi.list(PAGINATION.SELECTOR_LIMIT).catch(() => []),
        workspaceApi
          .contacts({
            page: 1,
            size: PAGINATION.SELECTOR_LIMIT,
          })
          .catch(() => ({ records: [] })),
      ]);
      const ownerIds = new Set<number>();
      for (const contact of contactsPage?.records ?? []) {
        if (contact?.id) ownerIds.add(Number(contact.id));
      }
      const publicRows = ownerIds.size
        ? await superAgentApi
            .publicAvatars(Array.from(ownerIds))
            .catch(() => [])
        : [];
      const map = new Map<
        number,
        { id: number; name: string; description?: string }
      >();
      for (const row of mine ?? []) {
        if (row.status === SUPER_AGENT_STATUS.ARCHIVED) continue;
        map.set(Number(row.id), {
          id: Number(row.id),
          name: row.name || `#${row.id}`,
          description: row.description,
        });
      }
      for (const row of publicRows ?? []) {
        if (map.has(Number(row.id))) continue;
        map.set(Number(row.id), {
          id: Number(row.id),
          name: row.name || `#${row.id}`,
          description: row.description,
        });
      }
      return Array.from(map.values());
    },
  });

  const settingData = settingQuery.data;
  const gateData = gateQuery.data;
  const syncedRemark = settingData?.remark ?? conversation?.remark;
  const syncedTrigger = gateData?.trigger;
  const syncedStrict = gateData?.clarificationStrict;
  const syncedAllowInvite = conversation?.allowMemberInvite;

  useEffect(() => {
    if (syncedRemark !== undefined) setRemarkValue(syncedRemark || '');
  }, [syncedRemark]);

  useEffect(() => {
    if (syncedTrigger) setGateTrigger(syncedTrigger);
    if (syncedStrict !== undefined) setGateStrict(Boolean(syncedStrict));
  }, [syncedStrict, syncedTrigger]);

  useEffect(() => {
    if (syncedAllowInvite !== undefined)
      setAllowMemberInvite(syncedAllowInvite);
  }, [syncedAllowInvite]);

  const participants = conversation?.participants ?? EMPTY_PARTICIPANTS;
  const isOwner = conversation?.myRole === IM_PARTICIPANT_ROLE.OWNER;
  const isAdmin = isOwner || conversation?.myRole === IM_PARTICIPANT_ROLE.ADMIN;
  const canInvite =
    isAdmin ||
    (conversation?.myRole === IM_PARTICIPANT_ROLE.MEMBER && allowMemberInvite);
  const existingMemberIds = useMemo(
    () =>
      participants
        .filter((member) => member.participantType === IM_SENDER_TYPE.USER)
        .map((member) => Number(member.participantId)),
    [participants],
  );
  const existingAgentIds = useMemo(
    () =>
      new Set(
        participants
          .filter((member) => member.participantType === IM_SENDER_TYPE.AGENT)
          .map((member) => Number(member.participantId)),
      ),
    [participants],
  );
  const addableAvatars = useMemo(
    () =>
      (addAvatarsQuery.data ?? []).filter(
        (avatar) => !existingAgentIds.has(avatar.id),
      ),
    [addAvatarsQuery.data, existingAgentIds],
  );
  const removableMembers = useMemo(
    () =>
      participants.filter(
        (member) =>
          member.participantType === IM_SENDER_TYPE.USER &&
          member.role !== IM_PARTICIPANT_ROLE.OWNER &&
          Number(member.participantId) !== Number(currentUserId) &&
          (isOwner || member.role !== IM_PARTICIPANT_ROLE.ADMIN),
      ),
    [currentUserId, isOwner, participants],
  );

  const memberName = (member: ImParticipant) =>
    member.displayName ||
    member.username ||
    intl.formatMessage({ id: 'collab.unnamedMember' });

  const normalizedKeyword = memberKeyword.trim().toLowerCase();
  const visibleMembers = useMemo(
    () =>
      participants.filter((member) => {
        if (!normalizedKeyword) return true;
        const text =
          `${member.displayName || ''} ${member.username || ''}`.toLowerCase();
        return text.includes(normalizedKeyword);
      }),
    [normalizedKeyword, participants],
  );

  const normalizedRemoveKeyword = removeKeyword.trim().toLowerCase();
  const visibleRemovableMembers = useMemo(
    () =>
      removableMembers.filter((member) => {
        if (!normalizedRemoveKeyword) return true;
        const text =
          `${member.displayName || ''} ${member.username || ''}`.toLowerCase();
        return text.includes(normalizedRemoveKeyword);
      }),
    [normalizedRemoveKeyword, removableMembers],
  );

  const notifyError = (error: unknown) => {
    message.error(
      toErrorMessage(error, intl.formatMessage({ id: 'collab.saveFailed' })),
    );
  };

  const notifySaved = () => {
    message.success(intl.formatMessage({ id: 'collab.saved' }));
  };

  const handleSaveMeta = async (patch: {
    title?: string;
    purpose?: string;
  }) => {
    if (savingMeta) return;
    setSavingMeta(true);
    try {
      await imApi.updateConversation(conversationId, patch);
      await onRefresh();
      notifySaved();
    } catch (error) {
      notifyError(error);
    } finally {
      setSavingMeta(false);
    }
  };

  const saveSetting = async (
    patch: { pinned?: boolean; muted?: boolean; remark?: string },
    key: SettingSaveKey,
  ) => {
    if (savingSettingKey) return;
    setSavingSettingKey(key);
    try {
      const updated = (await imApi.updateSetting(
        conversationId,
        patch,
      )) as ImConversationSetting;
      queryClient.setQueryData(
        COLLAB_QUERY_KEYS.conversationSetting(tenantId, conversationId),
        updated,
      );
      if (patch.remark !== undefined) {
        setRemarkValue(updated?.remark || '');
      }
      await onRefresh();
      notifySaved();
    } catch (error) {
      notifyError(error);
    } finally {
      setSavingSettingKey(null);
    }
  };

  const changeInvitePolicy = async (checked: boolean) => {
    if (savingInvite) return;
    const previous = allowMemberInvite;
    setAllowMemberInvite(checked);
    setSavingInvite(true);
    try {
      await imApi.updateInvitePolicy(conversationId, checked);
      await onRefresh();
      notifySaved();
    } catch (error) {
      setAllowMemberInvite(previous);
      notifyError(error);
    } finally {
      setSavingInvite(false);
    }
  };

  const changeGateTrigger = async (trigger: string) => {
    if (savingGateKey) return;
    const previous = gateTrigger;
    setGateTrigger(trigger);
    setSavingGateKey('trigger');
    try {
      const updated = (await imApi.updateGateConfig(conversationId, {
        trigger,
      })) as ImGateConfig;
      queryClient.setQueryData(
        COLLAB_QUERY_KEYS.conversationGateConfig(tenantId, conversationId),
        updated,
      );
      notifySaved();
    } catch (error) {
      setGateTrigger(previous);
      notifyError(error);
    } finally {
      setSavingGateKey(null);
    }
  };

  const changeGateStrict = async (checked: boolean) => {
    if (savingGateKey) return;
    const previous = gateStrict;
    setGateStrict(checked);
    setSavingGateKey('strict');
    try {
      const updated = (await imApi.updateGateConfig(conversationId, {
        clarificationStrict: checked,
      })) as ImGateConfig;
      queryClient.setQueryData(
        COLLAB_QUERY_KEYS.conversationGateConfig(tenantId, conversationId),
        updated,
      );
      notifySaved();
    } catch (error) {
      setGateStrict(previous);
      notifyError(error);
    } finally {
      setSavingGateKey(null);
    }
  };

  const changeMemberRole = async (member: ImParticipant, role: string) => {
    if (memberActionBusy || member.participantId === undefined) return;
    setMemberActionBusy(true);
    try {
      await imApi.updateParticipantRole(
        conversationId,
        Number(member.participantId),
        role,
      );
      await onRefresh();
      notifySaved();
    } catch (error) {
      notifyError(error);
    } finally {
      setMemberActionBusy(false);
    }
  };

  const transferOwner = (member: ImParticipant) => {
    if (member.participantId === undefined) return;
    modal.confirm({
      title: intl.formatMessage({ id: 'collab.transferOwnerConfirm' }),
      content: intl.formatMessage({ id: 'collab.transferOwnerHint' }),
      okText: intl.formatMessage({ id: 'collab.confirm' }),
      cancelText: intl.formatMessage({ id: 'common.cancel' }),
      onOk: async () => {
        try {
          await imApi.transferOwner(
            conversationId,
            Number(member.participantId),
          );
          await onRefresh();
          notifySaved();
        } catch (error) {
          notifyError(error);
        }
      },
    });
  };

  const openAddModal = () => {
    setAddSelected([]);
    setAddAvatarIds([]);
    setAddOpen(true);
  };

  const closeAddModal = () => {
    if (addingMembers) return;
    setAddOpen(false);
    setAddSelected([]);
    setAddAvatarIds([]);
  };

  const confirmAddMembers = async () => {
    if (
      addingMembers ||
      (addSelected.length === 0 && addAvatarIds.length === 0)
    ) {
      return;
    }
    setAddingMembers(true);
    try {
      for (const userId of addSelected) {
        await imApi.addParticipant(conversationId, {
          participantType: IM_SENDER_TYPE.USER,
          participantId: userId,
          role: IM_PARTICIPANT_ROLE.MEMBER,
        });
      }
      for (const avatarId of addAvatarIds) {
        const avatar = addableAvatars.find((item) => item.id === avatarId);
        await imApi.addParticipant(conversationId, {
          participantType: IM_SENDER_TYPE.AGENT,
          participantId: avatarId,
          role: IM_PARTICIPANT_ROLE.BOT,
          displayName: avatar?.name,
        });
      }
      setAddOpen(false);
      setAddSelected([]);
      setAddAvatarIds([]);
      await onRefresh();
      notifySaved();
    } catch (error) {
      await onRefresh();
      notifyError(error);
    } finally {
      setAddingMembers(false);
    }
  };

  const openRemoveModal = () => {
    setRemoveKeyword('');
    setRemoveSelected([]);
    setRemoveOpen(true);
  };

  const closeRemoveModal = () => {
    if (removingMembers) return;
    setRemoveOpen(false);
    setRemoveSelected([]);
  };

  const toggleRemoveMember = (participantId: number) => {
    setRemoveSelected((previous) =>
      previous.includes(participantId)
        ? previous.filter((id) => id !== participantId)
        : [...previous, participantId],
    );
  };

  const confirmRemoveMembers = async () => {
    if (removingMembers || removeSelected.length === 0) return;
    setRemovingMembers(true);
    try {
      for (const participantId of removeSelected) {
        await imApi.removeParticipant(conversationId, participantId);
      }
      setRemoveOpen(false);
      setRemoveSelected([]);
      await onRefresh();
      notifySaved();
    } catch (error) {
      await onRefresh();
      notifyError(error);
    } finally {
      setRemovingMembers(false);
    }
  };

  const buildMemberMenu = (member: ImParticipant): MenuProps['items'] => {
    const items: NonNullable<MenuProps['items']> = [
      {
        key: 'role',
        label: intl.formatMessage({
          id:
            member.role === IM_PARTICIPANT_ROLE.ADMIN
              ? 'collab.removeAdmin'
              : 'collab.makeAdmin',
        }),
      },
    ];
    if (isOwner) {
      items.push({
        key: 'owner',
        label: intl.formatMessage({ id: 'collab.transferOwner' }),
        danger: true,
      });
    }
    return items;
  };

  const panelTitle = intl.formatMessage({ id: 'collab.groupSettings' });

  return (
    <>
      <div className="collab-settings-scrim" onClick={onClose} />
      <aside
        className="collab-settings-panel"
        role="dialog"
        aria-modal="true"
        aria-label={panelTitle}
      >
        <div className="collab-settings-head">
          <span className="collab-settings-title">{panelTitle}</span>
          <button
            type="button"
            className="collab-settings-close"
            aria-label={intl.formatMessage({ id: 'common.close' })}
            title={intl.formatMessage({ id: 'common.close' })}
            onClick={onClose}
          >
            <CloseOutlined />
          </button>
        </div>

        <div className="collab-settings-body">
          <section className="collab-setting-section">
            <div className="collab-setting-label">
              {intl.formatMessage({ id: 'collab.groupName' })}
            </div>
            <div className="collab-setting-inline">
              <Input
                value={groupName}
                maxLength={GROUP_TITLE_MAX_LENGTH}
                placeholder={intl.formatMessage({
                  id: 'collab.groupNamePlaceholder',
                })}
                onChange={(event) => setGroupName(event.target.value)}
                onPressEnter={() => {
                  const title = groupName.trim();
                  if (title) void handleSaveMeta({ title });
                }}
              />
              <Button
                type="primary"
                loading={savingMeta}
                disabled={!groupName.trim()}
                onClick={() => void handleSaveMeta({ title: groupName.trim() })}
              >
                {intl.formatMessage({ id: 'common.save' })}
              </Button>
            </div>
          </section>

          <section className="collab-setting-section">
            <div className="collab-setting-label">
              {intl.formatMessage({ id: 'collab.groupAnnouncement' })}
            </div>
            <Input.TextArea
              value={announcement}
              rows={3}
              maxLength={GROUP_PURPOSE_MAX_LENGTH}
              placeholder={intl.formatMessage({
                id: 'collab.groupAnnouncementPlaceholder',
              })}
              onChange={(event) => setAnnouncement(event.target.value)}
            />
            <div className="collab-setting-actions">
              <Button
                loading={savingMeta}
                onClick={() =>
                  void handleSaveMeta({
                    purpose: announcement.trim(),
                  })
                }
              >
                {intl.formatMessage({ id: 'collab.saveAnnouncement' })}
              </Button>
            </div>
          </section>

          <section className="collab-setting-section">
            <div className="collab-setting-label">
              {intl.formatMessage(
                { id: 'collab.membersLabel' },
                { count: participants.length },
              )}
            </div>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              value={memberKeyword}
              placeholder={intl.formatMessage({
                id: 'collab.searchMembers',
              })}
              onChange={(event) => setMemberKeyword(event.target.value)}
            />
            <div className="collab-member-wrap">
              <div className="collab-member-grid">
                {visibleMembers.map((member) => {
                  const name = memberName(member);
                  const roleText = intl.formatMessage({
                    id: memberRoleLabelId(member),
                  });
                  const manageable =
                    isAdmin &&
                    member.participantType === IM_SENDER_TYPE.USER &&
                    member.role !== IM_PARTICIPANT_ROLE.OWNER;
                  const key = `${member.participantType || ''}-${member.participantId ?? member.id}`;
                  const card = (
                    <div
                      key={key}
                      className={`collab-member-card ${manageable ? 'manageable' : ''}`}
                      title={name}
                    >
                      <CollabAvatar
                        name={name}
                        src={member.avatar}
                        shape="square"
                        size="xl"
                      />
                      <span className="collab-member-name">{name}</span>
                      <span className="collab-member-role">{roleText}</span>
                      {manageable ? (
                        <span className="collab-member-more">
                          <MoreOutlined />
                        </span>
                      ) : null}
                    </div>
                  );
                  if (!manageable) return card;
                  return (
                    <Dropdown
                      key={key}
                      trigger={['click']}
                      disabled={memberActionBusy}
                      menu={{
                        items: buildMemberMenu(member),
                        onClick: (info) => {
                          info.domEvent.stopPropagation();
                          if (info.key === 'role') {
                            void changeMemberRole(
                              member,
                              member.role === IM_PARTICIPANT_ROLE.ADMIN
                                ? IM_PARTICIPANT_ROLE.MEMBER
                                : IM_PARTICIPANT_ROLE.ADMIN,
                            );
                          } else if (info.key === 'owner') {
                            transferOwner(member);
                          }
                        },
                      }}
                    >
                      {card}
                    </Dropdown>
                  );
                })}
                {canInvite ? (
                  <button
                    type="button"
                    className="collab-member-action"
                    onClick={openAddModal}
                  >
                    <span className="collab-member-action-box">
                      <UserAddOutlined />
                    </span>
                    <span className="collab-member-action-label">
                      {intl.formatMessage({ id: 'collab.addMember' })}
                    </span>
                  </button>
                ) : null}
                {isAdmin ? (
                  <button
                    type="button"
                    className="collab-member-action"
                    onClick={openRemoveModal}
                  >
                    <span className="collab-member-action-box">
                      <MinusOutlined />
                    </span>
                    <span className="collab-member-action-label">
                      {intl.formatMessage({ id: 'collab.removeMemberAction' })}
                    </span>
                  </button>
                ) : null}
              </div>
              {visibleMembers.length === 0 ? (
                <div className="collab-setting-hint">
                  {intl.formatMessage({ id: 'collab.noMatchedMembers' })}
                </div>
              ) : null}
            </div>
          </section>

          {isAdmin ? (
            <section className="collab-setting-section">
              <div className="collab-setting-switch">
                <div className="collab-setting-switch-main">
                  <div className="collab-setting-label">
                    {intl.formatMessage({ id: 'collab.allowMemberInvite' })}
                  </div>
                  <div className="collab-setting-hint">
                    {intl.formatMessage({
                      id: 'collab.allowMemberInviteHint',
                    })}
                  </div>
                </div>
                <Switch
                  checked={allowMemberInvite}
                  loading={savingInvite}
                  onChange={(checked) => void changeInvitePolicy(checked)}
                />
              </div>
            </section>
          ) : null}

          {isAdmin ? (
            <section className="collab-setting-section">
              <div className="collab-setting-label">
                {intl.formatMessage({ id: 'collab.triggerRule' })}
              </div>
              <Select
                value={gateTrigger}
                loading={savingGateKey === 'trigger'}
                disabled={savingGateKey !== null}
                onChange={(value) => void changeGateTrigger(value)}
                style={{ width: '100%' }}
                options={[
                  {
                    value: IM_GATE_TRIGGER.MENTION,
                    label: intl.formatMessage({
                      id: 'collab.triggerMention',
                    }),
                  },
                  {
                    value: IM_GATE_TRIGGER.RELEVANCE,
                    label: intl.formatMessage({
                      id: 'collab.triggerRelevance',
                    }),
                  },
                  {
                    value: IM_GATE_TRIGGER.ALL,
                    label: intl.formatMessage({ id: 'collab.triggerAll' }),
                  },
                ]}
              />
              <div className="collab-setting-hint">
                {intl.formatMessage({ id: 'collab.triggerHint' })}
              </div>
              <div className="collab-setting-switch collab-setting-switch-inline">
                <div className="collab-setting-switch-main">
                  <div className="collab-setting-label">
                    {intl.formatMessage({ id: 'collab.clarifyStrict' })}
                  </div>
                  <div className="collab-setting-hint">
                    {intl.formatMessage({ id: 'collab.clarifyStrictHint' })}
                  </div>
                </div>
                <Switch
                  checked={gateStrict}
                  loading={savingGateKey === 'strict'}
                  disabled={savingGateKey !== null}
                  onChange={(checked) => void changeGateStrict(checked)}
                />
              </div>
            </section>
          ) : null}

          <GroupRouterHistorySection
            canManage={isAdmin}
            threadId={conversation?.threadId}
            groupTitle={conversationTitle(conversation)}
          />

          <section className="collab-setting-section">
            <div className="collab-setting-label">
              {intl.formatMessage({ id: 'collab.groupRemark' })}
            </div>
            <div className="collab-setting-inline">
              <Input
                value={remarkValue}
                maxLength={GROUP_REMARK_MAX_LENGTH}
                placeholder={intl.formatMessage({
                  id: 'collab.groupRemarkPlaceholder',
                })}
                onChange={(event) => setRemarkValue(event.target.value)}
                onPressEnter={() =>
                  void saveSetting({ remark: remarkValue }, 'remark')
                }
              />
              <Button
                loading={savingSettingKey === 'remark'}
                disabled={
                  savingSettingKey !== null && savingSettingKey !== 'remark'
                }
                onClick={() =>
                  void saveSetting({ remark: remarkValue }, 'remark')
                }
              >
                {intl.formatMessage({ id: 'common.save' })}
              </Button>
            </div>
            <div className="collab-setting-hint">
              {intl.formatMessage({ id: 'collab.groupRemarkHint' })}
            </div>
          </section>

          <section className="collab-setting-section">
            <div className="collab-setting-switch">
              <div className="collab-setting-switch-main">
                <div className="collab-setting-label">
                  {intl.formatMessage({ id: 'collab.muteNotifications' })}
                </div>
                <div className="collab-setting-hint">
                  {intl.formatMessage({ id: 'collab.muteHint' })}
                </div>
              </div>
              <Switch
                checked={Boolean(
                  settingData?.muted ?? conversation?.muted ?? false,
                )}
                loading={savingSettingKey === 'muted'}
                disabled={
                  savingSettingKey !== null && savingSettingKey !== 'muted'
                }
                onChange={(checked) =>
                  void saveSetting({ muted: checked }, 'muted')
                }
              />
            </div>
          </section>

          <section className="collab-setting-section">
            <div className="collab-setting-switch">
              <div className="collab-setting-switch-main">
                <div className="collab-setting-label">
                  {intl.formatMessage({ id: 'collab.pinChat' })}
                </div>
                <div className="collab-setting-hint">
                  {intl.formatMessage({ id: 'collab.pinHint' })}
                </div>
              </div>
              <Switch
                checked={Boolean(
                  settingData?.pinned ?? conversation?.pinned ?? false,
                )}
                loading={savingSettingKey === 'pinned'}
                disabled={
                  savingSettingKey !== null && savingSettingKey !== 'pinned'
                }
                onChange={(checked) =>
                  void saveSetting({ pinned: checked }, 'pinned')
                }
              />
            </div>
          </section>
        </div>
      </aside>

      <Modal
        open={addOpen}
        className="collab-group-modal collab-settings-modal"
        title={intl.formatMessage({ id: 'collab.addMemberTitle' })}
        width={760}
        confirmLoading={addingMembers}
        okText={intl.formatMessage({ id: 'collab.addMember' })}
        cancelText={intl.formatMessage({ id: 'common.cancel' })}
        okButtonProps={{
          disabled: addSelected.length === 0 && addAvatarIds.length === 0,
        }}
        onCancel={closeAddModal}
        onOk={() => void confirmAddMembers()}
        destroyOnHidden
      >
        <p className="collab-group-hint">
          {intl.formatMessage({ id: 'collab.addMemberHint' })}
        </p>
        <ContactMultiPicker
          value={addSelected}
          onChange={setAddSelected}
          excludeUserIds={existingMemberIds}
        />
        <div className="collab-add-avatar-block">
          <div className="collab-setting-label">
            {intl.formatMessage({ id: 'collab.addAvatarLabel' })}
          </div>
          <Select
            mode="multiple"
            allowClear
            style={{ width: '100%' }}
            loading={addAvatarsQuery.isLoading}
            value={addAvatarIds}
            optionFilterProp="label"
            placeholder={intl.formatMessage({
              id: 'collab.addAvatarPlaceholder',
            })}
            options={addableAvatars.map((avatar) => ({
              value: avatar.id,
              label: avatar.name,
            }))}
            onChange={(values: number[]) => setAddAvatarIds(values)}
          />
        </div>
      </Modal>

      <Modal
        open={removeOpen}
        className="collab-group-modal collab-settings-modal"
        title={intl.formatMessage({ id: 'collab.removeMemberTitle' })}
        width={480}
        confirmLoading={removingMembers}
        okText={intl.formatMessage({ id: 'collab.removeMemberAction' })}
        cancelText={intl.formatMessage({ id: 'common.cancel' })}
        okButtonProps={{ disabled: removeSelected.length === 0 }}
        onCancel={closeRemoveModal}
        onOk={() => void confirmRemoveMembers()}
        destroyOnHidden
      >
        <Input
          allowClear
          prefix={<SearchOutlined />}
          value={removeKeyword}
          placeholder={intl.formatMessage({ id: 'collab.searchMembers' })}
          onChange={(event) => setRemoveKeyword(event.target.value)}
        />
        <div className="collab-remove-list">
          {visibleRemovableMembers.length === 0 ? (
            <div className="collab-setting-hint">
              {intl.formatMessage({
                id: normalizedRemoveKeyword
                  ? 'collab.noMatchedMembers'
                  : 'collab.noRemovableMembers',
              })}
            </div>
          ) : (
            visibleRemovableMembers.map((member) => {
              const id = Number(member.participantId);
              const name = memberName(member);
              return (
                <label
                  key={id}
                  htmlFor={`collab-remove-member-${id}`}
                  className="collab-remove-row"
                >
                  <Checkbox
                    id={`collab-remove-member-${id}`}
                    checked={removeSelected.includes(id)}
                    onChange={() => toggleRemoveMember(id)}
                  />
                  <CollabAvatar name={name} src={member.avatar} size="sm" />
                  <span className="collab-remove-row-name" title={name}>
                    {name}
                  </span>
                  <span className="collab-member-role">
                    {intl.formatMessage({ id: memberRoleLabelId(member) })}
                  </span>
                </label>
              );
            })
          )}
        </div>
        {removeSelected.length > 0 ? (
          <div className="collab-setting-hint">
            {intl.formatMessage(
              { id: 'collab.selectedMembers' },
              { count: removeSelected.length },
            )}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
