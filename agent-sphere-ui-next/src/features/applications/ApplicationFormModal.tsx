import { useIntl } from '@umijs/max';
import { App as AntApp, Form, Input, InputNumber, Modal, Select } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import {
  APPLICATION_ENTRY_MODE,
  APPLICATION_STATUS,
  APPLICATION_TYPE,
  APPLICATION_TYPE_OPTIONS,
  RESOURCE_SCOPE,
} from '@/constants/status';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import {
  ACTIVE_RULE_PATTERN,
  APP_KEY_PATTERN,
  APPLICATION_STATUS_OPTIONS,
  APPLICATION_VISIBILITY,
  APPLICATION_VISIBILITY_OPTIONS,
  applicationTypeLabelKey,
  buildApplicationPayload,
  CUSTOM_ENTRY_MODE_OPTIONS,
  DEFAULT_SORT_ORDER,
  EXTERNAL_ENTRY_MODE_OPTIONS,
  entryModeLabelKey,
  FIELD_LIMITS,
  isValidConfigJson,
  RESERVED_APP_KEY_PREFIX,
  statusValueLabelKey,
  visibilityLabelKey,
} from './model';
import type { ApplicationFormValues, ApplicationVO } from './types';

interface ApplicationFormModalProps {
  open: boolean;
  app: ApplicationVO | null;
  canManageTenant: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ApplicationFormModal({
  open,
  app,
  canManageTenant,
  onClose,
  onSaved,
}: ApplicationFormModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const orgContext = useCurrentOrgContext();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const watchedAppType = Form.useWatch('appType', form) as string | undefined;
  const watchedVisibility = Form.useWatch('visibility', form) as
    | string
    | undefined;
  const currentAppType =
    watchedAppType || app?.appType || APPLICATION_TYPE.CUSTOM;
  const external = currentAppType === APPLICATION_TYPE.EXTERNAL;

  const ownerScopeOptions = useMemo(() => {
    const scopes = orgContext.isPlatform
      ? [RESOURCE_SCOPE.PLATFORM]
      : orgContext.isOrganization
        ? [RESOURCE_SCOPE.ORGANIZATION]
        : [RESOURCE_SCOPE.ENTERPRISE];
    return scopes.map((item) => ({
      value: item,
      label: intl.formatMessage({ id: `apps.scope.${item}` }),
    }));
  }, [intl, orgContext.isOrganization, orgContext.isPlatform]);
  const defaultOwnerScope = ownerScopeOptions[0]?.value;

  const visibilityOptions = (
    canManageTenant
      ? APPLICATION_VISIBILITY_OPTIONS
      : [APPLICATION_VISIBILITY.PRIVATE]
  ).map((item) => ({
    value: item,
    label: intl.formatMessage({ id: visibilityLabelKey(item) }),
  }));

  const entryModeOptions = (
    external ? EXTERNAL_ENTRY_MODE_OPTIONS : CUSTOM_ENTRY_MODE_OPTIONS
  ).map((item) => ({
    value: item,
    label: intl.formatMessage({ id: entryModeLabelKey(item) }),
  }));

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (app) {
      form.setFieldsValue({
        appKey: app.appKey,
        name: app.name,
        description: app.description,
        icon: app.icon,
        appType: app.appType || APPLICATION_TYPE.CUSTOM,
        entryMode: app.entryMode || APPLICATION_ENTRY_MODE.WORKBENCH,
        entryUrl: app.entryUrl,
        activeRule: app.activeRule,
        visibility: app.visibility || APPLICATION_VISIBILITY.PRIVATE,
        ownerScope: app.ownerScope || defaultOwnerScope,
        sortOrder: app.sortOrder ?? DEFAULT_SORT_ORDER,
        status: app.status || APPLICATION_STATUS.ACTIVE,
        remark: app.remark,
        config: app.config ?? '',
      });
    } else {
      form.setFieldsValue({
        appType: APPLICATION_TYPE.CUSTOM,
        entryMode: APPLICATION_ENTRY_MODE.WORKBENCH,
        visibility: canManageTenant
          ? APPLICATION_VISIBILITY.TENANT
          : APPLICATION_VISIBILITY.PRIVATE,
        ownerScope: defaultOwnerScope,
        sortOrder: DEFAULT_SORT_ORDER,
        status: APPLICATION_STATUS.ACTIVE,
        config: '{}',
      });
    }
  }, [app, canManageTenant, defaultOwnerScope, form, open]);

  const submit = async () => {
    try {
      const values = (await form.validateFields()) as ApplicationFormValues;
      if (!isValidConfigJson(values.config)) {
        message.error(intl.formatMessage({ id: 'apps.configInvalid' }));
        return;
      }
      const payload = buildApplicationPayload(values, app);
      setSaving(true);
      if (app) {
        await applicationApi.manageUpdate(app.id, payload);
      } else {
        await applicationApi.manageCreate(payload);
      }
      message.success(
        intl.formatMessage({ id: app ? 'apps.updated' : 'apps.created' }),
      );
      onSaved();
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(error, intl.formatMessage({ id: 'apps.saveFailed' })),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={intl.formatMessage({
        id: app ? 'apps.editApp' : 'apps.createApp',
      })}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'apps.save' })}
      cancelText={intl.formatMessage({ id: 'apps.cancel' })}
      width={720}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <div className="form-grid two">
          <Form.Item
            name="appKey"
            label={intl.formatMessage({ id: 'apps.appKey' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'apps.fieldRequired' }),
              },
              {
                pattern: APP_KEY_PATTERN,
                message: intl.formatMessage({ id: 'apps.keyRule' }),
              },
              {
                validator: async (_: unknown, value?: string) => {
                  if (value?.startsWith(RESERVED_APP_KEY_PREFIX)) {
                    throw new Error(
                      intl.formatMessage({ id: 'apps.systemKeyReserved' }),
                    );
                  }
                },
              },
            ]}
          >
            <Input
              maxLength={FIELD_LIMITS.appKey}
              disabled={Boolean(app)}
              placeholder="insight"
            />
          </Form.Item>
          <Form.Item
            name="name"
            label={intl.formatMessage({ id: 'common.name' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'apps.fieldRequired' }),
              },
            ]}
          >
            <Input maxLength={FIELD_LIMITS.name} />
          </Form.Item>
        </div>

        <Form.Item
          name="description"
          label={intl.formatMessage({ id: 'common.description' })}
        >
          <Input.TextArea rows={2} maxLength={FIELD_LIMITS.description} />
        </Form.Item>

        <div className="form-grid three">
          <Form.Item
            name="appType"
            label={intl.formatMessage({ id: 'common.type' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'apps.fieldRequired' }),
              },
            ]}
          >
            <Select
              disabled={Boolean(app)}
              onChange={(next: string) => {
                if (next === APPLICATION_TYPE.EXTERNAL) {
                  form.setFieldsValue({
                    entryMode: APPLICATION_ENTRY_MODE.MICRO,
                  });
                } else {
                  form.setFieldsValue({
                    entryMode: APPLICATION_ENTRY_MODE.WORKBENCH,
                  });
                }
              }}
              options={APPLICATION_TYPE_OPTIONS.map((item) => ({
                value: item,
                label: intl.formatMessage({
                  id: applicationTypeLabelKey(item),
                }),
              }))}
            />
          </Form.Item>
          <Form.Item
            name="visibility"
            label={intl.formatMessage({ id: 'apps.visibility' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'apps.fieldRequired' }),
              },
            ]}
            extra={
              canManageTenant
                ? undefined
                : intl.formatMessage({ id: 'apps.visibilityHint' })
            }
          >
            <Select options={visibilityOptions} />
          </Form.Item>
          <Form.Item
            name="sortOrder"
            label={intl.formatMessage({ id: 'apps.sortOrder' })}
          >
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </div>

        {canManageTenant &&
        watchedVisibility === APPLICATION_VISIBILITY.TENANT ? (
          <Form.Item
            name="ownerScope"
            label={intl.formatMessage({ id: 'apps.ownerScope' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'apps.fieldRequired' }),
              },
            ]}
          >
            <Select options={ownerScopeOptions} />
          </Form.Item>
        ) : null}

        {external ? (
          <>
            <div className="form-grid two">
              <Form.Item
                name="entryMode"
                label={intl.formatMessage({ id: 'apps.entryMode' })}
                rules={[
                  {
                    required: true,
                    message: intl.formatMessage({ id: 'apps.fieldRequired' }),
                  },
                ]}
              >
                <Select options={entryModeOptions} />
              </Form.Item>
              <Form.Item
                name="entryUrl"
                label={intl.formatMessage({ id: 'apps.entryUrl' })}
                rules={[
                  {
                    required: true,
                    message: intl.formatMessage({
                      id: 'apps.entryUrlRequired',
                    }),
                  },
                  {
                    type: 'url',
                    message: intl.formatMessage({ id: 'apps.entryUrlInvalid' }),
                  },
                ]}
              >
                <Input
                  maxLength={FIELD_LIMITS.entryUrl}
                  placeholder="https://app.example.com"
                />
              </Form.Item>
            </div>
            <Form.Item
              name="activeRule"
              label={intl.formatMessage({ id: 'apps.activeRule' })}
              rules={[
                {
                  pattern: ACTIVE_RULE_PATTERN,
                  message: intl.formatMessage({ id: 'apps.activeRuleRule' }),
                },
              ]}
            >
              <Input
                maxLength={FIELD_LIMITS.activeRule}
                placeholder="/apps/example"
              />
            </Form.Item>
          </>
        ) : null}

        <div className="form-grid two">
          <Form.Item
            name="icon"
            label={intl.formatMessage({ id: 'apps.icon' })}
          >
            <Input maxLength={FIELD_LIMITS.icon} />
          </Form.Item>
          {!app ? (
            <Form.Item
              name="status"
              label={intl.formatMessage({ id: 'common.status' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({ id: 'apps.fieldRequired' }),
                },
              ]}
            >
              <Select
                options={APPLICATION_STATUS_OPTIONS.map((item) => ({
                  value: item,
                  label: intl.formatMessage({ id: statusValueLabelKey(item) }),
                }))}
              />
            </Form.Item>
          ) : null}
        </div>

        <Form.Item
          name="remark"
          label={intl.formatMessage({ id: 'apps.remark' })}
        >
          <Input maxLength={FIELD_LIMITS.remark} />
        </Form.Item>

        <Form.Item
          name="config"
          label={intl.formatMessage({ id: 'apps.config' })}
          rules={[
            {
              validator: async (_: unknown, value?: string) => {
                if (!isValidConfigJson(value)) {
                  throw new Error(
                    intl.formatMessage({ id: 'apps.configInvalid' }),
                  );
                }
              },
            },
          ]}
        >
          <Input.TextArea rows={4} className="mono-input" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
