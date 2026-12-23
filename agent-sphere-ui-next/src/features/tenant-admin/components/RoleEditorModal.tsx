import { useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Form, Input, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/api';
import { toErrorMessage } from '@/services/http';
import {
  ROLE_CODE_MAX_LENGTH,
  ROLE_CODE_PATTERN,
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_NAME_MAX_LENGTH,
  TENANT_ADMIN_QUERY_KEYS,
} from '../tenantAdmin.constants';
import type { AdminRole } from '../tenantAdmin.models';

interface RoleEditorModalProps {
  open: boolean;
  role: AdminRole | null;
  onClose: () => void;
}

interface RoleFormValues {
  name: string;
  code?: string;
  description?: string;
}

export function RoleEditorModal({ open, role, onClose }: RoleEditorModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const tenantId = useTenantId();
  const [form] = Form.useForm<RoleFormValues>();
  const [saving, setSaving] = useState(false);
  const editing = Boolean(role);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(
      role
        ? { name: role.name, code: role.code, description: role.description }
        : { name: undefined, code: undefined, description: undefined },
    );
  }, [form, open, role]);

  const submit = async () => {
    try {
      const values = await form.validateFields();
      const description = values.description?.trim() ?? '';
      const name = values.name.trim();
      setSaving(true);
      if (role) {
        await adminApi.updateRole(role.id, { name, description });
        message.success(
          intl.formatMessage({ id: 'tenantAdmin.roles.updated' }),
        );
      } else {
        await adminApi.createRole({
          name,
          code: (values.code || '').trim(),
          description: description || undefined,
          tenantId: user?.currentTenantId,
        });
        message.success(
          intl.formatMessage({ id: 'tenantAdmin.roles.created' }),
        );
      }
      void queryClient.invalidateQueries({
        queryKey: TENANT_ADMIN_QUERY_KEYS.ROLES(tenantId),
      });
      void queryClient.invalidateQueries({
        queryKey: TENANT_ADMIN_QUERY_KEYS.ROLES_ALL(tenantId),
      });
      void queryClient.invalidateQueries({
        queryKey: TENANT_ADMIN_QUERY_KEYS.OVERVIEW(tenantId),
      });
      onClose();
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
          ),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      className="c-end-form-modal role-editor-modal"
      open={open}
      title={intl.formatMessage({
        id: editing
          ? 'tenantAdmin.roles.editTitle'
          : 'tenantAdmin.roles.createTitle',
      })}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'tenantAdmin.action.save' })}
      cancelText={intl.formatMessage({ id: 'tenantAdmin.action.cancel' })}
      width={560}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label={intl.formatMessage({ id: 'tenantAdmin.roles.nameLabel' })}
          rules={[
            {
              required: true,
              whitespace: true,
              message: intl.formatMessage({ id: 'tenantAdmin.state.required' }),
            },
          ]}
        >
          <Input maxLength={ROLE_NAME_MAX_LENGTH} />
        </Form.Item>
        <Form.Item
          name="code"
          label={intl.formatMessage({ id: 'tenantAdmin.roles.codeLabel' })}
          extra={
            editing
              ? intl.formatMessage({ id: 'tenantAdmin.roles.codeLockedHint' })
              : undefined
          }
          rules={
            editing
              ? []
              : [
                  {
                    required: true,
                    whitespace: true,
                    message: intl.formatMessage({
                      id: 'tenantAdmin.state.required',
                    }),
                  },
                  {
                    pattern: ROLE_CODE_PATTERN,
                    message: intl.formatMessage({
                      id: 'tenantAdmin.roles.codePattern',
                    }),
                  },
                ]
          }
        >
          <Input maxLength={ROLE_CODE_MAX_LENGTH} disabled={editing} />
        </Form.Item>
        <Form.Item
          name="description"
          label={intl.formatMessage({
            id: 'tenantAdmin.roles.descriptionLabel',
          })}
        >
          <Input.TextArea rows={3} maxLength={ROLE_DESCRIPTION_MAX_LENGTH} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
