import { ClockCircleOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import type { TaskAutomationVO } from '@/services/agentSphere/tasks';
import { tasksApi } from '@/services/agentSphere/tasks';
import { toErrorMessage } from '@/services/http';
import {
  TASK_AUTOMATION_FIELD_LIMITS,
  TASK_AUTOMATION_LIMITS,
} from '../constants';
import {
  automationToEditorValues,
  buildAutomationUpdatePayload,
  normalizeDateTimeInput,
  normalizeFireTimes,
} from '../model';
import '../tasks.css';

interface AutomationFormValues {
  name?: string;
  prompt?: string;
  cron?: string;
  timezone?: string;
  maxRuns?: number | null;
  endAt?: Dayjs | null;
}

export interface AutomationEditorModalProps {
  open: boolean;
  automation: TaskAutomationVO | null;
  onCancel: () => void;
  onSaved: (updated: TaskAutomationVO) => void;
}

function formatEndAtValue(value: AutomationFormValues['endAt']): string | null {
  if (!value) return null;
  if (typeof value === 'object' && typeof value.format === 'function') {
    return value.format(TASK_AUTOMATION_LIMITS.END_AT_FORMAT);
  }
  const normalized = normalizeDateTimeInput(value);
  return normalized || null;
}

export function AutomationEditorModal({
  open,
  automation,
  onCancel,
  onSaved,
}: AutomationEditorModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [form] = Form.useForm<AutomationFormValues>();
  const [previewing, setPreviewing] = useState(false);
  const [previewTimes, setPreviewTimes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const values = automationToEditorValues(automation);
    const endAtText = normalizeDateTimeInput(values.endAt);
    const endAt = endAtText ? dayjs(endAtText) : null;
    form.resetFields();
    form.setFieldsValue({
      name: values.name ?? '',
      prompt: values.prompt ?? '',
      cron: values.cron ?? '',
      timezone: values.timezone || TASK_AUTOMATION_LIMITS.DEFAULT_TIMEZONE,
      maxRuns: values.maxRuns ?? null,
      endAt: endAt?.isValid() ? endAt : null,
    });
    setPreviewTimes([]);
  }, [open, automation?.id, automation?.updatedAt, form]);

  const handlePreview = async () => {
    let values: AutomationFormValues;
    try {
      values = await form.validateFields(['cron', 'timezone']);
    } catch {
      return;
    }
    setPreviewing(true);
    try {
      const response = await tasksApi.taskAutomations.preview({
        cron: String(values.cron ?? '').trim(),
        timezone:
          String(values.timezone ?? '').trim() ||
          TASK_AUTOMATION_LIMITS.DEFAULT_TIMEZONE,
        count: TASK_AUTOMATION_LIMITS.PREVIEW_COUNT,
      });
      setPreviewTimes(normalizeFireTimes(response?.nextFireTimes));
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'tasks.editor.previewFailed' }),
        ),
      );
    } finally {
      setPreviewing(false);
    }
  };

  const handleSave = async () => {
    if (!automation || saving) return;
    let values: AutomationFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      const payload = buildAutomationUpdatePayload({
        name: values.name,
        prompt: values.prompt,
        cron: values.cron,
        timezone: values.timezone,
        maxRuns: values.maxRuns ?? null,
        endAt: formatEndAtValue(values.endAt),
      });
      const updated = await tasksApi.taskAutomations.update(
        automation.id,
        payload,
      );
      message.success(intl.formatMessage({ id: 'tasks.editor.saved' }));
      onSaved(updated ?? { ...automation, ...payload });
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'tasks.editor.saveFailed' }),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      className="tasks-editor-modal c-end-form-modal"
      open={open}
      title={
        <div className="c-end-modal-title">
          <span className="c-end-modal-title-icon">
            <ClockCircleOutlined />
          </span>
          <div className="c-end-modal-title-copy">
            <strong>{intl.formatMessage({ id: 'tasks.editor.title' })}</strong>
            <span>{intl.formatMessage({ id: 'tasks.editor.subtitle' })}</span>
          </div>
        </div>
      }
      okText={intl.formatMessage({ id: 'tasks.editor.save' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      confirmLoading={saving}
      destroyOnHidden
      onCancel={onCancel}
      onOk={() => void handleSave()}
    >
      <Form
        form={form}
        layout="vertical"
        className="tasks-editor"
        onValuesChange={(changed) => {
          if ('cron' in changed || 'timezone' in changed) {
            setPreviewTimes([]);
          }
        }}
      >
        <div className="c-end-form-section">
          <div className="c-end-form-section-title">
            {intl.formatMessage({ id: 'tasks.editor.basicSection' })}
          </div>
          <Form.Item
            name="name"
            label={intl.formatMessage({ id: 'tasks.editor.name' })}
            rules={[
              {
                required: true,
                whitespace: true,
                message: intl.formatMessage({
                  id: 'tasks.editor.nameRequired',
                }),
              },
            ]}
          >
            <Input maxLength={TASK_AUTOMATION_FIELD_LIMITS.NAME_MAX} />
          </Form.Item>
          <Form.Item
            name="prompt"
            label={intl.formatMessage({ id: 'tasks.editor.prompt' })}
            rules={[
              {
                required: true,
                whitespace: true,
                message: intl.formatMessage({
                  id: 'tasks.editor.promptRequired',
                }),
              },
            ]}
          >
            <Input.TextArea
              rows={4}
              maxLength={TASK_AUTOMATION_FIELD_LIMITS.PROMPT_MAX}
            />
          </Form.Item>
        </div>

        <div className="c-end-form-section">
          <div className="c-end-form-section-title">
            {intl.formatMessage({ id: 'tasks.editor.scheduleSection' })}
          </div>
          <div className="tasks-editor-grid">
            <Form.Item
              name="cron"
              label={intl.formatMessage({ id: 'tasks.editor.cron' })}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: intl.formatMessage({
                    id: 'tasks.editor.cronRequired',
                  }),
                },
              ]}
            >
              <Input
                maxLength={TASK_AUTOMATION_FIELD_LIMITS.CRON_MAX}
                placeholder={intl.formatMessage({
                  id: 'tasks.editor.cronPlaceholder',
                })}
              />
            </Form.Item>
            <Form.Item
              name="timezone"
              label={intl.formatMessage({ id: 'tasks.editor.timezone' })}
            >
              <Input
                maxLength={TASK_AUTOMATION_FIELD_LIMITS.TIMEZONE_MAX}
                placeholder={intl.formatMessage({
                  id: 'tasks.editor.timezonePlaceholder',
                })}
              />
            </Form.Item>
            <Form.Item
              name="maxRuns"
              label={intl.formatMessage({ id: 'tasks.editor.maxRuns' })}
            >
              <InputNumber
                min={1}
                precision={0}
                style={{ width: '100%' }}
                placeholder={intl.formatMessage({
                  id: 'tasks.editor.maxRunsPlaceholder',
                })}
              />
            </Form.Item>
            <Form.Item
              name="endAt"
              label={intl.formatMessage({ id: 'tasks.editor.endAt' })}
            >
              <DatePicker
                showTime
                style={{ width: '100%' }}
                placeholder={intl.formatMessage({
                  id: 'tasks.editor.endAtPlaceholder',
                })}
              />
            </Form.Item>
          </div>
          <div className="tasks-editor-hint">
            {intl.formatMessage({ id: 'tasks.editor.clearHint' })}
          </div>
        </div>

        <div className="tasks-editor-preview">
          <div className="tasks-editor-preview-head">
            <span className="tasks-editor-preview-title">
              {intl.formatMessage({ id: 'tasks.editor.previewTitle' })}
            </span>
            <Button
              size="small"
              loading={previewing}
              onClick={() => void handlePreview()}
            >
              {intl.formatMessage({ id: 'tasks.editor.previewAction' })}
            </Button>
          </div>
          {previewTimes.length ? (
            <div className="tasks-editor-preview-list">
              {previewTimes.map((time) => (
                <span className="tasks-editor-preview-item" key={time}>
                  {time}
                </span>
              ))}
            </div>
          ) : (
            <div className="tasks-editor-preview-empty">
              {intl.formatMessage({ id: 'tasks.editor.previewEmpty' })}
            </div>
          )}
        </div>
      </Form>
    </Modal>
  );
}
