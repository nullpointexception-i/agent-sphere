import { useIntl } from '@umijs/max';
import { Form, Input, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { COLLAB_UI, GROUP_TITLE_MAX_LENGTH } from '../constants';
import { buildAutoGroupTitle, type WorkspaceContact } from '../model';
import { ContactMultiPicker } from './ContactMultiPicker';

export interface GroupCreateValues {
  title: string;
  participantUserIds: number[];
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
  const [form] = Form.useForm();
  const [selectedContacts, setSelectedContacts] = useState<WorkspaceContact[]>(
    [],
  );

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setSelectedContacts([]);
  }, [open, form]);

  const handleCreate = async () => {
    let values: {
      title?: string;
      participantUserIds?: number[];
    };
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const title =
      (values.title || '').trim() ||
      buildAutoGroupTitle(selectedContacts) ||
      intl.formatMessage({ id: 'collab.groupDefaultName' });
    await onCreate({
      title,
      participantUserIds: values.participantUserIds || [],
    });
  };

  const handleCancel = () => {
    form.resetFields();
    setSelectedContacts([]);
    onCancel();
  };

  return (
    <Modal
      open={open}
      title={intl.formatMessage({ id: 'collab.createGroup' })}
      width={COLLAB_UI.GROUP_MODAL_WIDTH}
      className="collab-group-modal c-end-form-modal"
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
          label={intl.formatMessage({ id: 'collab.groupTitleOptional' })}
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
          <ContactMultiPicker
            excludeUserId={excludeUserId}
            onSelectedRecordsChange={setSelectedContacts}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
