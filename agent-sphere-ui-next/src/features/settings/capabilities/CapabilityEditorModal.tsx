import { useIntl } from '@umijs/max';
import { App as AntApp, Form, Input, Modal, Select, Switch } from 'antd';
import { useEffect } from 'react';
import {
  ACCESS_MODE_LABEL_KEYS,
  ACCESS_MODE_OPTIONS,
  APPROVAL_SCOPE_LABEL_KEYS,
  APPROVAL_SCOPE_OPTIONS,
  CAPABILITY_LABEL_KEYS,
  CAPABILITY_TYPE,
  type CapabilityType,
  MCP_SERVER_TYPE_OPTIONS,
  SECURITY_LEVEL_LABEL_KEYS,
  SECURITY_LEVEL_OPTIONS,
} from '@/constants/status';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { toErrorMessage } from '@/services/http';
import { CAPABILITY_FORM_DEFAULTS } from './capabilities.constants';
import {
  buildCapabilityPayload,
  type CapabilityFormValues,
  type CapabilityRecord,
  parseSkillDefinition,
} from './model';

export interface CapabilityEditorModalProps {
  open: boolean;
  type: CapabilityType;
  record: CapabilityRecord | null;
  onCancel: () => void;
  onSaved: () => void;
}

function buildInitialValues(
  type: CapabilityType,
  record: CapabilityRecord | null,
): Record<string, unknown> {
  if (type === CAPABILITY_TYPE.MCP) {
    if (record) {
      return {
        name: record.name,
        description: record.description,
        serverUrl: record.serverUrl,
        serverType: record.serverType || CAPABILITY_FORM_DEFAULTS.serverType,
        authConfig: record.authConfig || '',
        capabilityKey: record.capabilityKey,
        compressEnabled: Boolean(record.compressEnabled),
        accessMode: record.accessMode || CAPABILITY_FORM_DEFAULTS.accessMode,
        securityLevel:
          record.securityLevel || CAPABILITY_FORM_DEFAULTS.securityLevel,
        approvalScope:
          record.approvalScope || CAPABILITY_FORM_DEFAULTS.approvalScope,
      };
    }
    return {
      serverType: CAPABILITY_FORM_DEFAULTS.serverType,
      compressEnabled: CAPABILITY_FORM_DEFAULTS.compressEnabled,
      accessMode: CAPABILITY_FORM_DEFAULTS.accessMode,
      securityLevel: CAPABILITY_FORM_DEFAULTS.securityLevel,
      approvalScope: CAPABILITY_FORM_DEFAULTS.approvalScope,
    };
  }
  if (type === CAPABILITY_TYPE.SKILL) {
    if (!record) return {};
    const definition = parseSkillDefinition(record.definition);
    return {
      name: record.name,
      description: record.description,
      promptTemplate: definition.promptTemplate,
      parameters: definition.parameters,
    };
  }
  if (record) {
    return {
      name: record.name,
      commandTemplate: record.commandTemplate,
      workingDir: record.workingDir,
      paramSchema: record.paramSchema,
      compressEnabled: Boolean(record.compressEnabled),
      accessMode: record.accessMode || CAPABILITY_FORM_DEFAULTS.accessMode,
      securityLevel:
        record.securityLevel || CAPABILITY_FORM_DEFAULTS.securityLevel,
      approvalScope:
        record.approvalScope || CAPABILITY_FORM_DEFAULTS.approvalScope,
    };
  }
  return {
    compressEnabled: CAPABILITY_FORM_DEFAULTS.compressEnabled,
    accessMode: CAPABILITY_FORM_DEFAULTS.accessMode,
    securityLevel: CAPABILITY_FORM_DEFAULTS.securityLevel,
    approvalScope: CAPABILITY_FORM_DEFAULTS.approvalScope,
  };
}

