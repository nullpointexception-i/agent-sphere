import { useIntl } from '@umijs/max';
import { App as AntApp, Form, Input, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { completionApi } from '@/services/agentSphere/completions';
import { toErrorMessage } from '@/services/http';
import { COMPLETIONS_FORM_ROWS } from '../constants';

interface PromptFormModalProps {
  open: boolean;
  completionId: number | null;
  onClose: () => void;
  onSaved: () => void;
}

export function PromptFormModal({
  open,
  completionId,
  onClose,
  onSaved,
}: PromptFormModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) form.resetFields();
  }, [form, open]);

  const submit = async () => {
    if (completionId == null) return;
    let values: any;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      await completionApi.addPrompt(completionId, {
        promptSystem: values.promptSystem?.trim() || undefined,
        promptUser: values.promptUser.trim(),
      });
      message.success(
        intl.formatMessage({ id: 'tenantAdmin.completions.promptAdded' }),
      );
      onSaved();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      className="c-end-form-modal prompt-form-modal"
      open={open}
      title={intl.formatMessage({
        id: 'tenantAdmin.completions.addPromptTitle',
      })}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'tenantAdmin.action.save' })}
      cancelText={intl.formatMessage({ id: 'tenantAdmin.action.cancel' })}
      width={640}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="promptSystem"
          label={intl.formatMessage({
            id: 'tenantAdmin.completions.promptSystem',
          })}
          extra={intl.formatMessage({
            id: 'tenantAdmin.completions.promptHint',
          })}
        >
          <Input.TextArea rows={COMPLETIONS_FORM_ROWS} />
        </Form.Item>
        <Form.Item
          name="promptUser"
          label={intl.formatMessage({
            id: 'tenantAdmin.completions.promptUser',
          })}
          rules={[
            {
              required: true,
              whitespace: true,
              message: intl.formatMessage({ id: 'tenantAdmin.state.required' }),
            },
          ]}
        >
          <Input.TextArea
            rows={3}
            placeholder={intl.formatMessage({
              id: 'tenantAdmin.completions.promptUserPlaceholder',
            })}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
