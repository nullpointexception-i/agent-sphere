import { useIntl } from '@umijs/max';
import { App, Col, Form, Input, InputNumber, Modal, Row, Select } from 'antd';
import { useEffect, useState } from 'react';
import { PERM } from '@/constants/permissions';
import { useCan } from '@/hooks/usePermission';
import {
  type ApplicationVO,
  applicationManageApi,
  type CreateApplicationInput,
} from '@/services/agentSphere/application';
import {
  APPLICATION_ENTRY_MODE_OPTIONS,
  APPLICATION_STATUS_OPTIONS,
  APPLICATION_TYPE_OPTIONS,
  APPLICATION_VISIBILITY_OPTIONS,
} from './model';

interface Props {
  open: boolean;
  app: ApplicationVO | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ApplicationFormModal({ open, app, onClose, onSaved }: Props) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const canManageTenant = useCan(PERM.applicationTenantManage);
  const appType = Form.useWatch('appType', form);
  const external = appType === 'EXTERNAL';
  const t = (id: string) => intl.formatMessage({ id });

  const handleValuesChange = (changed: Record<string, unknown>) => {
    if (!('appKey' in changed) && !('appType' in changed)) return;
    if (form.getFieldValue('appType') !== 'EXTERNAL') return;
    if (form.getFieldValue('activeRule')) return;
    const key = String(form.getFieldValue('appKey') ?? '').trim();
    if (!key) return;
    // Mirror the backend default so the mount path stays in one place.
    form.setFieldValue('activeRule', `/apps/${key}`);
  };

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (app) {
      form.setFieldsValue({
        appKey: app.appKey,
        name: app.name,
        description: app.description,
        icon: app.icon,
        appType: app.appType,
        visibility: app.visibility ?? 'TENANT',
        ownerUserId: app.ownerUserId,
        sortOrder: app.sortOrder ?? 100,
        remark: app.remark,
        config: app.config,
        entryMode: app.entryMode ?? 'MICRO',
        entryUrl: app.entryUrl,
        activeRule: app.activeRule,
        appVersion: app.appVersion,
        compatibleAs: app.compatibleAs,
        allowedOrigins: app.allowedOrigins,
        healthUrl: app.healthUrl,
      });
    } else {
      form.setFieldsValue({
        appType: 'CUSTOM',
        visibility: 'TENANT',
        status: 'ACTIVE',
        sortOrder: 100,
        entryMode: 'MICRO',
      });
    }
  }, [app, form, open]);

  const submit = async () => {
    try {
      const values = await form.validateFields();
      if (values.config?.trim()) {
        JSON.parse(values.config);
      }
      const payload: CreateApplicationInput = {
        ...values,
        appKey: app?.appKey ?? values.appKey,
        sortOrder: values.sortOrder ?? 100,
        ownerUserId:
          canManageTenant && Number(values.ownerUserId) > 0
            ? Number(values.ownerUserId)
            : undefined,
      };
      setSaving(true);
      if (app) {
        await applicationManageApi.update(app.id, payload);
      } else {
        await applicationManageApi.create(payload);
      }
      message.success(t('applications.saved'));
      onSaved();
      onClose();
    } catch (error: any) {
      if (error?.errorFields) return;
      message.error(error?.message ?? t('applications.loadFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t(app ? 'applications.edit' : 'applications.create')}
      width={760}
      okText={t('applications.save')}
      confirmLoading={saving}
      onOk={() => void submit()}
      onCancel={onClose}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onValuesChange={handleValuesChange}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="appKey"
              label={t('applications.field.appKey')}
              rules={[
                { required: true },
                {
                  pattern: /^[a-z][a-z0-9-]{0,63}$/,
                  message: '^[a-z][a-z0-9-]{0,63}$',
                },
              ]}
            >
              <Input disabled={Boolean(app)} placeholder="insight" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="name"
              label={t('applications.field.name')}
              rules={[{ required: true }]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="appType"
              label={t('applications.field.type')}
              rules={[{ required: true }]}
            >
              <Select
                disabled={Boolean(app)}
                options={APPLICATION_TYPE_OPTIONS.map((item) => ({
                  value: item.value,
                  label: t(item.labelKey),
                }))}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="visibility"
              label={t('applications.field.visibility')}
            >
              <Select
                options={APPLICATION_VISIBILITY_OPTIONS.map((item) => ({
                  value: item.value,
                  label: t(item.labelKey),
                }))}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="sortOrder"
              label={t('applications.field.sortOrder')}
            >
              <InputNumber min={1} max={9999} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={12}>
            {app ? null : (
              <Form.Item name="status" label={t('applications.field.status')}>
                <Select
                  options={APPLICATION_STATUS_OPTIONS.map((item) => ({
                    value: item.value,
                    label: t(item.labelKey),
                  }))}
                />
              </Form.Item>
            )}
          </Col>
          {canManageTenant ? (
            <Col span={12}>
              <Form.Item
                name="ownerUserId"
                label={t('applications.field.ownerUserId')}
              >
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          ) : null}
          <Col span={12}>
            <Form.Item name="icon" label={t('applications.field.icon')}>
              <Input />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item
              name="description"
              label={t('applications.field.description')}
            >
              <Input.TextArea rows={2} />
            </Form.Item>
          </Col>
          {external ? (
            <>
              <Col span={12}>
                <Form.Item
                  name="entryMode"
                  label={t('applications.field.entryMode')}
                >
                  <Select
                    options={APPLICATION_ENTRY_MODE_OPTIONS.map((item) => ({
                      value: item.value,
                      label: t(item.labelKey),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="appVersion"
                  label={t('applications.field.appVersion')}
                >
                  <Input />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="entryUrl"
                  label={t('applications.field.entryUrl')}
                  rules={[{ required: true }]}
                >
                  <Input placeholder="https://app.example.com/" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="activeRule"
                  label={t('applications.field.activeRule')}
                  extra={t('applications.field.activeRuleHint')}
                  rules={[
                    {
                      pattern: /^\/apps\/[a-z0-9-]+$/,
                      message: t('applications.activeRulePattern'),
                    },
                  ]}
                >
                  <Input placeholder="/apps/your-app" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="compatibleAs"
                  label={t('applications.field.compatibleAs')}
                >
                  <Input placeholder=">=1.0.0" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="allowedOrigins"
                  label={t('applications.field.allowedOrigins')}
                >
                  <Input placeholder="http://localhost:8001" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="healthUrl"
                  label={t('applications.field.healthUrl')}
                >
                  <Input />
                </Form.Item>
              </Col>
            </>
          ) : null}
          <Col span={24}>
            <Form.Item name="remark" label={t('applications.field.remark')}>
              <Input.TextArea rows={2} />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item name="config" label={t('applications.field.config')}>
              <Input.TextArea rows={3} placeholder="{}" />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  );
}
