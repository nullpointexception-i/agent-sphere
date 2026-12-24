import { RobotOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Form, Input, InputNumber, Modal, Select, Switch } from 'antd';
import { useEffect, useState } from 'react';
import {
  ACTIVE_INPUT_MODE,
  COMPLETION_PROTOCOL,
  COMPLETION_PROTOCOL_OPTIONS,
} from '@/constants/status';
import type { SelectOption } from '@/features/chat/model';
import {
  INSTANCE_PURPOSE,
  INSTANCE_ROLE_LABEL_KEYS,
  PERSONAL_INSTANCE_ROLE,
  PERSONAL_INSTANCE_ROLES,
} from '../constants';
import { resolveInstancePurpose } from '../model';

interface InstanceEditorModalProps {
  open: boolean;
  editing: any | null;
  routeOptions: SelectOption[];
  submitting?: boolean;
  onCancel: () => void;
  onSubmit: (values: Record<string, any>) => Promise<void> | void;
}

export function InstanceEditorModal({
  open,
  editing,
  routeOptions,
  submitting = false,
  onCancel,
  onSubmit,
}: InstanceEditorModalProps) {
  const intl = useIntl();
  const [form] = Form.useForm();
  const [purpose, setPurpose] = useState<string>(INSTANCE_PURPOSE.ASSISTANT);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (editing) {
      const editingPurpose = resolveInstancePurpose(editing);
      setPurpose(editingPurpose);
      form.setFieldsValue({
        name: editing.name,
        description: editing.description,
        systemPrompt: editing.systemPrompt,
        customInstructions: editing.customInstructions,
        modelRouteId: editing.modelRouteId,
        businessType: editing.businessType,
        instancePurpose: editingPurpose,
        maxLoopCount: editing.maxLoopCount ?? 0,
        completionProtocol:
          editing.completionProtocol || COMPLETION_PROTOCOL.STRICT_FINISH,
        instanceRole: PERSONAL_INSTANCE_ROLE,
        activeInputMode: editing.activeInputMode || '',
        allowConsoleSession: editing.allowConsoleSession !== false,
        allowWidgetSession: Boolean(editing.allowWidgetSession),
        config: editing.config,
      });
    } else {
      setPurpose(INSTANCE_PURPOSE.ASSISTANT);
      form.setFieldsValue({
        instancePurpose: INSTANCE_PURPOSE.ASSISTANT,
        maxLoopCount: 0,
        completionProtocol: COMPLETION_PROTOCOL.STRICT_FINISH,
        instanceRole: PERSONAL_INSTANCE_ROLE,
        activeInputMode: '',
        allowConsoleSession: true,
        allowWidgetSession: false,
      });
    }
  }, [editing, open, form]);

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      await onSubmit(values);
    } catch {
      // Form validation errors are rendered inline by Form.Item.
    }
  };

  return (
    <Modal
      open={open}
      centered
      className="instance-editor-modal c-end-form-modal"
      title={
        <div className="instance-editor-modal-title">
          <span className="instance-editor-modal-title-icon">
            <RobotOutlined />
          </span>
          <div className="instance-editor-modal-heading">
            <strong>
              {intl.formatMessage({
                id: editing ? 'instances.editTitle' : 'instances.createTitle',
              })}
            </strong>
            <span>
              {editing?.name ||
                intl.formatMessage({ id: 'instances.description' })}
            </span>
          </div>
        </div>
      }
      onCancel={onCancel}
      onOk={() => void handleOk()}
      confirmLoading={submitting}
      okText={intl.formatMessage({ id: 'common.save' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      width={960}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        className="instance-editor-form"
        onValuesChange={(changed) => {
          if (!('instancePurpose' in changed)) return;
          const next = String(changed.instancePurpose || '');
          setPurpose(next);
          form.setFieldsValue({
            allowConsoleSession: next !== INSTANCE_PURPOSE.TASK,
            allowWidgetSession: false,
          });
        }}
      >
        <section className="instance-editor-section instance-editor-basic">
          <div className="instance-editor-section-title">
            <span className="instance-editor-section-mark" />
            <span>{intl.formatMessage({ id: 'instances.sectionBasic' })}</span>
          </div>
          <div className="instance-editor-basic-grid">
            <Form.Item
              name="name"
              label={intl.formatMessage({ id: 'common.name' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'settings.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={64} />
            </Form.Item>
            <Form.Item
              name="businessType"
              label={intl.formatMessage({ id: 'instances.businessType' })}
              rules={
                purpose === INSTANCE_PURPOSE.TASK
                  ? [
                      {
                        required: true,
                        whitespace: true,
                        message: intl.formatMessage({
                          id: 'instances.purposeTaskBusinessRequired',
                        }),
                      },
                    ]
                  : []
              }
            >
              <Input maxLength={64} />
            </Form.Item>
            <Form.Item
              name="description"
              label={intl.formatMessage({ id: 'common.description' })}
            >
              <Input maxLength={255} />
            </Form.Item>
          </div>
        </section>
        <div className="instance-editor-columns">
          <div className="instance-editor-column">
            <section className="instance-editor-section">
              <div className="instance-editor-section-title">
                <span className="instance-editor-section-mark" />
                <span>
                  {intl.formatMessage({ id: 'instances.sectionRuntime' })}
                </span>
              </div>
              <Form.Item
                name="modelRouteId"
                label={intl.formatMessage({ id: 'instances.modelRoute' })}
                className="instance-editor-route-field"
              >
                <Select
                  allowClear
                  options={routeOptions}
                  showSearch
                  optionFilterProp="label"
                  popupMatchSelectWidth={false}
                />
              </Form.Item>
              <div className="form-grid two">
                <Form.Item
                  name="instancePurpose"
                  label={intl.formatMessage({ id: 'instances.purpose' })}
                  extra={intl.formatMessage({ id: 'instances.purposeHint' })}
                >
                  <Select
                    options={[
                      {
                        value: INSTANCE_PURPOSE.ASSISTANT,
                        label: intl.formatMessage({
                          id: 'instances.purposeAssistant',
                        }),
                      },
                      {
                        value: INSTANCE_PURPOSE.TASK,
                        label: intl.formatMessage({
                          id: 'instances.purposeTask',
                        }),
                      },
                    ]}
                  />
                </Form.Item>
                <Form.Item
                  name="instanceRole"
                  label={intl.formatMessage({ id: 'instances.role' })}
                  extra={intl.formatMessage({ id: 'instances.roleChatOnly' })}
                >
                  <Select
                    disabled
                    options={PERSONAL_INSTANCE_ROLES.map((item) => ({
                      value: item,
                      label: intl.formatMessage({
                        id: INSTANCE_ROLE_LABEL_KEYS[item],
                      }),
                    }))}
                  />
                </Form.Item>
              </div>
              <div className="form-grid three">
                <Form.Item
                  name="maxLoopCount"
                  label={intl.formatMessage({ id: 'instances.maxLoopCount' })}
                >
                  <InputNumber min={0} max={2000} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item
                  name="completionProtocol"
                  label={intl.formatMessage({
                    id: 'instances.completionProtocol',
                  })}
                >
                  <Select
                    options={COMPLETION_PROTOCOL_OPTIONS.map((item) => ({
                      value: item,
                      label: intl.formatMessage({
                        id: `models.protocol.${item}`,
                      }),
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="activeInputMode"
                  label={intl.formatMessage({ id: 'chat.activeInputMode' })}
                >
                  <Select
                    options={[
                      {
                        value: '',
                        label: intl.formatMessage({
                          id: 'instances.inherit',
                        }),
                      },
                      {
                        value: ACTIVE_INPUT_MODE.APPEND,
                        label: intl.formatMessage({
                          id: 'chat.activeInputModeAppend',
                        }),
                      },
                      {
                        value: ACTIVE_INPUT_MODE.INTERRUPT,
                        label: intl.formatMessage({
                          id: 'chat.activeInputModeInterrupt',
                        }),
                      },
                    ]}
                  />
                </Form.Item>
              </div>
            </section>
            <section className="instance-editor-section">
              <div className="instance-editor-section-title">
                <span className="instance-editor-section-mark" />
                <span>
                  {intl.formatMessage({ id: 'instances.sectionAdvanced' })}
                </span>
              </div>
              <div className="instance-editor-switches">
                <div className="instance-editor-switch-card">
                  <span>
                    {intl.formatMessage({
                      id: 'instances.allowConsoleSession',
                    })}
                  </span>
                  <Form.Item
                    name="allowConsoleSession"
                    valuePropName="checked"
                    noStyle
                  >
                    <Switch />
                  </Form.Item>
                </div>
                <div className="instance-editor-switch-card">
                  <span>
                    {intl.formatMessage({
                      id: 'instances.allowWidgetSession',
                    })}
                  </span>
                  <Form.Item
                    name="allowWidgetSession"
                    valuePropName="checked"
                    noStyle
                  >
                    <Switch />
                  </Form.Item>
                </div>
              </div>
              <Form.Item
                name="config"
                label={intl.formatMessage({ id: 'settings.config' })}
              >
                <Input.TextArea
                  rows={2}
                  maxLength={8000}
                  className="mono-input"
                />
              </Form.Item>
            </section>
          </div>
          <div className="instance-editor-column">
            <section className="instance-editor-section instance-editor-prompts">
              <div className="instance-editor-section-title">
                <span className="instance-editor-section-mark" />
                <span>
                  {intl.formatMessage({ id: 'instances.sectionPrompts' })}
                </span>
              </div>
              <Form.Item
                name="systemPrompt"
                label={intl.formatMessage({ id: 'instances.systemPrompt' })}
              >
                <Input.TextArea rows={6} maxLength={5000} />
              </Form.Item>
              <Form.Item
                name="customInstructions"
                label={intl.formatMessage({
                  id: 'instances.customInstructions',
                })}
              >
                <Input.TextArea rows={5} maxLength={5000} />
              </Form.Item>
            </section>
          </div>
        </div>
      </Form>
    </Modal>
  );
}
