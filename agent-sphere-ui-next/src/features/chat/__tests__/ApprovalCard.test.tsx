import { fireEvent, render, screen, waitFor } from '@testing-library/react';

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
  const Button = ({
    children,
    onClick,
    disabled,
    loading,
  }: {
    children?: any;
    onClick?: () => void;
    disabled?: boolean;
    loading?: boolean;
  }) =>
    React.createElement(
      'button',
      { type: 'button', onClick, disabled },
      loading ? 'loading' : children,
    );
  const Popconfirm = ({
    children,
    onConfirm,
  }: {
    children?: any;
    onConfirm?: () => void;
  }) =>
    React.isValidElement(children)
      ? React.cloneElement(children as any, { onClick: onConfirm })
      : children;
  return { Button, Popconfirm };
});

const { ApprovalCard } =
  require('@/features/chat/components/ApprovalCard') as typeof import('@/features/chat/components/ApprovalCard');

const ROW = {
  seq: 1,
  runId: 2,
  kind: 'tool_approval',
  content: {
    state: 'PENDING',
    approvalId: 'ap-1',
    source: 'DESKTOP',
    toolCalls: [
      {
        callId: 'c1',
        displayName: 'Local computer',
        action: 'LISTWINDOWS',
        arguments: '{"verbose":true}',
        approvalScope: 'RUN',
        securityLevel: 'L2',
        pending: true,
      },
    ],
  },
};

describe('ApprovalCard', () => {
  it('shows pending call details, arguments and scope options', async () => {
    const onResolve = jest.fn().mockResolvedValue(undefined);
    render(
      <ApprovalCard row={ROW} title="Tool approval" onResolve={onResolve} />,
    );

    expect(screen.getByText('Local computer')).toBeTruthy();
    expect(screen.getByText('LISTWINDOWS')).toBeTruthy();
    expect(screen.getByText('chat.approvalSourceDesktop')).toBeTruthy();
    fireEvent.click(screen.getByText('chat.approvalArguments'));
    expect(screen.getByText(/"verbose": true/)).toBeTruthy();

    expect(screen.getByText('chat.approvalDecision.deny')).toBeTruthy();
    expect(screen.getByText('chat.approvalDecision.allowOnce')).toBeTruthy();
    expect(screen.getByText('chat.approvalDecision.allowRun')).toBeTruthy();
    expect(
      screen.queryByText('chat.approvalDecision.allowSession'),
    ).toBeNull();
    expect(screen.getByText('chat.approvalSubmit')).toBeTruthy();
  });

  it('submits each pending call decision and deny all', async () => {
    const onResolve = jest.fn().mockResolvedValue(undefined);
    render(
      <ApprovalCard row={ROW} title="Tool approval" onResolve={onResolve} />,
    );

    fireEvent.click(screen.getByText('chat.approvalDecision.allowRun'));
    fireEvent.click(screen.getByText('chat.approvalSubmit'));
    await waitFor(() => {
      expect(onResolve).toHaveBeenCalledWith([
        { callId: 'c1', decision: 'ALLOW_RUN' },
      ]);
    });

    onResolve.mockClear();
    fireEvent.click(screen.getByText('chat.approvalDenyAll'));
    await waitFor(() => {
      expect(onResolve).toHaveBeenCalledWith([
        { callId: 'c1', decision: 'DENY' },
      ]);
    });
  });

  it('stays read-only without a resolver', () => {
    render(<ApprovalCard row={ROW} title="Tool approval" />);

    expect(screen.queryByText('chat.approvalSubmit')).toBeNull();
    expect(screen.queryByText('chat.approvalDenyAll')).toBeNull();
  });
});