export function CapabilityEditorModal({
  open,
  type,
  record,
  onCancel,
  onSaved,
}: CapabilityEditorModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [form] = Form.useForm();

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(buildInitialValues(type, record));
  }, [open, type, record, form]);

  const submitEditor = async () => {
    if (type === CAPABILITY_TYPE.BUILTIN) return;
    try {
      const values = (await form.validateFields()) as CapabilityFormValues;
      const result = buildCapabilityPayload(type, values);
      if (!result.ok) {
        message.error(intl.formatMessage({ id: 'capabilities.invalidJson' }));
        return;
      }
      if (type === CAPABILITY_TYPE.MCP) {
        if (record?.id != null) {
          await capabilityApi.mcpUpdate(Number(record.id), result.payload);
        } else {
          await capabilityApi.mcpCreate(result.payload);
        }
      } else if (type === CAPABILITY_TYPE.SKILL) {
        if (record?.id != null) {
          await capabilityApi.skillUpdate(Number(record.id), result.payload);
        } else {
          await capabilityApi.skillCreate(result.payload);
        }
      } else {
        if (record?.id != null) {
          await capabilityApi.cliUpdate(Number(record.id), result.payload);
        } else {
          await capabilityApi.cliCreate(result.payload);
        }
      }
      message.success(intl.formatMessage({ id: 'settings.saved' }));
      onSaved();
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
      }
    }
  };

  return (
    <Modal
      className="c-end-form-modal capability-editor-modal"
      open={open}
      title={intl.formatMessage({
        id: record ? 'settings.editCapability' : 'settings.createCapability',
      })}
      onCancel={onCancel}
      onOk={() => void submitEditor()}
      width={640}
      destroyOnHidden
    >
      <div className="hint-banner">
        {intl.formatMessage(
          { id: 'settings.capabilityEditorType' },
          {
            type: intl.formatMessage({
              id: CAPABILITY_LABEL_KEYS[type],
            }),
          },
        )}
      </div>
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label={intl.formatMessage({ id: 'common.name' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'settings.fieldRequired' }),
            },
          ]}
        >
          <Input maxLength={64} />
        </Form.Item>
        <Form.Item
          name="description"
          label={intl.formatMessage({ id: 'common.description' })}
        >
          <Input.TextArea rows={2} maxLength={255} />
        </Form.Item>
        {type === CAPABILITY_TYPE.MCP ? (
          <>
            <div className="form-grid two">
              <Form.Item
                name="serverUrl"
                label={intl.formatMessage({ id: 'capabilities.serverUrl' })}
                rules={[
                  {
                    required: true,
                    message: intl.formatMessage({
                      id: 'settings.fieldRequired',
                    }),
                  },
                  {
                    type: 'url',
                    message: intl.formatMessage({
                      id: 'capabilities.urlInvalid',
                    }),
                  },
                ]}
              >
                <Input placeholder="https://mcp.example.com/sse" />
              </Form.Item>
              <Form.Item
                name="serverType"
                label={intl.formatMessage({ id: 'capabilities.serverType' })}
              >
                <Select
                  options={MCP_SERVER_TYPE_OPTIONS.map((item) => ({
                    value: item,
                    label: item,
                  }))}
                />
              </Form.Item>
            </div>
            <Form.Item
              name="capabilityKey"
              label={intl.formatMessage({ id: 'capabilities.capabilityKey' })}
            >
              <Input maxLength={64} />
            </Form.Item>
            <Form.Item
              name="authConfig"
              label={intl.formatMessage({ id: 'capabilities.authConfig' })}
            >
              <Input.TextArea rows={2} maxLength={5000} />
            </Form.Item>
          </>
        ) : null}
        {type === CAPABILITY_TYPE.SKILL ? (
          <>
            <Form.Item
              name="promptTemplate"
              label={intl.formatMessage({ id: 'capabilities.promptTemplate' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'settings.fieldRequired',
                  }),
                },
              ]}
            >
              <Input.TextArea rows={8} maxLength={100000} />
            </Form.Item>
            <Form.Item
              name="parameters"
              label={intl.formatMessage({ id: 'capabilities.parameters' })}
            >
              <Input.TextArea rows={3} className="mono-input" />
            </Form.Item>
          </>
        ) : null}
        {type === CAPABILITY_TYPE.CLI ? (
          <>
            <Form.Item
              name="commandTemplate"
              label={intl.formatMessage({
                id: 'capabilities.commandTemplate',
              })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'settings.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={500} className="mono-input" />
            </Form.Item>
            <Form.Item
              name="workingDir"
              label={intl.formatMessage({ id: 'capabilities.workingDir' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'settings.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={500} />
            </Form.Item>
            <Form.Item
              name="paramSchema"
              label={intl.formatMessage({ id: 'capabilities.paramSchema' })}
            >
              <Input.TextArea rows={3} className="mono-input" />
            </Form.Item>
          </>
        ) : null}
        {type !== CAPABILITY_TYPE.SKILL ? (
          <>
            <div className="form-grid three">
              <Form.Item
                name="accessMode"
                label={intl.formatMessage({ id: 'capabilities.accessMode' })}
              >
                <Select
                  options={ACCESS_MODE_OPTIONS.map((item) => ({
                    value: item,
                    label: intl.formatMessage({
                      id: ACCESS_MODE_LABEL_KEYS[item],
                    }),
                  }))}
                />
              </Form.Item>
              <Form.Item
                name="securityLevel"
                label={intl.formatMessage({ id: 'capabilities.securityLevel' })}
              >
                <Select
                  options={SECURITY_LEVEL_OPTIONS.map((item) => ({
                    value: item,
                    label: intl.formatMessage({
                      id: SECURITY_LEVEL_LABEL_KEYS[item],
                    }),
                  }))}
                />
              </Form.Item>
              <Form.Item
                name="approvalScope"
                label={intl.formatMessage({ id: 'capabilities.approvalScope' })}
              >
                <Select
                  options={APPROVAL_SCOPE_OPTIONS.map((item) => ({
                    value: item,
                    label: intl.formatMessage({
                      id: APPROVAL_SCOPE_LABEL_KEYS[item],
                    }),
                  }))}
                />
              </Form.Item>
            </div>
            <Form.Item
              name="compressEnabled"
              label={intl.formatMessage({ id: 'capabilities.compressEnabled' })}
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </>
        ) : null}
      </Form>
    </Modal>
  );
}
