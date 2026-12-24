import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
  info: jest.fn(),
};
const mockConfirm = jest.fn();
const mockHistoryPush = jest.fn();
const mockManageSceneInstance = jest.fn();
const mockManageSceneInstanceCandidates = jest.fn();
const mockManageSaveSceneInstanceTemplate = jest.fn();
const mockManageRepairSceneInstance = jest.fn();
const mockCapabilitiesFull = jest.fn();
const mockMcpPage = jest.fn();
const mockMcpHub = jest.fn();
const mockSkillPage = jest.fn();
const mockSkillHub = jest.fn();
const mockCliPage = jest.fn();
const mockBuiltinList = jest.fn();

jest.mock('@umijs/max', () => ({
  history: {
    push: (...args: unknown[]) => mockHistoryPush(...args),
  },
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id }: { id: string }) => id,
  }),
}));
jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('antd', () => {
  const React = require('react');
  const App = Object.assign(
    ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    {
      useApp: () => ({
        message: mockMessage,
        modal: { confirm: (...args: unknown[]) => mockConfirm(...args) },
      }),
    },
  );
  const Button = ({
    children,
    loading,
    disabled,
    onClick,
    type,
    icon,
    ...rest
  }: {
    children?: React.ReactNode;
    loading?: boolean;
    disabled?: boolean;
    onClick?: () => void;
    type?: string;
    icon?: React.ReactNode;
    [key: string]: unknown;
  }) =>
    React.createElement(
      'button',
      {
        ...rest,
        type: 'button',
        disabled: Boolean(disabled || loading),
        'data-variant': type,
        onClick,
      },
      icon ?? null,
      children,
    );
  const Modal = ({
    open,
    title,
    children,
    footer,
  }: {
    open?: boolean;
    title?: React.ReactNode;
    children?: React.ReactNode;
    footer?: React.ReactNode;
  }) =>
    open
      ? React.createElement(
          'div',
          { role: 'dialog' },
          React.createElement('div', { 'data-testid': 'modal-title' }, title),
          children,
          React.createElement('div', { 'data-testid': 'modal-footer' }, footer),
        )
      : null;
  const Input = (props: Record<string, unknown>) =>
    React.createElement('input', props);
  Input.TextArea = (props: Record<string, unknown>) => {
    const next = { ...props };
    delete next.autoSize;
    return React.createElement('textarea', next);
  };
  const InputNumber = ({
    onChange,
    value,
    ...rest
  }: {
    onChange?: (value: number | null) => void;
    value?: number | null;
    [key: string]: unknown;
  }) =>
    React.createElement('input', {
      ...rest,
      type: 'number',
      value: value ?? '',
      onChange: (event: { target: { value: string } }) => {
        const raw = event.target.value;
        onChange?.(raw === '' ? null : Number(raw));
      },
    });
  const Select = ({
    options = [],
    value,
    onChange,
    allowClear,
    showSearch,
    optionFilterProp,
    popupMatchSelectWidth,
    loading,
    placeholder,
    ...rest
  }: {
    options?: Array<{ value: string; label: React.ReactNode }>;
    value?: string;
    onChange?: (value: string) => void;
    allowClear?: boolean;
    showSearch?: boolean;
    optionFilterProp?: string;
    popupMatchSelectWidth?: boolean | number;
    loading?: boolean;
    placeholder?: string;
    [key: string]: unknown;
  }) =>
    React.createElement(
      'select',
      {
        ...rest,
        value: value ?? '',
        onChange: (event: { target: { value: string } }) =>
          onChange?.(event.target.value),
      },
      options.map((option) =>
        React.createElement(
          'option',
          { key: String(option.value), value: option.value },
          option.label,
        ),
      ),
    );
  const Spin = () => React.createElement('span', { 'data-spin': 'true' });
  return { App, Button, Input, InputNumber, Modal, Select, Spin };
});
jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 1 }));
jest.mock('@/services/http', () => ({
  toErrorMessage: (error: unknown, fallback: string) =>
    error instanceof Error && error.message ? error.message : fallback,
}));
jest.mock('@/services/agentSphere/applications', () => ({
  applicationApi: {
    manageSceneInstance: (...args: unknown[]) =>
      mockManageSceneInstance(...args),
    manageSceneInstanceCandidates: (...args: unknown[]) =>
      mockManageSceneInstanceCandidates(...args),
    manageSaveSceneInstanceTemplate: (...args: unknown[]) =>
      mockManageSaveSceneInstanceTemplate(...args),
    manageRepairSceneInstance: (...args: unknown[]) =>
      mockManageRepairSceneInstance(...args),
  },
}));
jest.mock('@/services/agentSphere/instances', () => ({
  instanceApi: {
    capabilitiesFull: (...args: unknown[]) => mockCapabilitiesFull(...args),
  },
}));
jest.mock('@/services/agentSphere/capabilities', () => ({
  capabilityApi: {
    mcpPage: (...args: unknown[]) => mockMcpPage(...args),
    mcpHub: (...args: unknown[]) => mockMcpHub(...args),
    skillPage: (...args: unknown[]) => mockSkillPage(...args),
    skillHub: (...args: unknown[]) => mockSkillHub(...args),
    cliPage: (...args: unknown[]) => mockCliPage(...args),
    builtinList: () => mockBuiltinList(),
  },
}));

