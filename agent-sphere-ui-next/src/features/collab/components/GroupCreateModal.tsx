import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Form, Input, Modal, Select } from 'antd';
import { useEffect, useMemo } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { superAgentApi, workspaceApi } from '@/services/agentSphere/im';
import {
  COLLAB_QUERY_KEYS,
  COLLAB_UI,
  GROUP_TITLE_MAX_LENGTH,
} from '../constants';
import { ContactMultiPicker } from './ContactMultiPicker';

export interface GroupCreateValues {
  title: string;
  participantUserIds: number[];
  avatarIds: number[];
  avatarNames: Record<number, string>;
}

interface GroupCreateModalProps {
  open: boolean;
  creating: boolean;
  excludeUserId?: number;
  onCancel: () => void;
  onCreate: (values: GroupCreateValues) => Promise<void>;
}

export function GroupCreateModal({
  open,
  creating,
  excludeUserId,
  onCancel,
  onCreate,
}: GroupCreateModalProps) {
  const intl = useIntl();
  const { user } = useAuth();
  const tenantId = useTenantId();
  const [form] = Form.useForm();

  const avatarsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.groupCreateAvatars(tenantId, user?.id),
    enabled: open,
    queryFn: async () => {
      const [mine, contactsPage] = await Promise.all([
        superAgentApi.list(PAGINATION.SELECTOR_LIMIT).catch(() => []),
        workspaceApi
          .contacts({ page: 1, size: PAGINATION.SELECTOR_LIMIT })
          .catch(() => ({ records: [] })),
      ]);
      const ownerIds = new Set<number>();
      if (user?.id) ownerIds.add(Number(user.id));
      for (const contact of contactsPage?.records ?? []) {
        if (contact?.id) ownerIds.add(Number(contact.id));
      }
      const publicRows = await superAgentApi
        .publicAvatars(Array.from(ownerIds))
        .catch(() => []);
      const map = new Map<
        number,
        {
          id: number;
          name: string;
          ownerUserId?: number;
          publicVisible?: boolean;
          positionNameCn?: string;
          positionNameEn?: string;
          agentType?: string;
        }
      >();
      for (const row of mine ?? []) {
        map.set(Number(row.id), {
          id: Number(row.id),
          name: row.name || `#${row.id}`,
          ownerUserId: row.ownerUserId,
          publicVisible: row.publicVisible,
          positionNameCn: row.positionNameCn,
          positionNameEn: row.positionNameEn,
          agentType: row.agentType,
        });
      }
      for (const row of publicRows ?? []) {
        if (map.has(Number(row.id))) continue;
        map.set(Number(row.id), {
          id: Number(row.id),
          name: row.name || `#${row.id}`,
          ownerUserId: row.ownerUserId,
          publicVisible: true,
          positionNameCn: row.positionNameCn,
          positionNameEn: row.positionNameEn,
          agentType: row.agentType,
        });
      }
      return Array.from(map.values());
    },
  });

  const avatars = useMemo(() => avatarsQuery.data ?? [], [avatarsQuery.data]);

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const handleCreate = async () => {
    let values: {
      title?: string;
      participantUserIds?: number[];
      avatarIds?: number[];
    };
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const title = (values.title || '').trim();
    if (!title) return;
    const avatarIds = values.avatarIds || [];
    const avatarNames: Record<number, string> = {};
    for (const id of avatarIds) {
      const avatar = avatars.find((item) => item.id === id);
      if (avatar) avatarNames[id] = avatar.name;
    }
    await onCreate({
      title,
      participantUserIds: values.participantUserIds || [],
      avatarIds,
      avatarNames,
    });
  };

  const handleCancel = () => {
    form.resetFields();
    onCancel();
  };

  const english = intl.locale === 'en-US';

  return (
    <Modal
      open={open}
      title={intl.formatMessage({ id: 'collab.createGroup' })}
      width={COLLAB_UI.GROUP_MODAL_WIDTH}
      className="collab-group-modal"
      confirmLoading={creating}
      okText={intl.formatMessage({ id: 'collab.createGroup' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      onCancel={handleCancel}
      onOk={() => void handleCreate()}
      destroyOnHidden
    >
      <p className="collab-group-hint">
        {intl.formatMessage({ id: 'collab.groupModalHint' })}
      </p>
      <Form form={form} layout="vertical" className="collab-group-form">
        <Form.Item
          name="title"
          label={intl.formatMessage({ id: 'collab.groupTitle' })}
          rules={[
            {
              required: true,
              whitespace: true,
              message: intl.formatMessage({ id: 'collab.fieldRequired' }),
            },
          ]}
        >
          <Input
            maxLength={GROUP_TITLE_MAX_LENGTH}
            placeholder={intl.formatMessage({
              id: 'collab.groupNamePlaceholder',
            })}
          />
        </Form.Item>
        <Form.Item
          name="participantUserIds"
          label={intl.formatMessage({ id: 'collab.groupMembers' })}
          rules={[
            {
              validator: (_rule, value?: number[]) =>
                value && value.length > 0
                  ? Promise.resolve()
                  : Promise.reject(
                      new Error(
                        intl.formatMessage({
                          id: 'collab.groupMemberRequired',
                        }),
                      ),
                    ),
            },
          ]}
        >
          <ContactMultiPicker excludeUserId={excludeUserId} />
        </Form.Item>
        <Form.Item
          name="avatarIds"
          label={intl.formatMessage({ id: 'collab.groupAvatars' })}
          extra={intl.formatMessage({ id: 'collab.groupAvatarsHint' })}
        >
          <Select
            mode="multiple"
            allowClear
            loading={avatarsQuery.isLoading}
            optionFilterProp="label"
            placeholder={intl.formatMessage({
              id: 'collab.groupAvatarsPlaceholder',
            })}
            options={avatars.map((avatar) => ({
              value: avatar.id,
              label: `${avatar.name}${
                english
                  ? avatar.positionNameEn
                    ? ` · ${avatar.positionNameEn}`
                    : ''
                  : avatar.positionNameCn
                    ? ` · ${avatar.positionNameCn}`
                    : ''
              }${
                avatar.ownerUserId != null &&
                user?.id != null &&
                avatar.ownerUserId !== Number(user.id)
                  ? ` · ${intl.formatMessage({ id: 'collab.publicAvatar' })}`
                  : ''
              }`,
            }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
