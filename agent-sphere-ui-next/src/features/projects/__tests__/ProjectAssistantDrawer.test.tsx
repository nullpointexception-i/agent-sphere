import { fireEvent, render, screen, waitFor } from '@testing-library/react';

let mockUser: any = { id: 1, superAdmin: false };
const mockMessage = {
  error: jest.fn(),
  success: jest.fn(),
  warning: jest.fn(),
};
const mockAssistantApi = {
  session: jest.fn(),
  baselineSession: jest.fn(),
  baselineSessionTimeline: jest.fn(),
  inbox: jest.fn(),
  answer: jest.fn(),
  settings: jest.fn(),
  updateSettings: jest.fn(),
  avatars: jest.fn(),
  analyze: jest.fn(),
  baseline: jest.fn(),
  analyzeBaseline: jest.fn(),
  context: jest.fn(),
};
const mockProjectApi = {
  members: jest.fn(),
};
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
  const Drawer = ({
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
          { 'data-testid': 'assistant-drawer' },
          React.createElement('div', null, title),
          children,
        )
      : null;
  const Button = ({
    children,
    onClick,
    loading,
    disabled,
  }: {
    children?: any;
    onClick?: () => void;
    loading?: boolean;
    disabled?: boolean;
  }) =>
    React.createElement(
      'button',
      { type: 'button', onClick, disabled },
      loading ? 'loading' : children,
    );
  const Space: any = ({ children }: any) =>
    React.createElement('div', null, children);
  Space.Compact = ({ children }: any) =>
    React.createElement('div', null, children);
  const Typography: any = {
    Paragraph: ({ children }: any) => React.createElement('p', null, children),
    Text: ({ children }: any) => React.createElement('span', null, children),
  };
  const Spin = () => React.createElement('span', { 'data-testid': 'spin' });
  const Empty = ({ description, children }: any) =>
    React.createElement(
      'div',
      { 'data-testid': 'empty' },
      description,
      children,
    );
  const Tag = ({ children }: any) =>
    React.createElement('span', null, children);
  const Switch = (props: any) =>
    React.createElement('input', { type: 'checkbox', ...props });
  const Badge = ({ children }: any) =>
    React.createElement('span', null, children);
  const List: any = ({ children }: any) =>
    React.createElement('div', null, children);
  List.Item = ({ children }: any) => React.createElement('div', null, children);
  List.Item.Meta = () => null;
  const Input: any = (props: any) => React.createElement('input', props);
  const Avatar = () => React.createElement('span');
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({ message: mockMessage });
  return {
    App,
    Avatar,
    Badge,
    Button,
    Drawer,
    Empty,
    Input,
    List,
    Space,
    Spin,
    Switch,
    Tag,
    Typography,
  };
});

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, permissions: [] }),
}));

jest.mock('@/services/agentSphere/project', () => ({
  projectApi: mockProjectApi,
  projectAssistantApi: mockAssistantApi,
}));

jest.mock('@/features/chat/SessionChat', () => {
  const React = require('react');
  return {
    SessionChat: () => React.createElement('div', { 'data-testid': 'chat' }),
  };
});

jest.mock('@/features/chat/components/SessionViewerDrawer', () => {
  const React = require('react');
  return {
    SessionViewerDrawer: (props: any) =>
      props.open
        ? React.createElement('div', {
            'data-testid': 'baseline-viewer',
            'data-session-id': String(props.sessionId ?? ''),
            'data-title': props.title,
            'data-role': props.roleLabel,
            'data-empty-text': props.emptyTextId ?? '',
          })
        : null,
  };
});

const { ProjectAssistantDrawer } =
  require('@/features/projects/ProjectAssistantDrawer') as typeof import('@/features/projects/ProjectAssistantDrawer');

function renderDrawer(ownerUserId = 1) {
  return render(
    <ProjectAssistantDrawer
      open
      projectId={3}
      projectName="Alpha"
      ownerUserId={ownerUserId}
      initialTab="baseline"
      onClose={jest.fn()}
    />,
  );
}

