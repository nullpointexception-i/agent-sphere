import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AgentInputCard } from '@/pages/workspace/AgentInputCard';

const card = {
  cardType: 'ROUTER_APPROVAL',
  inputId: 'approval-1',
  status: 'PENDING',
  toolCalls: [
    {
      callId: 'todo',
      toolName: 'builtin_3',
      displayName: 'Todo',
      approvalScope: 'SESSION',
      pending: false,
    },
    {
      callId: 'shell',
      toolName: 'local_shell',
      displayName: 'Shell',
      approvalScope: 'ONCE',
      pending: true,
    },
  ],
};

describe('AgentInputCard approval', () => {
  it('only asks for pending calls and offers decisions within their scope', () => {
    render(
      <AgentInputCard
        card={card}
        conversationId={1}
        canAnswer
        onApprove={async () => true}
      />,
    );

    expect(screen.queryByText('Todo')).toBeNull();
    expect(screen.getByText('Shell')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deny' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Allow once' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'This run' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'This session' })).toBeNull();
  });

  it('submits only the pending call decisions', async () => {
    const onApprove = jest.fn(async () => true);
    render(
      <AgentInputCard
        card={card}
        conversationId={1}
        canAnswer
        onApprove={onApprove}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Allow once' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit decisions' }));

    await waitFor(() =>
      expect(onApprove).toHaveBeenCalledWith(1, 'approval-1', [
        { callId: 'shell', decision: 'ALLOW_ONCE' },
      ]),
    );
  });
});
