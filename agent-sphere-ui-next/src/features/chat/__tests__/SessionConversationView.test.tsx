import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockSessionGet = jest.fn();
const mockRuntimeStream = jest.fn();
const mockHistoryPush = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  history: {
    push: (...args: unknown[]) => mockHistoryPush(...args),
    replace: jest.fn(),
  },
  getAllLocales: () => ['en-US'],
  getIntl: () => mockIntl,
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const App = ({ children }: { children?: any }) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: {
      success: jest.fn(),
      warning: jest.fn(),
      error: jest.fn(),
    },
  });
  const Spin = () => React.createElement('span', { 'data-spin': 'true' });
  return { App, Spin };
});

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, username: 'alice', displayName: 'Alice' },
    tenantEpoch: 1,
  }),
}));

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 1,
}));

jest.mock('@/features/chat/hooks/useRuntimeStream', () => ({
  useRuntimeStream: (...args: unknown[]) => {
    mockRuntimeStream(...args);
    return 'open';
  },
}));

jest.mock('@/features/chat/hooks/useSessionTimeline', () => ({
  timelineQueryKey: (...args: unknown[]) => ['timeline', ...args],
  useSessionTimeline: (sessionId?: number) => ({
    query: {
      isLoading: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: jest.fn(),
    },
    rows: [
      {
        seq: (sessionId ?? 0) * 10 + 1,
        kind: 'assistant',
        content: { text: `row-${sessionId}` },
      },
    ],
    refresh: jest.fn(),
  }),
}));

jest.mock('@/features/chat/components/Timeline', () => {
  const React = require('react');
  return {
    Timeline: (props: any) =>
      React.createElement('div', {
        'data-testid': 'timeline',
        'data-session-id': String(props.sessionId),
        'data-rows': String(props.rows.length),
      }),
  };
});

jest.mock('@/features/chat/components/ChatComposer', () => {
  const React = require('react');
  return {
    ChatComposer: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'composer-shell',
          'data-model-route': String(props.modelRouteId ?? ''),
          'data-hide-model': String(Boolean(props.hideModelSelector)),
          'data-working': String(Boolean(props.working)),
        },
        React.createElement('textarea', {
          'data-testid': 'composer-input',
          value: props.input,
          readOnly: Boolean(props.readOnly),
          onChange: (event: any) => props.onInputChange(event.target.value),
        }),
        React.createElement(
          'button',
          {
            type: 'button',
            'data-testid': 'composer-send',
            onClick: () => props.onSend(),
          },
          'send',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            'data-testid': 'paste-file',
            onClick: () =>
              props.onPasteFiles?.([
                new File(['image-bytes'], 'pasted.png', {
                  type: 'image/png',
                }),
              ]),
          },
          'paste',
        ),
      ),
  };
});

jest.mock('@/features/chat/components/BackgroundJobDock', () => {
  const React = require('react');
  return {
    BackgroundJobDock: () =>
      React.createElement('div', { 'data-testid': 'background-job-dock' }),
  };
});

jest.mock('@/features/chat/components/PendingActions', () => {
  const React = require('react');
  return {
    PendingActions: (props: any) =>
      React.createElement('div', {
        'data-testid': 'pending-actions',
        'data-session-id': String(props.sessionId),
      }),
  };
});

jest.mock('@/features/chat/components/ObservabilityToolbar', () => {
  const React = require('react');
  return {
    ObservabilityToolbar: (props: any) =>
      React.createElement('div', {
        'data-testid': 'obs-toolbar',
        'data-tabs': props.tabs.join(','),
      }),
  };
});

jest.mock('@/features/instances/chatQueries', () => ({
  fetchPersonalChatInstances: async () => [
    { id: 1, name: 'Agent One', modelRouteId: 11 },
  ],
  fetchPersonalModelRoutes: async () => [
    { id: 11, modelName: 'model-one', providerName: 'provider' },
  ],
}));

jest.mock('@/features/instances/model', () => ({
  filterPersonalChatInstances: (rows: any[]) => rows,
  buildPersonalInstanceSubtitles: () => ({}),
}));

jest.mock('@/features/instances/queryKeys', () => ({
  instanceQueryKeys: {
    all: (tenantId: number) => ['tenant', tenantId, 'instances'],
  },
}));

jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: {
    get: (...args: unknown[]) => mockSessionGet(...args),
    runtimeState: jest.fn(async () => ({ runStatus: 'IDLE', canSend: true })),
    reasoning: jest.fn(async () => ({ supported: false, levels: [] })),
    usage: jest.fn(async () => ({})),
    backgroundJobs: jest.fn(async () => []),
    timeline: jest.fn(async () => ({ rows: [], hasMore: false })),
    chat: jest.fn(),
    stop: jest.fn(),
    uploadFile: jest.fn(),
    latestToolCalls: jest.fn(async () => []),
    backgroundToolCall: jest.fn(),
    backgroundSessionJobs: jest.fn(),
    stopBackgroundJob: jest.fn(),
    withdrawQueue: jest.fn(),
    messageHistory: jest.fn(),
    updateRunMode: jest.fn(),
    updateActiveInputMode: jest.fn(),
    updateDeviceConnection: jest.fn(),
  },
}));

jest.mock('@/services/agentSphere/devices', () => ({
  deviceApi: {
    list: jest.fn(async () => []),
  },
}));

jest.mock('@/services/http', () => ({
  toErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

let conversationModule: typeof import('@/features/chat/components/SessionConversationView');

beforeAll(() => {
  conversationModule = require('@/features/chat/components/SessionConversationView');
});

beforeEach(() => {
  mockSessionGet.mockReset();
  mockSessionGet.mockImplementation(async (id: number) => ({
    id,
    title: `Session ${id}`,
    agentInstanceId: 1,
    sessionType: 'CHAT',
  }));
  mockRuntimeStream.mockReset();
  const sessionApiMock = (
    jest.requireMock('@/services/agentSphere/sessions') as {
      sessionApi: { runtimeState: jest.Mock; chat: jest.Mock };
    }
  ).sessionApi;
  sessionApiMock.runtimeState.mockReset();
  sessionApiMock.runtimeState.mockResolvedValue({
    runStatus: 'IDLE',
    canSend: true,
  });
  sessionApiMock.chat.mockReset();
});

describe('SessionConversationView', () => {
  test('renders docked and floating instances independently per sessionId', async () => {
    const { SessionConversationView } = conversationModule;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onSseStatusDocked = jest.fn();
    const onSessionLoaded = jest.fn();
    const { container } = render(
      <QueryClientProvider client={client}>
        <SessionConversationView
          sessionId={1}
          instanceId={1}
          variant="docked"
          observability={{
            tabs: ['usage'],
            activeTab: 'usage',
            onToggle: jest.fn(),
          }}
          onSseStatusChange={onSseStatusDocked}
          onSessionLoaded={onSessionLoaded}
        />
        <SessionConversationView
          sessionId={2}
          instanceId={1}
          variant="floating"
          onSessionLoaded={onSessionLoaded}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByTestId('timeline')).toHaveLength(2);
    });
    expect(mockSessionGet).toHaveBeenCalledWith(1, expect.anything());
    expect(mockSessionGet).toHaveBeenCalledWith(2, expect.anything());
    const dockedCard = container.querySelector(
      'section.chat-card[data-session-id="1"]',
    );
    const floatingCard = container.querySelector(
      'section.chat-card[data-session-id="2"]',
    );
    expect(dockedCard?.className).not.toContain('chat-card-floating');
    expect(floatingCard?.className).toContain('chat-card-floating');

    const timelines = screen.getAllByTestId('timeline');
    expect(
      timelines.map((node) => node.getAttribute('data-session-id')),
    ).toEqual(['1', '2']);
    const pending = screen.getAllByTestId('pending-actions');
    expect(pending.map((node) => node.getAttribute('data-session-id'))).toEqual(
      ['1', '2'],
    );
    // Each instance opens its own runtime stream with its own sessionId.
    const streamedIds = mockRuntimeStream.mock.calls.map((call) => call[0]);
    expect(streamedIds).toEqual(expect.arrayContaining([1, 2]));
    // Observability toolbar is only rendered for the docked instance.
    expect(screen.getAllByTestId('obs-toolbar')).toHaveLength(1);
    await waitFor(() => {
      expect(onSessionLoaded).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1, title: 'Session 1' }),
      );
      expect(onSessionLoaded).toHaveBeenCalledWith(
        expect.objectContaining({ id: 2, title: 'Session 2' }),
      );
    });
    expect(onSseStatusDocked).toHaveBeenLastCalledWith(true);

    // Composer input is isolated per instance.
    const dockedInput = dockedCard?.querySelector(
      '[data-testid="composer-input"]',
    ) as HTMLTextAreaElement;
    const floatingInput = floatingCard?.querySelector(
      '[data-testid="composer-input"]',
    ) as HTMLTextAreaElement;
    fireEvent.change(dockedInput, { target: { value: 'draft for one' } });
    expect(dockedInput.value).toBe('draft for one');
    expect(floatingInput.value).toBe('');
    fireEvent.change(floatingInput, { target: { value: 'draft for two' } });
    expect(dockedInput.value).toBe('draft for one');
    expect(floatingInput.value).toBe('draft for two');
  });

  test('uses instance route instead of a personal route for shared-instance sessions', async () => {
    mockSessionGet.mockImplementation(async (id: number) => ({
      id,
      title: 'Project Assistant',
      agentInstanceId: 90,
      sessionType: 'PROJECT_ROUTER',
    }));
    const { SessionConversationView } = conversationModule;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <SessionConversationView
          sessionId={99}
          trainingMode
          embedded
          variant="docked"
        />
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('composer-shell')).toBeTruthy();
    });
    await waitFor(() => {
      expect(
        screen.getByTestId('composer-shell').getAttribute('data-hide-model'),
      ).toBe('true');
    });
    expect(
      screen.getByTestId('composer-shell').getAttribute('data-model-route'),
    ).toBe('');
  });

  test('uploads a file pasted into the composer', async () => {
    const sessionApiMock = (
      jest.requireMock('@/services/agentSphere/sessions') as {
        sessionApi: { uploadFile: jest.Mock };
      }
    ).sessionApi;
    sessionApiMock.uploadFile.mockResolvedValueOnce({
      fileKey: 'file-pasted',
      contentType: 'image/png',
      sizeBytes: 11,
    });
    const createObjectURL = jest.fn(() => 'blob:pasted');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = jest.fn();
    const { SessionConversationView } = conversationModule;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <SessionConversationView
          sessionId={1}
          instanceId={1}
          variant="docked"
        />
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('paste-file')).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId('paste-file'));
    await waitFor(() => {
      expect(sessionApiMock.uploadFile).toHaveBeenCalledTimes(1);
    });
    expect(sessionApiMock.uploadFile.mock.calls[0][0].name).toBe('pasted.png');
  });

  test('keeps the working state visible between accepted send and runtime running', async () => {
    const sessionApiMock = (
      jest.requireMock('@/services/agentSphere/sessions') as {
        sessionApi: { runtimeState: jest.Mock; chat: jest.Mock };
      }
    ).sessionApi;
    let resolveRuntime!: (value: any) => void;
    const runtimeRefetch = new Promise((resolve) => {
      resolveRuntime = resolve;
    });
    sessionApiMock.runtimeState
      .mockResolvedValueOnce({ runStatus: 'IDLE', runId: 1, canSend: true })
      .mockReturnValueOnce(runtimeRefetch);
    sessionApiMock.chat.mockResolvedValue({
      runId: 2,
      timelineSeq: 22,
      messageId: 'm2',
    });
    const { SessionConversationView } = conversationModule;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <SessionConversationView
          sessionId={1}
          instanceId={1}
          variant="docked"
        />
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(
        screen.getByTestId('composer-shell').getAttribute('data-model-route'),
      ).toBe('11');
      expect(
        screen.getByTestId('composer-shell').getAttribute('data-working'),
      ).toBe('false');
    });
    const input = screen.getByTestId('composer-input') as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'hello' } });
    expect(input.value).toBe('hello');
    fireEvent.click(screen.getByTestId('composer-send'));
    await waitFor(() => {
      expect(sessionApiMock.chat).toHaveBeenCalled();
      expect(
        screen.getByTestId('composer-shell').getAttribute('data-working'),
      ).toBe('true');
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(
      screen.getByTestId('composer-shell').getAttribute('data-working'),
    ).toBe('true');
    await act(async () => {
      resolveRuntime({ runStatus: 'RUNNING', runId: 2, canSend: false });
      await runtimeRefetch;
    });
    await waitFor(() => {
      expect(
        screen.getByTestId('composer-shell').getAttribute('data-working'),
      ).toBe('true');
    });
  });

  test('uses explicit instanceId for floating views before session data loads', async () => {
    const { SessionConversationView } = conversationModule;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onSessionLoaded = jest.fn();
    render(
      <QueryClientProvider client={client}>
        <SessionConversationView
          sessionId={5}
          instanceId={7}
          variant="floating"
          onSessionLoaded={onSessionLoaded}
        />
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('timeline')).toBeTruthy();
    });
    expect(mockRuntimeStream.mock.calls.some((call) => call[0] === 5)).toBe(
      true,
    );
  });
});
