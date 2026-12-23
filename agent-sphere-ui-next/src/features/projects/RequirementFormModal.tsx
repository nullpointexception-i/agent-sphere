import { useIntl } from '@umijs/max';
import { DatePicker, Form, Input, InputNumber, Modal, Select } from 'antd';
import dayjs from 'dayjs';
import { useEffect } from 'react';
import {
  PROJECT_WORKSPACE_LIMITS,
  REQUIREMENT_STATUS_LIST,
} from '@/constants/project';
import type {
  ProjectMemberVO,
  ProjectVO,
  RequirementVO,
} from '@/services/agentSphere/project';
import { requirementStatusLabel } from './labels';

export interface RequirementFormValues {
  projectId?: number;
  title: string;
  description?: string;
  status?: string;
  priority?: number | null;
  assigneeUserId?: number | null;
  dateRange?: [dayjs.Dayjs | null, dayjs.Dayjs | null] | null;
}

export interface RequirementFormPayload {
  title: string;
  description?: string;
  status?: string;
  priority?: number;
  assigneeUserId?: number;
  startDate?: string;
  dueDate?: string;
}

export function RequirementFormModal({
  open,
  editing,
  projects,
  members,
  defaultProjectId,
  saving,
  onProjectChange,
  onCancel,
  onSubmit,
}: {
  open: boolean;
  editing: RequirementVO | null;
  projects: ProjectVO[];
  members: ProjectMemberVO[];
  defaultProjectId?: number;
  saving: boolean;
  onProjectChange: (projectId?: number) => void;
  onCancel: () => void;
  onSubmit: (payload: RequirementFormPayload, projectId?: number) => void;
}) {
  const intl = useIntl();
  const [form] = Form.useForm<RequirementFormValues>();

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue({
        title: editing.title,
        description: editing.description,
        status: editing.status,
        priority: editing.priority,
        assigneeUserId: editing.assigneeUserId,
        dateRange:
          editing.startDate || editing.dueDate
            ? [
                editing.startDate ? dayjs(editing.startDate) : null,
                editing.dueDate ? dayjs(editing.dueDate) : null,
              ]
            : null,
      });
    } else {
      form.setFieldsValue({ projectId: defaultProjectId });
      onProjectChange(defaultProjectId);
    }
  }, [open, editing, defaultProjectId, form, onProjectChange]);

  const submit = async () => {
    const values = await form.validateFields();
    const [startDate, dueDate] = values.dateRange ?? [null, null];
    onSubmit(
      {
        title: values.title,
        description: values.description,
        status: values.status,
        priority: values.priority ?? undefined,
        assigneeUserId: values.assigneeUserId ?? undefined,
        startDate: startDate ? startDate.format('YYYY-MM-DD') : undefined,
        dueDate: dueDate ? dueDate.format('YYYY-MM-DD') : undefined,
      },
      values.projectId,
    );
  };

  return (
    <Modal
      className="project-modal requirement-form-modal c-end-form-modal"
      width={PROJECT_WORKSPACE_LIMITS.FORM_MODAL_WIDTH}
      centered
      open={open}
      title={
        <div className="project-modal-title">
          <span>
            {intl.formatMessage({
              id: editing
                ? 'projects.editRequirement'
                : 'projects.newRequirement',
            })}
          </span>
          <span className="project-modal-subtitle">
            {intl.formatMessage({ id: 'projects.requirementFormHint' })}
          </span>
        </div>
      }
      okText={intl.formatMessage({ id: 'projects.save' })}
      cancelText={intl.formatMessage({ id: 'projects.cancel' })}
      confirmLoading={saving}
      destroyOnHidden
      onCancel={onCancel}
      onOk={() => void submit()}
    >
      <Form form={form} layout="vertical" className="project-modal-form">
        <div className="project-form-grid">
          <Form.Item
            name="title"
            className="project-form-span-2"
            label={intl.formatMessage({ id: 'projects.requirementTitle' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'common.required' }),
              },
            ]}
          >
            <Input maxLength={256} />
          </Form.Item>
          <Form.Item
            name="description"
            className="project-form-span-2"
            label={intl.formatMessage({ id: 'projects.description' })}
          >
            <Input.TextArea rows={3} maxLength={4000} />
          </Form.Item>
          {!editing ? (
            <Form.Item
              name="projectId"
              label={intl.formatMessage({ id: 'projects.requirementProject' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({ id: 'projects.selectProject' }),
                },
              ]}
            >
              <Select
                options={projects.map((project) => ({
                  value: project.id,
                  label: project.name,
                }))}
                onChange={(value?: number) => onProjectChange(value)}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="status"
              label={intl.formatMessage({ id: 'projects.status' })}
            >
              <Select
                options={REQUIREMENT_STATUS_LIST.map((status) => ({
                  value: status,
                  label: requirementStatusLabel(intl, status),
                }))}
              />
            </Form.Item>
          )}
          <Form.Item
            name="priority"
            label={intl.formatMessage({ id: 'projects.priority' })}
          >
            <InputNumber min={0} max={100} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="assigneeUserId"
            className="project-form-span-2"
            label={intl.formatMessage({ id: 'projects.assignee' })}
          >
            <Select
              allowClear
              options={members.map((member) => ({
                value: member.userId,
                label: member.displayName || `#${member.userId}`,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="dateRange"
            className="project-form-span-2"
            label={intl.formatMessage({ id: 'projects.dateRange' })}
          >
            <DatePicker.RangePicker
              allowEmpty={[true, true]}
              format="YYYY-MM-DD"
              style={{ width: '100%' }}
              placeholder={[
                intl.formatMessage({ id: 'projects.startDate' }),
                intl.formatMessage({ id: 'projects.dueDate' }),
              ]}
            />
          </Form.Item>
          {!editing ? (
            <div className="project-form-hint project-form-span-2">
              {intl.formatMessage({ id: 'projects.requirementKeyAuto' })}
            </div>
          ) : null}
        </div>
      </Form>
    </Modal>
  );
}
