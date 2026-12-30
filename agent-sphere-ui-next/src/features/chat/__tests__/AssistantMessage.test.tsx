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
  const App = ({ children }: { children?: any }) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: { error: jest.fn(), success: jest.fn() },
  });
  return { App };
});

jest.mock('@/components/ui/Markdown', () => {
  const React = require('react');
  return {
    Markdown: ({ text }: { text: string }) =>
      React.createElement('div', { 'data-testid': 'markdown' }, text),
  };
});

jest.mock('@/features/chat/components/AttachmentImage', () => ({
  AttachmentImage: () => null,
}));

jest.mock('@/features/documents/DocumentPreviewContext', () => ({
  useDocumentPreviewOptional: () => null,
}));

jest.mock('@/features/documents/components/DocumentRefChip', () => ({
  DocumentRefChip: () => null,
}));

jest.mock('@/features/documents/documentRef', () => ({
  splitDocumentRefs: (text: string) => [{ type: 'text', text }],
}));

jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: { feedback: jest.fn() },
}));

jest.mock('@/services/http', () => ({
  toErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

jest.mock('@/utils/clipboard', () => ({
  copyPlainText: jest.fn(),
}));

const { AssistantMessage } =
  require('@/features/chat/components/AssistantMessage') as typeof import('@/features/chat/components/AssistantMessage');

function makeScrollable(
  node: HTMLElement,
  initialHeight: number,
  clientHeight: number,
) {
  let height = initialHeight;
  let top = 0;
  Object.defineProperties(node, {
    scrollHeight: {
      configurable: true,
      get: () => height,
    },
    clientHeight: {
      configurable: true,
      get: () => clientHeight,
    },
    scrollTop: {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = value;
      },
    },
  });
  return {
    setHeight: (value: number) => {
      height = value;
    },
    setTop: (value: number) => {
      top = value;
    },
    getTop: () => top,
  };
}

describe('AssistantMessage reasoning auto-scroll', () => {
  it('follows streaming thinking output to the bottom', () => {
    const { container, rerender } = render(
      <AssistantMessage
        assistantName="Assistant"
        thinking="line 1"
        reply=""
        streaming
      />,
    );
    const pre = container.querySelector(
      'pre.reasoning-content',
    ) as HTMLPreElement;
    const scroll = makeScrollable(pre, 420, 200);

    scroll.setHeight(680);
    rerender(
      <AssistantMessage
        assistantName="Assistant"
        thinking={'line 1\nline 2'}
        reply=""
        streaming
      />,
    );
    expect(pre.scrollTop).toBe(680);
  });

  it('stops following after the user scrolls up and resumes at the bottom', () => {
    const { container, rerender } = render(
      <AssistantMessage
        assistantName="Assistant"
        thinking="line 1"
        reply=""
        streaming
      />,
    );
    const pre = container.querySelector(
      'pre.reasoning-content',
    ) as HTMLPreElement;
    const scroll = makeScrollable(pre, 600, 200);

    scroll.setHeight(640);
    rerender(
      <AssistantMessage
        assistantName="Assistant"
        thinking={'line 1\nline 2'}
        reply=""
        streaming
      />,
    );
    expect(pre.scrollTop).toBe(640);

    scroll.setTop(120);
    fireEvent.scroll(pre);
    scroll.setHeight(900);
    rerender(
      <AssistantMessage
        assistantName="Assistant"
        thinking={'line 1\nline 2\nline 3'}
        reply=""
        streaming
      />,
    );
    expect(pre.scrollTop).toBe(120);

    scroll.setTop(700);
    fireEvent.scroll(pre);
    scroll.setHeight(1100);
    rerender(
      <AssistantMessage
        assistantName="Assistant"
        thinking={'line 1\nline 2\nline 3\nline 4'}
        reply=""
        streaming
      />,
    );
    expect(pre.scrollTop).toBe(1100);
  });

  it('does not jump to the bottom when expanding completed thinking', () => {
    const scrollHeightDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollHeight',
    );
    const clientHeightDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'clientHeight',
    );
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => 600,
    });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => 200,
    });
    try {
      const { container } = render(
        <AssistantMessage
          assistantName="Assistant"
          thinking="completed thought"
          reply=""
          streaming={false}
        />,
      );

      fireEvent.click(screen.getByRole('button'));
      const pre = container.querySelector(
        'pre.reasoning-content',
      ) as HTMLPreElement;

      expect(pre.scrollTop).toBe(0);
    } finally {
      if (scrollHeightDescriptor) {
        Object.defineProperty(
          HTMLElement.prototype,
          'scrollHeight',
          scrollHeightDescriptor,
        );
      }
      if (clientHeightDescriptor) {
        Object.defineProperty(
          HTMLElement.prototype,
          'clientHeight',
          clientHeightDescriptor,
        );
      }
    }
  });
});