const { SceneInstanceModal } =
  require('@/features/applications/SceneInstanceModal') as typeof import('@/features/applications/SceneInstanceModal');
const { ROUTES } =
  require('@/constants/routes') as typeof import('@/constants/routes');

const APP = {
  id: 42,
  appKey: 'demo',
  status: 'ACTIVE',
  config: JSON.stringify({
    mcp: {
      insight: { serverUrl: 'https://insight.example.com/mcp' },
      'insight-2': { serverUrl: 'https://insight-2.example.com/mcp' },
    },
  }),
};
const SCENE = {
  id: 7,
  applicationId: 42,
  sceneKey: 'chat',
  sceneType: 'CHAT',
  status: 'ACTIVE',
};

const BOUND_INSTANCE = {
  applicationId: 42,
  sceneId: 7,
  instanceId: 99,
  instanceName: 'Demo scene agent',
  instanceStatus: 'ENABLED',
  modelName: 'Model X',
  providerName: 'Provider Y',
  status: 'ACTIVE',
  systemPrompt: 'Initial prompt',
  capabilitySpecs: JSON.stringify([
    { type: 'mcp', key: 'insight', extra: { keep: true }, enabled: true },
  ]),
  instanceConfig: JSON.stringify({ temperature: 0.5, extraKey: 'keep' }),
  templateInstanceId: 12,
};

interface ModalTestProps {
  canBind?: boolean;
  app?: typeof APP | null;
  scene?: typeof SCENE | null;
  onClose?: jest.Mock;
  onSaved?: jest.Mock;
}

function renderModal({
  canBind = true,
  app = APP,
  scene = SCENE,
  onClose = jest.fn(),
  onSaved = jest.fn(),
}: ModalTestProps = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <SceneInstanceModal
        open
        app={app}
        scene={scene}
        canBind={canBind}
        onClose={onClose}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
  return { ...utils, onClose, onSaved, queryClient };
}

