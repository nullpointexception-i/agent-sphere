import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CAPABILITY_TYPE, RESOURCE_SCOPE } from '@/constants/status';

const mockMessageError = jest.fn();
const mockMessageSuccess = jest.fn();
const mockMcpPublish = jest.fn();
const mockSkillPublish = jest.fn();
const mockCliPublish = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: (
      { id }: { id: string },
      values?: Record<string, unknown>,
    ) => (values?.version ? `${id}:${values.version}` : id),
  }),
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isFetching: false }),
}));
jest.mock('antd', () => {
  const React = require('react');
  const App = Object.assign(
    ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    {
      useApp: () => ({
        message: {
          error: mockMessageError,
          success: mockMessageSuccess,
        },
      }),
    },
  );
  const Modal = ({
    open,
    title,
    children,
    onOk,
    okText,
    okButtonProps,
    confirmLoading,
  }: {
    open?: boolean;
    title?: React.ReactNode;
    children?: React.ReactNode;
    onOk?: () => void;
    okText?: React.ReactNode;
    okButtonProps?: { disabled?: boolean };
    confirmLoading?: boolean;
  }) =>
    open
      ? React.createElement(
          'div',
          { 'data-modal': 'true' },
          React.createElement('div', { 'data-title': title }),
          children,
          React.createElement(
            'button',
            {
              type: 'button',
              disabled: Boolean(okButtonProps?.disabled || confirmLoading),
              onClick: onOk,
            },
            okText,
          ),
        )
      : null;
  const Select = ({
    value,
    options = [],
    onChange,
    disabled,
  }: {
    value?: string;
    options?: { value: string; label: React.ReactNode }[];
    onChange?: (value: string) => void;
    disabled?: boolean;
  }) =>
    React.createElement(
      'select',
      {
        value: value || '',
        disabled,
        onChange: (event: { target: { value: string } }) =>
          onChange?.(event.target.value),
      },
      options.map((option) =>
        React.createElement(
          'option',
          { key: option.value, value: option.value },
          option.label,
        ),
      ),
    );
  const Alert = ({ message }: { message?: React.ReactNode }) =>
    React.createElement('div', { 'data-alert': 'true' }, message);
  const Spin = () => React.createElement('span', { 'data-spin': 'true' });
  return { Alert, App, Modal, Select, Spin };
});
jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 1 }));
jest.mock('@/services/agentSphere/capabilities', () => ({
  capabilityApi: {
    mcpPublish: (...args: unknown[]) => mockMcpPublish(...args),
    skillPublish: (...args: unknown[]) => mockSkillPublish(...args),
    cliPublish: (...args: unknown[]) => mockCliPublish(...args),
    mcpPublishState: jest.fn(),
    skillPublishState: jest.fn(),
    cliPublishState: jest.fn(),
  },
}));

const { CapabilityPublishModal } = require(
  '@/features/settings/capabilities/CapabilityPublishModal',
) as typeof import('@/features/settings/capabilities/CapabilityPublishModal');

describe('CapabilityPublishModal', () => {
  beforeEach(() => {
    mockMessageError.mockReset();
    mockMessageSuccess.mockReset();
    mockMcpPublish.mockReset();
    mockMcpPublish.mockResolvedValue(undefined);
    mockSkillPublish.mockReset();
    mockCliPublish.mockReset();
  });

  it('shows the authConfig warning and publishes to ENTERPRISE only', async () => {
    const onPublished = jest.fn();
    render(
      <CapabilityPublishModal
        open
        type={CAPABILITY_TYPE.MCP}
        record={{ id: 5, name: 'Docs MCP' }}
        targets={[RESOURCE_SCOPE.ENTERPRISE]}
        canPublish
        onCancel={jest.fn()}
        onPublished={onPublished}
      />,
    );

    expect(
      screen.getByText('capabilities.publishAuthConfigWarning'),
    ).toBeTruthy();
    expect(screen.getByText('hub.scope.ENTERPRISE')).toBeTruthy();
    expect(screen.queryByText('hub.scope.ORGANIZATION')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'common.publish' }));
    await waitFor(() => {
      expect(mockMcpPublish).toHaveBeenCalledWith(
        5,
        RESOURCE_SCOPE.ENTERPRISE,
      );
    });
    expect(mockMessageSuccess).toHaveBeenCalledWith(
      'capabilities.publishSuccess',
    );
    expect(onPublished).toHaveBeenCalled();
  });

  it('blocks publishing without permission and renders only allowed targets', () => {
    render(
      <CapabilityPublishModal
        open
        type={CAPABILITY_TYPE.MCP}
        record={{ id: 6, name: 'Another MCP' }}
        targets={[RESOURCE_SCOPE.ENTERPRISE, RESOURCE_SCOPE.PLATFORM]}
        canPublish={false}
        onCancel={jest.fn()}
        onPublished={jest.fn()}
      />,
    );

    expect(
      screen.getByText('capabilities.publishNoPermission'),
    ).toBeTruthy();
    expect(screen.getByText('hub.scope.ENTERPRISE')).toBeTruthy();
    expect(screen.getByText('hub.scope.PLATFORM')).toBeTruthy();
    expect(screen.queryByText('hub.scope.ORGANIZATION')).toBeNull();
    const button = screen.getByRole('button', {
      name: 'common.publish',
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(mockMcpPublish).not.toHaveBeenCalled();
  });

  it('uses republish copy and hides the MCP warning for CLI publishing', () => {
    render(
      <CapabilityPublishModal
        open
        type={CAPABILITY_TYPE.CLI}
        record={{ id: 8, name: 'Git CLI', hubCliId: 12, hubVersion: 2 }}
        targets={[RESOURCE_SCOPE.ENTERPRISE]}
        canPublish
        onCancel={jest.fn()}
        onPublished={jest.fn()}
      />,
    );

    expect(
      screen.queryByText('capabilities.publishAuthConfigWarning'),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'capabilities.republish' }),
    ).toBeTruthy();
  });
});
