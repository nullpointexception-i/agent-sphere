import { fireEvent, render, screen } from '@testing-library/react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
}));
jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('antd', () => {
  const React = require('react');
  const Modal = ({
    open,
    title,
    children,
  }: {
    open?: boolean;
    title?: any;
    children?: any;
  }) =>
    open
      ? React.createElement(
          'div',
          { role: 'dialog' },
          React.createElement('div', null, title),
          children,
        )
      : null;
  const Form: any = ({ children }: any) =>
    React.createElement('form', null, children);
  Form.useForm = () => [
    {
      resetFields: jest.fn(),
      setFieldsValue: jest.fn(),
      validateFields: jest.fn(async () => ({})),
    },
  ];
  Form.Item = ({
    children,
    label,
    extra,
  }: {
    children?: any;
    label?: any;
    extra?: any;
  }) =>
    React.createElement(
      'div',
      null,
      label ? React.createElement('span', null, label) : null,
      extra ? React.createElement('span', null, extra) : null,
      children,
    );
  const Select = ({
    options = [],
    value,
    disabled,
  }: {
    options?: Array<{ value: string; label: string }>;
    value?: string;
    disabled?: boolean;
  }) =>
    React.createElement(
      'select',
      { value: value ?? '', disabled },
      options.map((option) =>
        React.createElement(
          'option',
          { key: String(option.value), value: option.value },
          option.label,
        ),
      ),
    );
  const Input: any = (props: any) => React.createElement('input', props);
  Input.TextArea = (props: any) => React.createElement('textarea', props);
  const InputNumber = (props: any) =>
    React.createElement('input', { type: 'number', ...props });
  const Switch = (props: any) =>
    React.createElement('input', { type: 'checkbox', ...props });
  return { Form, Input, InputNumber, Modal, Select, Switch };
});

const { SharedInstanceEditorModal } =
  require('@/features/tenant-admin/shared/components/SharedInstanceEditorModal') as typeof import('@/features/tenant-admin/shared/components/SharedInstanceEditorModal');

function getRoleSelect() {
  const label = screen.getByText('instances.role');
  const container = label.parentElement as HTMLElement;
  return container.querySelector('select') as HTMLSelectElement;
}

function getFieldInput(labelId: string) {
  const label = screen.getByText(labelId);
  const container = label.parentElement as HTMLElement;
  return container.querySelector('input') as HTMLInputElement;
}

describe('SharedInstanceEditorModal', () => {
  it('allows shared instance roles on create', () => {
    render(
      <SharedInstanceEditorModal
        open
        editing={null}
        routeOptions={[{ value: 22, label: 'Shared / model' }]}
        onCancel={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );

    const roleSelect = getRoleSelect();
    expect(roleSelect.disabled).toBe(false);
    expect(
      Array.from(roleSelect.options).map((option) => option.value),
    ).toEqual(['CHAT', 'GROUP_ROUTER', 'PROJECT_ROUTER']);
    expect(
      screen.getByText('tenantAdmin.shared.instances.roleHint'),
    ).toBeTruthy();
  });

  it('locks the role when editing an existing shared instance', () => {
    render(
      <SharedInstanceEditorModal
        open
        editing={{
          id: 2,
          name: 'Shared A',
          instanceRole: 'PROJECT_ROUTER',
          modelRouteId: 22,
        }}
        routeOptions={[{ value: 22, label: 'Shared / model' }]}
        onCancel={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );

    const roleSelect = getRoleSelect();
    expect(roleSelect.disabled).toBe(true);
    expect(getFieldInput('common.name').disabled).toBe(true);
    expect(getFieldInput('instances.businessType').disabled).toBe(true);
    expect(
      screen.getByText('tenantAdmin.shared.instances.roleLockedHint'),
    ).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.shared.instances.builtin'),
    ).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.shared.instances.builtinHint'),
    ).toBeTruthy();
  });

  it('keeps editable identity fields for non-built-in shared instances', () => {
    render(
      <SharedInstanceEditorModal
        open
        editing={{
          id: 3,
          name: 'Shared Chat',
          instanceRole: 'CHAT',
          modelRouteId: 22,
        }}
        routeOptions={[{ value: 22, label: 'Shared / model' }]}
        onCancel={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );

    expect(getRoleSelect().disabled).toBe(true);
    expect(getFieldInput('common.name').disabled).toBe(false);
    expect(getFieldInput('instances.businessType').disabled).toBe(false);
  });

  it('opens a large editor for the system prompt', () => {
    render(
      <SharedInstanceEditorModal
        open
        editing={null}
        routeOptions={[{ value: 22, label: 'Shared / model' }]}
        onCancel={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByTitle('instances.systemPromptExpand'));
    expect(screen.getByText('instances.editSystemPromptTitle')).toBeTruthy();
  });
});
