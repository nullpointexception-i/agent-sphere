import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockMessage = { success: jest.fn(), error: jest.fn() };
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
let mockFormValues: Record<string, any> = {};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const Modal = ({
    open,
    children,
    onOk,
  }: {
    open?: boolean;
    children?: any;
    onOk?: () => void;
  }) =>
    open
      ? React.createElement(
          'div',
          { role: 'dialog' },
          children,
          React.createElement(
            'button',
            { type: 'button', onClick: onOk },
            'modal-ok',
          ),
        )
      : null;
  const Form: any = ({ children }: any) =>
    React.createElement('form', null, children);
  const mockForm = {
    resetFields: jest.fn(),
    validateFields: jest.fn(async () => mockFormValues),
  };
  Form.useForm = () => [mockForm];
  Form.Item = ({ children, label }: { children?: any; label?: any }) =>
    React.createElement(
      'div',
      null,
      label ? React.createElement('span', null, label) : null,
      children,
    );
  const Input = (props: any) => React.createElement('input', props);
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({ message: mockMessage });
  return { App, Form, Input, Modal };
});

jest.mock('@/features/collab/components/ContactMultiPicker', () => {
  const React = require('react');
  return {
    ContactMultiPicker: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'contact-picker',
          'data-exclude': String(props.excludeUserId ?? ''),
        },
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => {
              props.onChange?.([101, 102]);
              props.onSelectedRecordsChange?.([
                { id: 101, displayName: 'Alice' },
                { id: 102, displayName: 'Bob' },
              ]);
            },
          },
          'select-contacts',
        ),
      ),
  };
});

const { GroupCreateModal } =
  require('@/features/collab/components/GroupCreateModal') as typeof import('@/features/collab/components/GroupCreateModal');

describe('GroupCreateModal', () => {
  beforeEach(() => {
    mockFormValues = { participantUserIds: [101, 102] };
  });

  it('keeps the group name optional and removes the avatar selector', () => {
    render(
      <GroupCreateModal
        open
        creating={false}
        excludeUserId={1}
        onCancel={jest.fn()}
        onCreate={jest.fn()}
      />,
    );

    expect(screen.getByText('collab.groupTitleOptional')).toBeTruthy();
    expect(screen.queryByText('collab.groupAvatars')).toBeNull();
    expect(screen.getByTestId('contact-picker')).toBeTruthy();
  });

  it('auto-generates the title from selected contacts when left blank', async () => {
    const onCreate = jest.fn().mockResolvedValue(undefined);
    render(
      <GroupCreateModal
        open
        creating={false}
        excludeUserId={1}
        onCancel={jest.fn()}
        onCreate={onCreate}
      />,
    );

    fireEvent.click(screen.getByText('select-contacts'));
    fireEvent.click(screen.getByText('modal-ok'));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({
        title: 'Alice、Bob',
        participantUserIds: [101, 102],
      });
    });
  });

  it('uses the manually entered group name when provided', async () => {
    mockFormValues = {
      title: '  Manual Group  ',
      participantUserIds: [101, 102],
    };
    const onCreate = jest.fn().mockResolvedValue(undefined);
    render(
      <GroupCreateModal
        open
        creating={false}
        excludeUserId={1}
        onCancel={jest.fn()}
        onCreate={onCreate}
      />,
    );

    fireEvent.click(screen.getByText('select-contacts'));
    fireEvent.click(screen.getByText('modal-ok'));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({
        title: 'Manual Group',
        participantUserIds: [101, 102],
      });
    });
  });
});
