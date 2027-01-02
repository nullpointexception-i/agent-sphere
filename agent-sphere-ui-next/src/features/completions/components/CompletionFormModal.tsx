import { useIntl } from '@umijs/max';
import { App as AntApp, Form, Input, Modal, Select } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import {
  type CompletionsVO,
  completionApi,
} from '@/services/agentSphere/completions';
import { toErrorMessage } from '@/services/http';
import { groupOptionsByProvider } from '@/utils/optionGroups';
import { isValidJsonText } from '../completionsModel';
import {
  COMPLETIONS_CONFIG_ROWS,
  COMPLETIONS_FORM_ROWS,
  COMPLETIONS_MAX_LENGTH,
} from '../constants';

interface CompletionFormModalProps {
  open: boolean;
  editing: CompletionsVO | null;
  routes: any[];
  onClose: () => void;
  onSaved: () => void;
}

export function CompletionFormModal({
  open,
  editing,
  routes,
  onClose,
  onSaved,
}: CompletionFormModalProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(
      editing
        ? {
            name: editing.name || '',
            description: editing.description || '',
            modelRouteId: editing.modelRouteId ?? undefined,
            businessType: editing.businessType || '',
            inputSchema: editing.inputSchema || '',
            outputSchema: editing.outputSchema || '',
            config: editing.config || '',
            remark: editing.remark || '',
          }
        : {
            name: '',
            description: '',
            modelRouteId: undefined,
            businessType: '',
            inputSchema: '',
            outputSchema: '',
            config: '',
            remark: '',
          },
    );
  }, [editing, form, open]);

  const routeOptions = useMemo(
    () =>
      routes.map((route) => ({
        value: route.id,
        label: route.modelName || `#${route.id}`,
        providerName: route.providerName || undefined,
      })),
    [routes],
  );
  const groupedRouteOptions = useMemo(
    () =>
      groupOptionsByProvider(
        routeOptions,
        intl.formatMessage({ id: 'models.unknownProvider' }),
      ),
    [intl, routeOptions],
  );

  const save = async (values: any) => {
    setSaving(true);
    try {
      const payload = {
        name: values.name.trim(),
        description: values.description?.trim() || undefined,
        modelRouteId: values.modelRouteId ?? null,
        businessType: values.businessType?.trim() || undefined,
        inputSchema: values.inputSchema?.trim() || undefined,
        outputSchema: values.outputSchema?.trim() || undefined,
        config: values.config?.trim() || undefined,
        remark: values.remark?.trim() || undefined,
      };
      if (editing) {
        await completionApi.update(editing.id, payload as any);
        message.success(
          intl.formatMessage({ id: 'tenantAdmin.completions.updated' }),
        );
      } else {
        await completionApi.create(payload as any);
        message.success(
          intl.formatMessage({ id: 'tenantAdmin.completions.created' }),
        );
      }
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

  const submit = async () => {
    let values: any;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const nextBusinessType = values.businessType?.trim() || '';
    const previousBusinessType = editing?.businessType || '';
    if (editing && nextBusinessType !== previousBusinessType) {
      modal.confirm({
        title: intl.formatMessage({
          id: 'tenantAdmin.completions.businessTypeConfirmTitle',
        }),
        content: intl.formatMessage({
          id: 'tenantAdmin.completions.businessTypeConfirmContent',
        }),
        onOk: () => save(values),
      });
      return;
    }
    await save(values);
  };

  const jsonRule = {
    validator: (_: unknown, value?: string) => {
      if (isValidJsonText(value)) return Promise.resolve();
      return Promise.reject(
        new Error(
          intl.formatMessage({ id: 'tenantAdmin.completions.invalidJson' }),
        ),
      );
    },
  };

  return (
    <Modal
      className="c-end-form-modal completion-form-modal"
      open={open}
      title={intl.formatMessage({
        id: editing
          ? 'tenantAdmin.completions.editTitle'
          : 'tenantAdmin.completions.createTitle',
      })}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'tenantAdmin.action.save' })}
      cancelText={intl.formatMessage({ id: 'tenantAdmin.action.cancel' })}
      width={680}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label={intl.formatMessage({ id: 'tenantAdmin.completions.name' })}
          rules={[
            {
              required: true,
              whitespace: true,
              message: intl.formatMessage({ id: 'tenantAdmin.state.required' }),
            },
          ]}
        >
          <Input maxLength={COMPLETIONS_MAX_LENGTH.name} />
        </Form.Item>
        <Form.Item
          name="description"
          label={intl.formatMessage({
            id: 'tenantAdmin.completions.description',
          })}
        >
          <Input.TextArea
            rows={2}
            maxLength={COMPLETIONS_MAX_LENGTH.description}
          />
        </Form.Item>
        <Form.Item
          name="modelRouteId"
          label={intl.formatMessage({
            id: 'tenantAdmin.completions.modelRoute',
          })}
          extra={intl.formatMessage({
            id: 'tenantAdmin.completions.modelRouteHint',
          })}
        >
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder={intl.formatMessage({
              id: 'tenantAdmin.completions.modelRoutePlaceholder',
            })}
            options={groupedRouteOptions}
          />
        </Form.Item>
        <Form.Item
          name="businessType"
          label={intl.formatMessage({
            id: 'tenantAdmin.completions.businessType',
          })}
          extra={intl.formatMessage({
            id: 'tenantAdmin.completions.businessTypeHint',
          })}
        >
          <Input maxLength={COMPLETIONS_MAX_LENGTH.businessType} />
        </Form.Item>
        <Form.Item
          name="inputSchema"
          label={intl.formatMessage({
            id: 'tenantAdmin.completions.inputSchema',
          })}
          rules={[jsonRule]}
        >
          <Input.TextArea rows={COMPLETIONS_FORM_ROWS} />
        </Form.Item>
        <Form.Item
          name="outputSchema"
          label={intl.formatMessage({
            id: 'tenantAdmin.completions.outputSchema',
          })}
          rules={[jsonRule]}
        >
          <Input.TextArea rows={COMPLETIONS_FORM_ROWS} />
        </Form.Item>
        <Form.Item
          name="config"
          label={intl.formatMessage({ id: 'tenantAdmin.completions.config' })}
          extra={intl.formatMessage({
            id: 'tenantAdmin.completions.configHint',
          })}
          rules={[jsonRule]}
        >
          <Input.TextArea rows={COMPLETIONS_CONFIG_ROWS} />
        </Form.Item>
        <Form.Item
          name="remark"
          label={intl.formatMessage({ id: 'tenantAdmin.completions.remark' })}
        >
          <Input.TextArea rows={2} maxLength={COMPLETIONS_MAX_LENGTH.remark} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