describe('SceneInstanceModal', () => {
  beforeEach(() => {
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockMessage.info.mockReset();
    mockConfirm.mockReset();
    mockHistoryPush.mockReset();
    mockManageSceneInstance.mockReset();
    mockManageSceneInstanceCandidates.mockReset();
    mockManageSaveSceneInstanceTemplate.mockReset();
    mockManageRepairSceneInstance.mockReset();
    mockCapabilitiesFull.mockReset();
    mockMcpPage.mockReset();
    mockMcpHub.mockReset();
    mockSkillPage.mockReset();
    mockSkillHub.mockReset();
    mockCliPage.mockReset();
    mockBuiltinList.mockReset();

    mockManageSceneInstance.mockResolvedValue(BOUND_INSTANCE);
    mockManageSceneInstanceCandidates.mockResolvedValue([]);
    mockManageSaveSceneInstanceTemplate.mockResolvedValue(BOUND_INSTANCE);
    mockManageRepairSceneInstance.mockResolvedValue({ status: 'REPAIRED' });
    mockCapabilitiesFull.mockResolvedValue([]);
    mockMcpPage.mockResolvedValue({
      records: [{ id: 5, name: 'Insight MCP', capabilityKey: 'insight' }],
    });
    mockMcpHub.mockResolvedValue({ records: [] });
    mockSkillPage.mockResolvedValue({
      records: [{ id: 9, name: 'Research Skill' }],
    });
    mockSkillHub.mockResolvedValue({ records: [] });
    mockCliPage.mockResolvedValue({ records: [] });
    mockBuiltinList.mockResolvedValue([]);
  });

  it('shows loading state while the scene instance request is pending', () => {
    mockManageSceneInstance.mockReturnValue(new Promise(() => {}));
    renderModal();

    expect(screen.getByText('apps.sceneInstance.loading')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows the error state and retries', async () => {
    mockManageSceneInstance.mockRejectedValueOnce(new Error('Load boom'));
    renderModal();

    expect(await screen.findByText('Load boom')).toBeTruthy();
    mockManageSceneInstance.mockResolvedValueOnce(BOUND_INSTANCE);
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));

    await waitFor(() => {
      expect(mockManageSceneInstance).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();
  });

  it('shows the unbound read-only empty state with close only', async () => {
    mockManageSceneInstance.mockResolvedValue(null);
    renderModal({ canBind: false });

    expect(
      await screen.findByText('apps.sceneInstance.unboundReadOnlyHint'),
    ).toBeTruthy();
    expect(screen.getByText('apps.sceneInstance.unboundTitle')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'apps.instanceTemplateSave' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'apps.sceneInstance.tabTemplate' }),
    ).toBeNull();
    expect(screen.getByRole('button', { name: 'common.close' })).toBeTruthy();
  });

  it('creates from an unbound template when saving', async () => {
    mockManageSceneInstance.mockResolvedValue(null);
    const { onClose, onSaved } = renderModal({ canBind: true });

    expect(
      await screen.findByText('apps.sceneInstance.unboundHint'),
    ).toBeTruthy();
    const cta = screen.getByRole('button', {
      name: 'apps.sceneInstance.applyTemplateCreate',
    });
    fireEvent.click(cta);

    await waitFor(() => {
      expect(mockManageSaveSceneInstanceTemplate).toHaveBeenCalledWith(42, 7, {
        systemPrompt: undefined,
        capabilitySpecs: undefined,
        instanceConfig: undefined,
        templateInstanceId: null,
      });
    });
    expect(mockMessage.success).toHaveBeenCalledWith(
      'apps.instanceTemplateSaved',
    );
    expect(onSaved).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('renders structured read-only template summary when canBind is false', async () => {
    renderModal({ canBind: false });

    expect(await screen.findByText('Demo scene agent')).toBeTruthy();
    expect(screen.getByText('Initial prompt')).toBeTruthy();
    expect(screen.getByText('apps.instancePrompt')).toBeTruthy();
    expect(screen.getAllByText('insight').length).toBeGreaterThan(0);
    expect(
      screen.getByText('apps.sceneInstance.sampling.temperature'),
    ).toBeTruthy();
    expect(
      screen.getByText('apps.sceneInstance.configCustomField'),
    ).toBeTruthy();
    expect(screen.getByText('keep')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'common.close' })).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'apps.instanceTemplateSave' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'apps.instanceRepair' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'apps.sceneInstance.training' }),
    ).toBeNull();
    expect(mockManageSceneInstanceCandidates).not.toHaveBeenCalled();
  });

  it('edits structured fields and saves a round-trip payload', async () => {
    const { onClose, onSaved, container } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('apps.instancePrompt'), {
      target: { value: 'Updated prompt' },
    });

    const capabilitySelect = container.querySelector(
      '#scene-agent-spec-capability-spec-0',
    ) as HTMLSelectElement;
    fireEvent.change(capabilitySelect, {
      target: { value: 'key:insight-2' },
    });

    const temperatureInput = container.querySelector(
      '#scene-agent-sampling-temperature',
    ) as HTMLInputElement;
    fireEvent.change(temperatureInput, { target: { value: '1.2' } });

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceTemplateSave' }),
    );

    await waitFor(() => {
      expect(mockManageSaveSceneInstanceTemplate).toHaveBeenCalledTimes(1);
    });
    const [appId, sceneId, payload] =
      mockManageSaveSceneInstanceTemplate.mock.calls[0];
    expect(appId).toBe(42);
    expect(sceneId).toBe(7);
    expect(payload.systemPrompt).toBe('Updated prompt');
    expect(JSON.parse(payload.capabilitySpecs)).toEqual([
      {
        type: 'mcp',
        key: 'insight-2',
        extra: { keep: true },
        enabled: true,
      },
    ]);
    expect(JSON.parse(payload.instanceConfig)).toEqual({
      temperature: 1.2,
      extraKey: 'keep',
    });
    expect(payload.templateInstanceId).toBe(12);
    expect(mockMessage.success).toHaveBeenCalledWith(
      'apps.instanceTemplateSaved',
    );
    expect(onSaved).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps invalid JSON text and blocks saving until fixed', async () => {
    const { container } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    const toggles = screen.getAllByRole('button', {
      name: 'apps.sceneInstance.advancedJsonShow',
    });
    fireEvent.click(toggles[0]);

    const textarea = container.querySelector(
      '#scene-agent-capability-json',
    ) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '{bad' } });

    expect(textarea.value).toBe('{bad');
    expect(
      screen.getAllByText('apps.sceneInstance.capabilityInvalidJson').length,
    ).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceTemplateSave' }),
    );

    expect(mockManageSaveSceneInstanceTemplate).not.toHaveBeenCalled();
    expect(mockMessage.error).toHaveBeenCalledWith(
      'apps.sceneInstance.validationFailed',
    );
  });

  it('blocks saving when a capability item is missing key and id', async () => {
    const { container } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    const capabilitySelect = container.querySelector(
      '#scene-agent-spec-capability-spec-0',
    ) as HTMLSelectElement;
    fireEvent.change(capabilitySelect, { target: { value: '' } });

    expect(
      screen.getByText('apps.sceneInstance.capabilityFieldsInvalid'),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceTemplateSave' }),
    );

    expect(mockManageSaveSceneInstanceTemplate).not.toHaveBeenCalled();
    expect(mockMessage.error).toHaveBeenCalledWith(
      'apps.sceneInstance.validationFailed',
    );
  });

  it('selects an existing MCP capability from options and stores its ID', async () => {
    const { container } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    await waitFor(() => {
      expect(mockMcpPage).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(
        container.querySelector(
          '#scene-agent-spec-capability-spec-0 option[value="id:5"]',
        ),
      ).toBeTruthy();
    });
    const capabilitySelect = container.querySelector(
      '#scene-agent-spec-capability-spec-0',
    ) as HTMLSelectElement;
    fireEvent.change(capabilitySelect, { target: { value: 'id:5' } });

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceTemplateSave' }),
    );
    await waitFor(() => {
      expect(mockManageSaveSceneInstanceTemplate).toHaveBeenCalledTimes(1);
    });
    const payload = mockManageSaveSceneInstanceTemplate.mock.calls[0][2];
    expect(JSON.parse(payload.capabilitySpecs)).toEqual([
      {
        type: 'mcp',
        id: 5,
        extra: { keep: true },
        enabled: true,
      },
    ]);
  });

  it('clears the capability when switching type and requires a new selection', async () => {
    const { container } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    const typeSelect = container.querySelector(
      '#scene-agent-spec-type-spec-0',
    ) as HTMLSelectElement;
    fireEvent.change(typeSelect, { target: { value: 'skill' } });

    expect(
      screen.getByText('apps.sceneInstance.capabilityFieldsInvalid'),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceTemplateSave' }),
    );
    expect(mockManageSaveSceneInstanceTemplate).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(mockSkillPage).toHaveBeenCalled();
      expect(
        container.querySelector(
          '#scene-agent-spec-capability-spec-0 option[value="id:9"]',
        ),
      ).toBeTruthy();
    });
    const capabilitySelect = container.querySelector(
      '#scene-agent-spec-capability-spec-0',
    ) as HTMLSelectElement;
    fireEvent.change(capabilitySelect, { target: { value: 'id:9' } });

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceTemplateSave' }),
    );
    await waitFor(() => {
      expect(mockManageSaveSceneInstanceTemplate).toHaveBeenCalledTimes(1);
    });
    const payload = mockManageSaveSceneInstanceTemplate.mock.calls[0][2];
    expect(JSON.parse(payload.capabilitySpecs)).toEqual([
      {
        type: 'skill',
        id: 9,
        extra: { keep: true },
        enabled: true,
      },
    ]);
  });

  it('shows a load failure hint but keeps the saved capability selectable', async () => {
    mockMcpPage.mockRejectedValue(new Error('options down'));
    const { container } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    expect(
      await screen.findByText('apps.sceneInstance.capabilitySelectLoadFailed'),
    ).toBeTruthy();
    const capabilitySelect = container.querySelector(
      '#scene-agent-spec-capability-spec-0',
    ) as HTMLSelectElement;
    expect(capabilitySelect.value).toBe('key:insight');
  });

  it('confirms repair and shows inline and toast feedback', async () => {
    const { onSaved } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceRepair' }),
    );
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const config = mockConfirm.mock.calls[0][0];
    expect(config.title).toBe('apps.sceneInstance.repairConfirmTitle');
    expect(config.content).toBe('apps.sceneInstance.repairConfirmContent');

    await act(async () => {
      await config.onOk();
    });

    expect(mockManageRepairSceneInstance).toHaveBeenCalledWith(42, 7);
    expect(mockMessage.success).toHaveBeenCalledWith('apps.instanceRepairDone');
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('apps.instanceRepairDone');
    expect(onSaved).toHaveBeenCalled();
    await waitFor(() => {
      expect(mockManageSceneInstance.mock.calls.length).toBeGreaterThanOrEqual(
        2,
      );
    });
  });

  it('shows inline and toast feedback when repair fails', async () => {
    mockManageRepairSceneInstance.mockResolvedValue({
      status: 'FAILED',
      message: 'Repair boom',
    });
    renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceRepair' }),
    );
    const config = mockConfirm.mock.calls[0][0];
    await act(async () => {
      await config.onOk();
    });

    expect(mockMessage.error).toHaveBeenCalledWith('Repair boom');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Repair boom');
  });

  it('confirms before closing when the form is dirty', async () => {
    const { onClose } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('apps.instancePrompt'), {
      target: { value: 'Dirty prompt' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'apps.cancel' }));

    expect(onClose).not.toHaveBeenCalled();
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const config = mockConfirm.mock.calls[0][0];
    expect(config.title).toBe('apps.sceneInstance.unsavedTitle');
    expect(config.content).toBe('apps.sceneInstance.unsavedContent');

    config.onOk();
    expect(onClose).toHaveBeenCalled();
  });

  it('closes directly when the form is clean', async () => {
    const { onClose } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'apps.cancel' }));

    expect(mockConfirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('loads effective capabilities in the capabilities tab', async () => {
    mockCapabilitiesFull.mockResolvedValue([
      {
        id: 1,
        instanceId: 99,
        capabilityType: 'mcp',
        capabilityId: 5,
        capabilityKey: 'insight',
        name: 'Insight MCP',
        status: 'ENABLED',
      },
    ]);
    renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('tab', { name: 'apps.sceneInstance.tabCapabilities' }),
    );

    expect(await screen.findByText('Insight MCP')).toBeTruthy();
    expect(mockCapabilitiesFull).toHaveBeenCalledWith(99);
    expect(screen.getByText('apps.sceneInstance.effectiveTitle')).toBeTruthy();
    expect(screen.getByText(/apps\.sceneInstance\.bindingId/)).toBeTruthy();
  });

  it('does not request effective capabilities for an unbound scene', async () => {
    mockManageSceneInstance.mockResolvedValue(null);
    renderModal({ canBind: true });
    expect(
      await screen.findByText('apps.sceneInstance.unboundHint'),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole('tab', { name: 'apps.sceneInstance.tabCapabilities' }),
    );

    expect(
      await screen.findByText('apps.sceneInstance.effectiveUnbound'),
    ).toBeTruthy();
    expect(mockCapabilitiesFull).not.toHaveBeenCalled();
  });

  it('shows empty and error states for effective capabilities', async () => {
    mockCapabilitiesFull
      .mockRejectedValueOnce(new Error('Caps boom'))
      .mockResolvedValueOnce([]);
    renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('tab', { name: 'apps.sceneInstance.tabCapabilities' }),
    );
    expect(await screen.findByText('Caps boom')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(
      await screen.findByText('apps.sceneInstance.effectiveEmpty'),
    ).toBeTruthy();
  });

  it('hides the training action for an unbound scene', async () => {
    mockManageSceneInstance.mockResolvedValue(null);
    renderModal();

    expect(
      await screen.findByText('apps.sceneInstance.unboundHint'),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'apps.sceneInstance.training' }),
    ).toBeNull();
  });

  it('hides the training action when the user cannot manage the instance', async () => {
    renderModal({ canBind: false });

    expect(await screen.findByText('Demo scene agent')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'apps.sceneInstance.training' }),
    ).toBeNull();
  });

  it.each([
    ['a non-chat scene', { scene: { ...SCENE, sceneType: 'QA' } }],
    ['an inactive scene', { scene: { ...SCENE, status: 'DISABLED' } }],
    ['an inactive application', { app: { ...APP, status: 'DISABLED' } }],
  ])('hides the training action for %s', async (_label, overrides) => {
    renderModal(overrides);

    expect(await screen.findByText('Demo scene agent')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'apps.sceneInstance.training' }),
    ).toBeNull();
  });

  it('shows the training action for a bound active chat scene', async () => {
    renderModal();

    expect(await screen.findByText('Demo scene agent')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'apps.sceneInstance.training' }),
    ).toBeTruthy();
  });

  it('closes the modal and navigates directly to training when clean', async () => {
    const { onClose } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.sceneInstance.training' }),
    );

    expect(mockConfirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(mockHistoryPush).toHaveBeenCalledWith(
      ROUTES.APP_SCENE_TRAINING('demo', 7),
    );
  });

  it('confirms before navigating to training when the form is dirty', async () => {
    const { onClose } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('apps.instancePrompt'), {
      target: { value: 'Dirty prompt' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'apps.sceneInstance.training' }),
    );

    expect(onClose).not.toHaveBeenCalled();
    expect(mockHistoryPush).not.toHaveBeenCalled();
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const config = mockConfirm.mock.calls[0][0];
    expect(config.title).toBe('apps.sceneInstance.trainingUnsavedTitle');
    expect(config.content).toBe('apps.sceneInstance.trainingUnsavedContent');
    expect(config.okText).toBe('apps.sceneInstance.trainingConfirm');
    expect(config.cancelText).toBe('apps.sceneInstance.keepEditing');

    config.onOk();
    expect(onClose).toHaveBeenCalled();
    expect(mockHistoryPush).toHaveBeenCalledWith(
      ROUTES.APP_SCENE_TRAINING('demo', 7),
    );
  });

  it('shows a candidate load error with retry and refetches candidates', async () => {
    mockManageSceneInstanceCandidates
      .mockRejectedValueOnce(new Error('Candidates boom'))
      .mockResolvedValueOnce([{ id: 5, name: 'Candidate agent' }]);
    renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();
    expect(
      await screen.findByText('apps.sceneInstance.templateInstanceLoadFailed'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));

    await waitFor(() => {
      expect(mockManageSceneInstanceCandidates).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText(/Candidate agent/)).toBeTruthy();
  });

  it('keeps selecting no template and saving available when candidates fail', async () => {
    mockManageSceneInstanceCandidates.mockRejectedValue(
      new Error('Candidates boom'),
    );
    const { onClose } = renderModal();
    expect(await screen.findByText('Demo scene agent')).toBeTruthy();
    expect(
      await screen.findByText('apps.sceneInstance.templateInstanceLoadFailed'),
    ).toBeTruthy();

    const select = screen.getByLabelText(
      'apps.sceneInstance.templateInstance',
    ) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: '' } });
    fireEvent.click(
      screen.getByRole('button', { name: 'apps.instanceTemplateSave' }),
    );

    await waitFor(() => {
      expect(mockManageSaveSceneInstanceTemplate).toHaveBeenCalledWith(
        42,
        7,
        expect.objectContaining({ templateInstanceId: null }),
      );
    });
    expect(onClose).toHaveBeenCalled();
  });
});
