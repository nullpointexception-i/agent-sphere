import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toLocalToolsFormValues } from '@/features/desktop/localToolsSettingsModel';

const mockMessageSuccess = jest.fn();
const mockMessageError = jest.fn();
const mockForm = {
  validateFields: jest.fn(),
  setFieldsValue: jest.fn(),
  setFieldValue: jest.fn(),
};

jest.mock('@umijs/max', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id }: { id: string }) => id,
  }),
}));
jest.mock('antd', () => {
  const React = require('react');
  const App = Object.assign(
    ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    {
      useApp: () => ({
        message: { success: mockMessageSuccess, error: mockMessageError },
      }),
    },
  );
  const Alert = ({ title }: { title?: React.ReactNode }) =>
    React.createElement('div', { role: 'alert' }, title);
  const Button = ({
    children,
    onClick,
    loading: _loading,
    type: _type,
    ...rest
  }: Record<string, any>) =>
    React.createElement(
      'button',
      { ...rest, type: 'button', onClick },
      children,
    );
  const Spin = ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children);
  const Form = { useForm: () => [mockForm] };
  return { Alert, App, Button, Form, Spin };
});
jest.mock('@/features/desktop/LocalToolsSettingsForm', () => ({
  LocalToolsSettingsForm: () => <div data-testid="local-tools-form" />,
}));

const { LocalToolsConfigSection } = require(
  '@/features/desktop/LocalToolsConfigSection',
) as typeof import('@/features/desktop/LocalToolsConfigSection');

function createBridge() {
  const nextSettings = {
    serverUrl: 'https://as.example.com',
    webOrigin: 'https://as.example.com',
    deviceKey: 'device-key',
    runtimeName: 'runtime',
    language: 'en-US',
    localTools: { enabled: true, shellEnabled: true },
  };
  return {
    nextSettings,
    bridge: {
      settings: {
        get: jest.fn(async () => nextSettings),
        update: jest.fn(async () => nextSettings),
        test: jest.fn(),
        pickDirectory: jest.fn(async () => null),
      },
      localTools: {
        openWorkspace: jest.fn(async () => '/workspace'),
        secrets: jest.fn(async () => ({ minimaxApiKey: true })),
        setMinimaxApiKey: jest.fn(),
        listApplications: jest.fn(async () => []),
      },
    },
  };
}

const formValues = {
  deviceName: ' Studio ',
  enabled: true,
  shellEnabled: true,
  computerEnabled: false,
  mediaEnabled: false,
  workspaceRoot: ' /workspace ',
};

describe('LocalToolsConfigSection', () => {
  beforeEach(() => {
    mockMessageSuccess.mockReset();
    mockMessageError.mockReset();
    mockForm.validateFields.mockReset();
    mockForm.setFieldsValue.mockReset();
    mockForm.setFieldValue.mockReset();
    mockForm.validateFields.mockResolvedValue(formValues);
  });

  it('loads bridge settings and saves the local tools patch', async () => {
    const { bridge, nextSettings } = createBridge();
    const onSettingsUpdated = jest.fn();

    render(
      <LocalToolsConfigSection
        bridge={bridge as never}
        settings={nextSettings as never}
        loading={false}
        onSettingsUpdated={onSettingsUpdated}
        onOpenWorkspace={jest.fn()}
      />,
    );

    expect(mockForm.setFieldsValue).toHaveBeenCalledWith(
      toLocalToolsFormValues(nextSettings as never),
    );
    fireEvent.click(screen.getByText('desktop.localTools.save'));

    await waitFor(() =>
      expect(bridge.settings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          deviceName: 'Studio',
          localTools: expect.objectContaining({
            enabled: true,
            shellEnabled: true,
            workspaceRoot: '/workspace',
          }),
        }),
      ),
    );
    expect(onSettingsUpdated).toHaveBeenCalledWith(nextSettings);
    await waitFor(() =>
      expect(mockMessageSuccess).toHaveBeenCalledWith(
        'desktop.localTools.saved',
      ),
    );
  });

  it('shows an error message when saving fails', async () => {
    const { bridge, nextSettings } = createBridge();
    bridge.settings.update.mockRejectedValueOnce(new Error('save failed'));

    render(
      <LocalToolsConfigSection
        bridge={bridge as never}
        settings={nextSettings as never}
        loading={false}
        onSettingsUpdated={jest.fn()}
        onOpenWorkspace={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByText('desktop.localTools.save'));
    await waitFor(() =>
      expect(mockMessageError).toHaveBeenCalledWith('save failed'),
    );
  });
});
