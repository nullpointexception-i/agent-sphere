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
  const Popover = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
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
