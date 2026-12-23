import { UserOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Avatar, Form, Input, Modal, Select } from 'antd';
import { useEffect } from 'react';
import type { SystemDicEntry } from '@/services/agentSphere/dict';
import { AVATAR_CREATE_LIMITS, SUPER_AGENT_TYPE } from '../constants';

interface AvatarCreateModalProps {
  open: boolean;
  creating: boolean;
  positions: SystemDicEntry[];
  desktop: boolean;
  onCancel: () => void;
  onCreate: (values: {
    name: string;
    positionCode: string;
    description?: string;
    agentType: string;
  }) => Promise<void>;
}

export function AvatarCreateModal({
  open,
  creating,
  positions,
  desktop,
  onCancel,
  onCreate,
}: AvatarCreateModalProps) {
  const intl = useIntl();
  const [form] = Form.useForm();
  const nameValue = Form.useWatch('name', form) as string | undefined;

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue({ agentType: SUPER_AGENT_TYPE.CLOUD });
  }, [open, form]);

  const submit = async () => {
    let values: {
      name?: string;
      positionCode?: string;
      description?: string;
      agentType?: string;
    };
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!values.name || !values.positionCode) return;
    await onCreate({
      name: values.name.trim(),
      positionCode: values.positionCode,
      description: values.description?.trim() || undefined,
      agentType: values.agentType || SUPER_AGENT_TYPE.CLOUD,
    });
  };

  const english = intl.locale === 'en-US';
  const initials = (nameValue || '').trim().slice(0, 2).toUpperCase();

  return (
    <Modal
      open={open}
      width={AVATAR_CREATE_LIMITS.modalWidth}
      destroyOnHidden
      className="collab-avatar-create-modal c-end-form-modal"
      okText={intl.formatMessage({ id: 'collab.createAvatar' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      confirmLoading={creating}
      onCancel={onCancel}
      onOk={() => void submit()}
      title={intl.formatMessage({ id: 'collab.createAvatar' })}
    >
      <div className="collab-avatar-create-hero">
        <Avatar
          size={52}
          shape="square"
          icon={initials ? undefined : <UserOutlined />}
        >
          {initials || undefined}
        </Avatar>
        <div>
          <div className="collab-avatar-create-title">
            {intl.formatMessage({ id: 'collab.createAvatar' })}
          </div>
          <div className="collab-avatar-create-subtitle">
            {intl.formatMessage({ id: 'collab.createAvatarSubtitle' })}
          </div>
        </div>
      </div>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ agentType: SUPER_AGENT_TYPE.CLOUD }}
      >
        {desktop ? (
          <Form.Item
            name="agentType"
            label={intl.formatMessage({ id: 'collab.avatarType' })}
            extra={intl.formatMessage({ id: 'collab.avatarTypeHint' })}
          >
            <Select
              options={[
                {
                  value: SUPER_AGENT_TYPE.CLOUD,
                  label: intl.formatMessage({ id: 'collab.agentType.cloud' }),
                },
                {
                  value: SUPER_AGENT_TYPE.LOCAL,
                  label: intl.formatMessage({ id: 'collab.agentType.local' }),
                },
              ]}
            />
          </Form.Item>
        ) : null}
        <Form.Item
          name="name"
          label={intl.formatMessage({ id: 'collab.avatarName' })}
          rules={[
            {
              required: true,
              whitespace: true,
              message: intl.formatMessage({ id: 'collab.fieldRequired' }),
            },
          ]}
        >
          <Input
            maxLength={AVATAR_CREATE_LIMITS.nameMaxLength}
            showCount
            placeholder={intl.formatMessage({
              id: 'collab.avatarNamePlaceholder',
            })}
          />
        </Form.Item>
        <Form.Item
          name="positionCode"
          label={intl.formatMessage({ id: 'collab.avatarPosition' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({
                id: 'collab.avatarPositionRequired',
              }),
            },
          ]}
        >
          <Select
            placeholder={intl.formatMessage({
              id: 'collab.avatarPositionPlaceholder',
            })}
            options={positions.map((item) => ({
              value: item.code,
              label: (english ? item.nameEn : item.nameCn) || item.code,
            }))}
          />
        </Form.Item>
        <Form.Item
          name="description"
          label={intl.formatMessage({ id: 'collab.avatarDescription' })}
        >
          <Input.TextArea
            rows={4}
            maxLength={AVATAR_CREATE_LIMITS.descriptionMaxLength}
            showCount
            placeholder={intl.formatMessage({
              id: 'collab.avatarDescriptionPlaceholder',
            })}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
