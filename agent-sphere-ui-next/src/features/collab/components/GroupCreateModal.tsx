import { useIntl } from '@umijs/max';
import { Form, Input, Modal } from 'antd';
import { useEffect } from 'react';
import { COLLAB_UI, GROUP_TITLE_MAX_LENGTH } from '../constants';
import { ContactMultiPicker } from './ContactMultiPicker';

interface GroupCreateModalProps {
  open: boolean;
  creating: boolean;
  excludeUserId?: number;
  onCancel: () => void;
  onCreate: (values: {
    title: string;
    participantUserIds: number[];
  }) => Promise<void>;
}

export function GroupCreateModal({
  open,
  creating,
  excludeUserId,
  onCancel,
  onCreate,
}: GroupCreateModalProps) {
  const intl = useIntl();
  const [form] = Form.useForm();

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const handleCreate = async () => {
    let values: { title?: string; participantUserIds?: number[] };
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const title = (values.title || '').trim();
    if (!title) return;
    await onCreate({
      title,
      participantUserIds: values.participantUserIds || [],
    });
  };

  const handleCancel = () => {
    form.resetFields();
    onCancel();
  };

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
      </Form>
    </Modal>
  );
}
