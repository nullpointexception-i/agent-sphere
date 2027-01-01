import {
  AppstoreOutlined,
  DeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Alert,
  App as AntApp,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import {
  APPLICATION_ENTRY_MODE,
  APPLICATION_STATUS,
  APPLICATION_TYPE,
  APPLICATION_TYPE_OPTIONS,
  RESOURCE_SCOPE,
  RESOURCE_SCOPE_LABEL_KEYS,
  RESOURCE_SCOPE_UNKNOWN_LABEL_KEY,
} from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { ApplicationSigningSettings } from './ApplicationSigningSettings';
import { AppIconUpload } from './components/AppIconUpload';
import {
  ACTIVE_RULE_PATTERN,
  APP_KEY_PATTERN,
  APPLICATION_OWNER_SCOPE_OPTIONS,
  APPLICATION_STATUS_OPTIONS,
  applicationTypeLabelKey,
  buildApplicationPayload,
  CUSTOM_ENTRY_MODE_OPTIONS,
  createEmptyMcpConfig,
  DEFAULT_SORT_ORDER,
  EXTERNAL_ENTRY_MODE_OPTIONS,
  emptyApplicationConfigForm,
  entryModeLabelKey,
  FIELD_LIMITS,
  MCP_AUTH_MODE_OPTIONS,
  MCP_SERVER_TYPE_OPTIONS,
  normalizeApplicationOwnerScope,
  type ParsedApplicationConfig,
  parseApplicationConfig,
  RESERVED_APP_KEY_PREFIX,
  serializeApplicationConfig,
  statusValueLabelKey,
} from './model';
import type {
  ApplicationConfigFormValues,
  ApplicationFormValues,
  ApplicationVO,
} from './types';

interface ApplicationFormModalProps {
  open: boolean;
  app: ApplicationVO | null;
  allowedOwnerScopes: string[];
  onClose: () => void;
  onSaved: () => void;
}

interface ApplicationFormModalValues extends ApplicationFormValues {
  configForm?: ApplicationConfigFormValues;
}

export function ApplicationFormModal({
  open,
  app,
  allowedOwnerScopes,
  onClose,
  onSaved,
}: ApplicationFormModalProps) {
  const intl = useIntl();
  const { permissions } = useAuth();
  const canManageTenant = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_TENANT_MANAGE,
  );
  const { message } = AntApp.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [legacyConfigInvalid, setLegacyConfigInvalid] = useState(false);
  const parsedConfigRef = useRef<ParsedApplicationConfig>(
    parseApplicationConfig(null),
  );
  const watchedAppType = Form.useWatch('appType', form) as string | undefined;
  const currentAppType =
    watchedAppType || app?.appType || APPLICATION_TYPE.CUSTOM;
  const external = currentAppType === APPLICATION_TYPE.EXTERNAL;

  const scopeOptions = useMemo(() => {
    const scopes = allowedOwnerScopes.length
      ? allowedOwnerScopes
      : APPLICATION_OWNER_SCOPE_OPTIONS;
    return Array.from(new Set(scopes)).map((item) => ({
      value: item,
      label: intl.formatMessage({
        id: RESOURCE_SCOPE_LABEL_KEYS[item] ?? RESOURCE_SCOPE_UNKNOWN_LABEL_KEY,
      }),
    }));
  }, [allowedOwnerScopes, intl]);
  const defaultOwnerScope = scopeOptions[0]?.value ?? RESOURCE_SCOPE.USER;

  const entryModeOptions = (
    external ? EXTERNAL_ENTRY_MODE_OPTIONS : CUSTOM_ENTRY_MODE_OPTIONS
  ).map((item) => ({
    value: item,
    label: intl.formatMessage({ id: entryModeLabelKey(item) }),
  }));

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    const parsed = parseApplicationConfig(app?.config);
    parsedConfigRef.current = parsed;
    setLegacyConfigInvalid(Boolean(parsed.invalid));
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
        ownerScope:
          normalizeApplicationOwnerScope(app.ownerScope) ?? defaultOwnerScope,
        sortOrder: app.sortOrder ?? DEFAULT_SORT_ORDER,
        status: app.status || APPLICATION_STATUS.ACTIVE,
        remark: app.remark,
        configForm: parsed.form,
      });
    } else {
      form.setFieldsValue({
        appType: APPLICATION_TYPE.CUSTOM,
        entryMode: APPLICATION_ENTRY_MODE.WORKBENCH,
        ownerScope: defaultOwnerScope,
        sortOrder: DEFAULT_SORT_ORDER,
        status: APPLICATION_STATUS.ACTIVE,
        configForm: emptyApplicationConfigForm(),
      });
    }
  }, [app, defaultOwnerScope, form, open]);

  const submit = async () => {
    try {
      const values =
        (await form.validateFields()) as ApplicationFormModalValues;
      const config = serializeApplicationConfig(
        values.configForm,
        parsedConfigRef.current,
        { includeSceneId: Boolean(app) },
      );
      const payload = buildApplicationPayload({ ...values, config }, app);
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

  const scopeHintId = app
    ? 'apps.scopeImmutableHint'
    : defaultOwnerScope === RESOURCE_SCOPE.USER && scopeOptions.length <= 1
      ? 'apps.scopePersonalHint'
      : 'apps.scopeSharedHint';
  const title = intl.formatMessage({
    id: app ? 'apps.editApp' : 'apps.createApp',
  });
  const subtitle = intl.formatMessage({
    id: app ? 'apps.formSubtitleEdit' : 'apps.formSubtitleCreate',
  });

  return (
    <Modal
      open={open}
      title={
        <div className="c-end-modal-title">
          <span className="c-end-modal-title-icon">
            <AppstoreOutlined />
          </span>
          <span className="c-end-modal-title-copy">
            <strong>{title}</strong>
            <span>{subtitle}</span>
          </span>
        </div>
      }
      className="c-end-form-modal app-form-modal"
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'apps.save' })}
      cancelText={intl.formatMessage({ id: 'apps.cancel' })}
      width={760}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" className="c-end-form">
        <section className="c-end-form-section">
          <div className="c-end-form-section-title">
            {intl.formatMessage({ id: 'apps.sectionBasic' })}
          </div>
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
            <Input.TextArea
              rows={2}
              maxLength={FIELD_LIMITS.description}
              placeholder={intl.formatMessage({
                id: 'apps.descriptionPlaceholder',
              })}
            />
          </Form.Item>
        </section>

        <section className="c-end-form-section">
          <div className="c-end-form-section-title">
            {intl.formatMessage({ id: 'apps.sectionEntry' })}
          </div>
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
              name="ownerScope"
              label={intl.formatMessage({ id: 'resources.scope.label' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({ id: 'apps.fieldRequired' }),
                },
              ]}
              extra={intl.formatMessage({ id: scopeHintId })}
            >
              <Select
                options={scopeOptions}
                disabled={Boolean(app) || scopeOptions.length <= 1}
              />
            </Form.Item>
            <Form.Item
              name="sortOrder"
              label={intl.formatMessage({ id: 'apps.sortOrder' })}
            >
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>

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
                >
                  <Input
                    maxLength={FIELD_LIMITS.entryUrl}
                    placeholder={intl.formatMessage({
                      id: 'apps.entryUrlPlaceholder',
                    })}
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
              <AppIconUpload />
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
                    label: intl.formatMessage({
                      id: statusValueLabelKey(item),
                    }),
                  }))}
                />
              </Form.Item>
            ) : null}
          </div>
        </section>

        <section className="c-end-form-section">
          <div className="c-end-form-section-title">
            {intl.formatMessage({ id: 'apps.sectionAdvanced' })}
          </div>
          <Form.Item
            name="remark"
            label={intl.formatMessage({ id: 'apps.remark' })}
          >
            <Input maxLength={FIELD_LIMITS.remark} />
          </Form.Item>
          {legacyConfigInvalid ? (
            <Alert
              className="app-config-legacy-alert"
              type="warning"
              showIcon
              message={intl.formatMessage({ id: 'apps.configLegacyInvalid' })}
            />
          ) : null}
          <div className="form-grid two">
            <Form.Item
              name={['configForm', 'apiBase']}
              label={intl.formatMessage({ id: 'apps.configApiBase' })}
            >
              <Input
                placeholder={intl.formatMessage({
                  id: 'apps.configApiBasePlaceholder',
                })}
              />
            </Form.Item>
            {app ? (
              <Form.Item
                name={['configForm', 'sceneId']}
                label={intl.formatMessage({ id: 'apps.configSceneId' })}
                extra={intl.formatMessage({ id: 'apps.configSceneIdHint' })}
              >
                <InputNumber min={1} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            ) : null}
          </div>

          {open && app && external && canManageTenant ? (
            <Form.Item>
              <ApplicationSigningSettings appId={app.id} />
            </Form.Item>
          ) : null}
          <div className="app-config-mcp-head">
            <div>
              <div className="app-config-mcp-title">
                {intl.formatMessage({ id: 'apps.configMcp' })}
              </div>
              <div className="app-config-mcp-hint">
                {intl.formatMessage({ id: 'apps.configMcpHint' })}
              </div>
            </div>
          </div>
          <Form.List name={['configForm', 'mcp']}>
            {(fields, { add, remove }) => (
              <div className="app-config-mcp-list">
                {fields.map((field) => (
                  <div className="app-config-mcp-card" key={field.key}>
                    <div className="app-config-mcp-row">
                      <Form.Item
                        name={[field.name, 'key']}
                        label={intl.formatMessage({
                          id: 'apps.configMcpKey',
                        })}
                        rules={[
                          {
                            required: true,
                            whitespace: true,
                            message: intl.formatMessage({
                              id: 'apps.fieldRequired',
                            }),
                          },
                        ]}
                      >
                        <Input placeholder="insight" />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'serverType']}
                        label={intl.formatMessage({
                          id: 'apps.configMcpServerType',
                        })}
                      >
                        <Select
                          options={MCP_SERVER_TYPE_OPTIONS.map((value) => ({
                            value,
                            label: intl.formatMessage({
                              id: `apps.configMcpServerType.${value}`,
                            }),
                          }))}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'authMode']}
                        label={intl.formatMessage({
                          id: 'apps.configMcpAuthMode',
                        })}
                      >
                        <Select
                          options={MCP_AUTH_MODE_OPTIONS.map((value) => ({
                            value,
                            label: intl.formatMessage({
                              id: `apps.configMcpAuthMode.${value}`,
                            }),
                          }))}
                        />
                      </Form.Item>
                      <button
                        type="button"
                        className="app-config-mcp-remove"
                        aria-label={intl.formatMessage({
                          id: 'apps.configMcpRemove',
                        })}
                        title={intl.formatMessage({
                          id: 'apps.configMcpRemove',
                        })}
                        onClick={() => remove(field.name)}
                      >
                        <DeleteOutlined />
                      </button>
                    </div>
                    <Form.Item
                      name={[field.name, 'serverUrl']}
                      label={intl.formatMessage({
                        id: 'apps.configMcpServerUrl',
                      })}
                      rules={[
                        {
                          required: true,
                          whitespace: true,
                          message: intl.formatMessage({
                            id: 'apps.fieldRequired',
                          }),
                        },
                      ]}
                    >
                      <Input
                        placeholder={intl.formatMessage({
                          id: 'apps.configMcpServerUrlPlaceholder',
                        })}
                      />
                    </Form.Item>
                  </div>
                ))}
                {!fields.length ? (
                  <div className="app-config-mcp-empty">
                    {intl.formatMessage({ id: 'apps.configMcpEmpty' })}
                  </div>
                ) : null}
                <button
                  type="button"
                  className="app-config-mcp-add"
                  onClick={() => add(createEmptyMcpConfig())}
                >
                  <PlusOutlined />
                  <span>{intl.formatMessage({ id: 'apps.configMcpAdd' })}</span>
                </button>
              </div>
            )}
          </Form.List>
        </section>
      </Form>
    </Modal>
  );
}