describe('ProjectAssistantDrawer baseline session', () => {
  beforeEach(() => {
    mockUser = { id: 1, superAdmin: false };
    mockMessage.error.mockReset();
    for (const fn of Object.values(mockAssistantApi)) fn.mockReset();
    for (const fn of Object.values(mockProjectApi)) fn.mockReset();
    mockAssistantApi.baseline.mockResolvedValue({
      projectId: 3,
      autoAnalyze: false,
      pendingEvents: 0,
      runningBatches: 0,
    });
    mockAssistantApi.context.mockResolvedValue([]);
    mockAssistantApi.inbox.mockResolvedValue([]);
    mockAssistantApi.avatars.mockResolvedValue([]);
    mockAssistantApi.settings.mockResolvedValue({ projectId: 3 });
    mockAssistantApi.session.mockResolvedValue({
      sessionId: 5,
      canonicalSessionId: 9,
      threadId: 4,
      instanceId: 2,
      projectId: 3,
    });
    mockAssistantApi.baselineSession.mockResolvedValue({
      sessionId: 9,
      canonicalSessionId: 9,
      threadId: 4,
      instanceId: 2,
      projectId: 3,
    });
    mockAssistantApi.baselineSessionTimeline.mockResolvedValue({
      rows: [],
      hasMore: false,
    });
    mockProjectApi.members.mockResolvedValue([
      { id: 1, projectId: 3, userId: 1, memberRole: 'OWNER' },
    ]);
  });

  it('opens the canonical baseline session in the read-only viewer for the project owner', async () => {
    renderDrawer(1);

    const button = await screen.findByText(
      'projects.assistant.baseline.session',
    );
    fireEvent.click(button);

    const viewer = await screen.findByTestId('baseline-viewer');
    expect(mockAssistantApi.baselineSession).toHaveBeenCalledWith(3);
    expect(mockAssistantApi.session).not.toHaveBeenCalled();
    expect(viewer.getAttribute('data-session-id')).toBe('9');
    expect(viewer.getAttribute('data-title')).toBe(
      'projects.assistant.baseline.sessionTitle',
    );
    expect(viewer.getAttribute('data-role')).toBe(
      'projects.assistant.baseline.role',
    );
    expect(viewer.getAttribute('data-empty-text')).toBe(
      'projects.assistant.baseline.empty',
    );
  });

  it('keeps the baseline entry hidden for ordinary members', async () => {
    mockUser = { id: 2, superAdmin: false };
    mockProjectApi.members.mockResolvedValue([
      { id: 2, projectId: 3, userId: 2, memberRole: 'MEMBER' },
    ]);

    renderDrawer(1);

    await waitFor(() => {
      expect(mockProjectApi.members).toHaveBeenCalledWith(3);
    });
    expect(
      screen.queryByText('projects.assistant.baseline.session'),
    ).toBeNull();
  });

  it('closes the nested baseline viewer when the parent drawer closes', async () => {
    const { rerender } = render(
      <ProjectAssistantDrawer
        open
        projectId={3}
        projectName="Alpha"
        ownerUserId={1}
        initialTab="baseline"
        onClose={jest.fn()}
      />,
    );

    fireEvent.click(
      await screen.findByText('projects.assistant.baseline.session'),
    );
    expect(await screen.findByTestId('baseline-viewer')).toBeTruthy();

    rerender(
      <ProjectAssistantDrawer
        open={false}
        projectId={3}
        projectName="Alpha"
        ownerUserId={1}
        initialTab="baseline"
        onClose={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('baseline-viewer')).toBeNull();
  });

  it('loads project members once when switching tabs', async () => {
    renderDrawer(1);
    await waitFor(() => {
      expect(mockProjectApi.members).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByText('projects.assistant.chat'));
    await waitFor(() => {
      expect(mockAssistantApi.session).toHaveBeenCalledWith(3);
    });
    expect(mockProjectApi.members).toHaveBeenCalledTimes(1);
  });
});
