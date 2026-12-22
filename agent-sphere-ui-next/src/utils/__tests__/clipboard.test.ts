const writeTextMock = jest.fn();

jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => undefined,
}));

const { copyPlainText } =
  require('@/utils/clipboard') as typeof import('@/utils/clipboard');

describe('copyPlainText', () => {
  const originalClipboard = navigator.clipboard;

  afterEach(() => {
    writeTextMock.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    });
    document.body.innerHTML = '';
  });

  it('uses navigator.clipboard in browser mode', async () => {
    writeTextMock.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    await copyPlainText('hello');

    expect(writeTextMock).toHaveBeenCalledWith('hello');
  });

  it('falls back to execCommand when clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    });
    const execCommand = jest.fn(() => true);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    });

    await copyPlainText('fallback');

    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('rejects empty text', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    });
    await expect(copyPlainText('')).rejects.toThrow('copy text is empty');
  });
});
