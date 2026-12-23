import { useIntl } from '@umijs/max';
import { DatePicker, Form, Input, Modal } from 'antd';
import dayjs from 'dayjs';
import { useEffect } from 'react';
import type { ProjectVO } from '@/services/agentSphere/project';

export interface ProjectFormValues {
  name: string;
  description?: string;
  startDate?: dayjs.Dayjs;
  endDate?: dayjs.Dayjs;
}

export function ProjectFormModal({
  open,
  editing,
  saving,
  onCancel,
  onSubmit,
}: {
  open: boolean;
  editing: ProjectVO | null;
  saving: boolean;
  onCancel: () => void;
  onSubmit: (payload: {
    name: string;
    description?: string;
    startDate?: string;
    endDate?: string;
  }) => void;
}) {
  const intl = useIntl();
  const [form] = Form.useForm<ProjectFormValues>();

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue({
        name: editing.name,
        description: editing.description,
        startDate: editing.startDate ? dayjs(editing.startDate) : undefined,
        endDate: editing.endDate ? dayjs(editing.endDate) : undefined,
      });
    }
  }, [open, editing, form]);

  const submit = async () => {
    const values = await form.validateFields();
    onSubmit({
      name: values.name,
      description: values.description,
      startDate: values.startDate
        ? values.startDate.format('YYYY-MM-DD')
        : undefined,
      endDate: values.endDate ? values.endDate.format('YYYY-MM-DD') : undefined,
    });
  };

  return (
    <Modal
      className="project-modal c-end-form-modal"
      open={open}
      title={intl.formatMessage({
        id: editing ? 'projects.editProject' : 'projects.create',
      })}
      okText={intl.formatMessage({ id: 'projects.save' })}
      cancelText={intl.formatMessage({ id: 'projects.cancel' })}
      confirmLoading={saving}
      destroyOnHidden
      onCancel={onCancel}
      onOk={() => void submit()}
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label={intl.formatMessage({ id: 'projects.name' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'common.required' }),
            },
          ]}
        >
          <Input maxLength={128} />
        </Form.Item>
        <Form.Item
          name="description"
          label={intl.formatMessage({ id: 'projects.description' })}
        >
          <Input.TextArea rows={3} maxLength={512} />
        </Form.Item>
        <Form.Item
          name="startDate"
          label={intl.formatMessage({ id: 'projects.startDate' })}
        >
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          name="endDate"
          label={intl.formatMessage({ id: 'projects.endDate' })}
        >
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>
        <div className="project-form-hint">
          {intl.formatMessage({ id: 'projects.projectKeyAuto' })}
        </div>
      </Form>
    </Modal>
  );
}
