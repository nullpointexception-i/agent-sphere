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
  const Button = ({ children, ...rest }: any) =>
    React.createElement('button', { type: 'button', ...rest }, children);
  const Popover = ({ children, content, open, onOpenChange }: any) => {
    const [innerOpen, setInnerOpen] = React.useState(Boolean(open));
    React.useEffect(() => {
      setInnerOpen(Boolean(open));
    }, [open]);
    const actualOpen = Boolean(open ?? innerOpen);
    const handleClick = (event: any) => {
      if (React.isValidElement(children)) {
        (children.props as any).onClick?.(event);
      }
      const next = !actualOpen;
      setInnerOpen(next);
      onOpenChange?.(next);
    };
    const trigger = React.isValidElement(children)
      ? React.cloneElement(children as any, { onClick: handleClick })
      : children;
    return React.createElement(
      React.Fragment,
      null,
      trigger,
      actualOpen ? content : null,
    );
  };
  const Select = () => null;
  const Spin = () => React.createElement('span', { 'data-spin': 'true' });
  return { Button, Popover, Select, Spin };
});

const { ChatComposer } =
  require('@/features/chat/components/ChatComposer') as typeof import('@/features/chat/components/ChatComposer');

function renderComposer() {
  return render(
    <ChatComposer
      input=""
      onInputChange={jest.fn()}
      onKeyDown={jest.fn()}
      attachments={[
        {
          fileKey: 'file-1',
          name: 'pasted.png',
          contentType: 'image/png',
          previewUrl: 'blob:pasted-preview',
        },
      ]}
      uploading={false}
      onPickFile={jest.fn()}
      onRemoveAttachment={jest.fn()}
      modelOptions={[]}
      onModelChange={jest.fn()}
      reasoningSupported={false}
      reasoningRunning={false}
      reasoningOptions={[]}
      onReasoningChange={jest.fn()}
      runMode={'WRITE' as never}
      onRunModeChange={jest.fn()}
      activeInputMode=""
      effectiveActiveInputMode={'APPEND' as never}
      onActiveInputModeChange={jest.fn()}
      deviceOptions={[]}
      onDeviceConnectionChange={jest.fn()}
      readOnly={false}
      sendBlocked={false}
      onSend={jest.fn()}
    />,
  );
}

describe('ChatComposer model selector', () => {
  test('groups model options by provider name', () => {
    render(
      <ChatComposer
        input=""
        onInputChange={jest.fn()}
        onKeyDown={jest.fn()}
        attachments={[]}
        uploading={false}
        onPickFile={jest.fn()}
        onRemoveAttachment={jest.fn()}
        modelRouteId={1}
        modelOptions={[
          {
            value: 1,
            label: 'Provider A / Model A',
            modelName: 'Model A',
            providerName: 'Provider A',
          },
          {
            value: 2,
            label: 'Provider A / Model B',
            modelName: 'Model B',
            providerName: 'Provider A',
          },
          {
            value: 3,
            label: 'Provider B / Model C',
            modelName: 'Model C',
            providerName: 'Provider B',
          },
        ]}
        onModelChange={jest.fn()}
        reasoningSupported={false}
        reasoningRunning={false}
        reasoningOptions={[]}
        onReasoningChange={jest.fn()}
        runMode={'WRITE' as never}
        onRunModeChange={jest.fn()}
        activeInputMode=""
        effectiveActiveInputMode={'APPEND' as never}
        onActiveInputModeChange={jest.fn()}
        deviceOptions={[]}
        onDeviceConnectionChange={jest.fn()}
        readOnly={false}
        sendBlocked={false}
        onSend={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByTitle('Provider A / Model A'));
    const groups = Array.from(document.querySelectorAll('.composer-pop-group'));
    expect(groups).toHaveLength(2);
    expect(
      groups.map(
        (group) =>
          group.querySelector('.composer-pop-group-label')?.textContent,
      ),
    ).toEqual(['Provider A', 'Provider B']);
    expect(
      Array.from(groups[0].querySelectorAll('.composer-pop-copy strong')).map(
        (item) => item.textContent,
      ),
    ).toEqual(['Model A', 'Model B']);
    expect(
      Array.from(groups[1].querySelectorAll('.composer-pop-copy strong')).map(
        (item) => item.textContent,
      ),
    ).toEqual(['Model C']);
  });
});

describe('ChatComposer attachment preview', () => {
  test('opens the image lightbox when clicking an attachment preview', () => {
    const overlayModule =
      require('@/utils/desktopOverlay') as typeof import('@/utils/desktopOverlay');
    renderComposer();
    const trigger = screen.getByRole('button', { name: 'chat.viewImage' });
    expect(document.querySelector('.image-lightbox')).toBeNull();
    expect(overlayModule.hasDesktopOverlayOcclusion()).toBe(false);

    fireEvent.click(trigger);

    const lightbox = document.querySelector('.image-lightbox');
    expect(lightbox).not.toBeNull();
    expect(
      document.querySelector('.image-lightbox-img')?.getAttribute('src'),
    ).toBe('blob:pasted-preview');
    expect(overlayModule.hasDesktopOverlayOcclusion()).toBe(true);

    fireEvent.click(
      document.querySelector('.image-lightbox-close') as HTMLButtonElement,
    );
    expect(document.querySelector('.image-lightbox')).toBeNull();
    expect(overlayModule.hasDesktopOverlayOcclusion()).toBe(false);
  });
});
