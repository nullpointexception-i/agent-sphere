import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { buildMentionCandidates } from '../mention/mentionModel';

jest.mock('@umijs/max', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id }: { id: string }) => id,
  }),
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const Button = ({
    children,
    onClick,
    disabled,
  }: {
    children?: any;
    onClick?: () => void;
    disabled?: boolean;
  }) =>
    React.createElement(
      'button',
      { type: 'button', onClick, disabled },
      children,
    );
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({ message: { success: jest.fn(), error: jest.fn() } });
  return { App, Button };
});

jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => null,
}));

const { ConversationPane } =
  require('@/features/collab/components/ConversationPane') as typeof import('@/features/collab/components/ConversationPane');

const CANDIDATES = buildMentionCandidates(
  [
    { participantType: 'USER', participantId: 1, displayName: 'Me' },
    { participantType: 'USER', participantId: 2, displayName: 'Alice' },
    {
      participantType: 'AGENT',
      participantId: 20,
      displayName: 'Alice Bot',
      ownerUserId: 2,
    },
  ],
  1,
);

function Harness({ onSend }: { onSend: () => void }) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  return (
    <ConversationPane
      activeId={1}
      conversation={{
        id: 1,
        type: 'GROUP',
        participants: [
          {
            participantType: 'USER',
            participantId: 1,
            displayName: 'Me',
          },
          {
            participantType: 'USER',
            participantId: 2,
            displayName: 'Alice',
          },
        ],
      }}
      currentUser={{ id: 1, displayName: 'Me' } as any}
      mentionCandidates={CANDIDATES}
      messages={[]}
      pendingMessages={[]}
      messagesLoading={false}
      messagesError={false}
      hasEarlier={false}
      loadingEarlier={false}
      onLoadEarlier={jest.fn()}
      onRetryMessages={jest.fn()}
      draft={draft}
      onDraftChange={setDraft}
      sending={false}
      uploading={false}
      onSend={onSend}
      onUpload={jest.fn()}
      scrollRef={scrollRef}
      onRefreshConversation={jest.fn()}
    />
  );
}

describe('ConversationPane mention picker', () => {
  it('opens suggestions on @ and inserts the selected member', async () => {
    const onSend = jest.fn();
    render(<Harness onSend={onSend} />);

    expect(screen.queryByLabelText('collab.mentionButton')).toBeNull();
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '@Ali' } });

    const option = await screen.findByText('Alice');
    expect(option).toBeTruthy();
    expect(screen.getByText('Alice Bot')).toBeTruthy();
    fireEvent.click(option);

    await waitFor(() => {
      expect(textarea.value).toBe('@Alice ');
    });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('opens suggestions when typing @ directly in the composer', async () => {
    render(<Harness onSend={jest.fn()} />);

    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '@' } });

    expect(await screen.findByText('Alice')).toBeTruthy();
    expect(textarea.value).toBe('@');
  });
});
