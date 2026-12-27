import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
};
const mockInstanceApi = {
  capabilitiesFull: jest.fn(),
  bindCapabilities: jest.fn(),
  unbindCapability: jest.fn(),
};
const mockCapabilityApi = {
  mcpPage: jest.fn(),
  mcpHubFollowed: jest.fn(),
  skillPage: jest.fn(),
  skillHubFollowed: jest.fn(),
  cliPage: jest.fn(),
  builtinList: jest.fn(),
};
const mockDeviceApi = {
  catalog: jest.fn(),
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
  const Modal = ({ open, children }: { open?: boolean; children?: any }) =>
    open ? React.createElement('div', null, children) : null;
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
  const Input: any = (props: any) =>
    React.createElement('input', {
      value: props.value,
      placeholder: props.placeholder,
      onChange: props.onChange,
    });
  const Spin = () => React.createElement('span', null, 'loading');
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({ message: mockMessage });
  return { App, Button, Input, Modal, Spin };
});

jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 3 }));
jest.mock('@/services/agentSphere/instances', () => ({
  instanceApi: mockInstanceApi,
}));
jest.mock('@/services/agentSphere/capabilities', () => ({
  capabilityApi: mockCapabilityApi,
}));
jest.mock('@/services/agentSphere/devices', () => ({
  deviceApi: mockDeviceApi,
}));

const { InstanceBindingModal } =
  require('@/features/instances/components/InstanceBindingModal') as typeof import('@/features/instances/components/InstanceBindingModal');

function renderModal() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <InstanceBindingModal
        target={{ id: 123, name: 'hunter assist' }}
        canBind
        canUnbind
        onClose={jest.fn()}
        onChanged={jest.fn()}
      />
    </QueryClientProvider>,
  );
}

describe('InstanceBindingModal Hub bindings', () => {
  beforeEach(() => {
    mockInstanceApi.capabilitiesFull.mockResolvedValue([]);
    mockInstanceApi.bindCapabilities.mockResolvedValue([]);
    mockCapabilityApi.mcpPage.mockResolvedValue({ records: [] });
    mockCapabilityApi.mcpHubFollowed.mockResolvedValue([]);
    mockCapabilityApi.skillPage.mockResolvedValue({ records: [] });
    mockCapabilityApi.skillHubFollowed.mockResolvedValue([]);
    mockCapabilityApi.cliPage.mockResolvedValue({ records: [] });
    mockCapabilityApi.builtinList.mockResolvedValue([]);
    mockDeviceApi.catalog.mockResolvedValue([]);
  });

  it('lists only followed Hub MCPs and binds them as mcp_hub', async () => {
    mockCapabilityApi.mcpHubFollowed.mockResolvedValue([
      { id: 11, name: 'bole-mcp', serverUrl: 'https://bole/mcp' },
    ]);

    renderModal();

    fireEvent.click(
      await screen.findByText('capabilities.bindingType.mcp_hub'),
    );
    expect(await screen.findByText('instances.followedHubHint')).toBeTruthy();
    fireEvent.click(await screen.findByText('bole-mcp'));
    fireEvent.click(screen.getByText('instances.bindSelected'));

    await waitFor(() => {
      expect(mockCapabilityApi.mcpHubFollowed).toHaveBeenCalled();
      expect(mockInstanceApi.bindCapabilities).toHaveBeenCalledWith([
        {
          instanceId: 123,
          capabilityType: 'mcp_hub',
          capabilityId: 11,
          capabilityKey: undefined,
        },
      ]);
    });
  });

  it('lists only followed Hub skills and binds them as skill_hub', async () => {
    mockCapabilityApi.skillHubFollowed.mockResolvedValue([
      { id: 21, name: 'followed-skill', description: 'hub skill' },
    ]);

    renderModal();

    fireEvent.click(
      await screen.findByText('capabilities.bindingType.skill_hub'),
    );
    fireEvent.click(await screen.findByText('followed-skill'));
    fireEvent.click(screen.getByText('instances.bindSelected'));

    await waitFor(() => {
      expect(mockCapabilityApi.skillHubFollowed).toHaveBeenCalled();
      expect(mockInstanceApi.bindCapabilities).toHaveBeenCalledWith([
        {
          instanceId: 123,
          capabilityType: 'skill_hub',
          capabilityId: 21,
          capabilityKey: undefined,
        },
      ]);
    });
  });

  it('shows the follow guidance when no Hub entries are followed', async () => {
    renderModal();

    fireEvent.click(
      await screen.findByText('capabilities.bindingType.mcp_hub'),
    );

    expect(await screen.findByText('instances.followedHubEmpty')).toBeTruthy();
  });
});
