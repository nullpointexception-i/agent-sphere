import { useIntl } from '@umijs/max';
import { Button, Form, Input, Modal, Select } from 'antd';
import {
  DEVICE_CONNECTION_KIND,
  DEVICE_CONNECTION_KIND_OPTIONS,
} from '@/constants/status';
import { DEVICE_CONNECTION_KIND_LABEL_KEYS } from './desktopConstants';

export interface DeviceConnectionFormValues {
  name: string;
  connectionKind: string;
  deviceKey?: string;
}

export interface CreateDeviceConnectionModalProps {
  open: boolean;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (values: DeviceConnectionFormValues) => Promise<boolean>;
}

export function CreateDeviceConnectionModal({
  open,
  submitting,
  onCancel,
  onSubmit,
}: CreateDeviceConnectionModalProps) {
  const intl = useIntl();
  const [form] = Form.useForm<DeviceConnectionFormValues>();

  const submit = async () => {
    let values: DeviceConnectionFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const created = await onSubmit({
      name: values.name,
      connectionKind: values.connectionKind,
      deviceKey: values.deviceKey || undefined,
    });
    if (created) form.resetFields();
  };

  return (
    <Modal
      open={open}
      title={intl.formatMessage({ id: 'devices.createConnection' })}
      onCancel={onCancel}
      onOk={() => void submit()}
      okButtonProps={{ loading: submitting }}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ connectionKind: DEVICE_CONNECTION_KIND.OPENCODE }}
      >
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
          <Input maxLength={128} />
        </Form.Item>
        <Form.Item
          name="connectionKind"
          label={intl.formatMessage({ id: 'devices.connectionKind' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'settings.fieldRequired' }),
            },
          ]}
        >
          <Select
            options={DEVICE_CONNECTION_KIND_OPTIONS.map((item) => ({
              value: item,
              label: intl.formatMessage({
                id: DEVICE_CONNECTION_KIND_LABEL_KEYS[item],
              }),
            }))}
          />
        </Form.Item>
        <Form.Item
          name="deviceKey"
          label={intl.formatMessage({ id: 'devices.deviceKey' })}
        >
          <Input maxLength={64} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export interface IssuedTokenModalProps {
  token: string;
  onClose: () => void;
}

export function IssuedTokenModal({ token, onClose }: IssuedTokenModalProps) {
  const intl = useIntl();

  return (
    <Modal
      open={Boolean(token)}
      title={intl.formatMessage({ id: 'devices.tokenTitle' })}
      onCancel={onClose}
      footer={
        <Button type="primary" onClick={onClose}>
          {intl.formatMessage({ id: 'common.close' })}
        </Button>
      }
    >
      <p className="muted">
        {intl.formatMessage({ id: 'devices.tokenHint' })}
      </p>
      <pre className="code-output">{token}</pre>
    </Modal>
  );
}
