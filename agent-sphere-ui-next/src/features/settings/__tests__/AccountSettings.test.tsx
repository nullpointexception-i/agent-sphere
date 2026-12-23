import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { ACTIVE_INPUT_MODE, TENANT_STATUS } from '@/constants/status';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockMessage = { success: jest.fn(), error: jest.fn() };
const mockForm = {
  validateFields: jest.fn(),
  resetFields: jest.fn(),
  setFieldsValue: jest.fn(),
  getFieldValue: jest.fn(),
};
const mockOnClose = jest.fn();
const mockRefreshUser = jest.fn();
const mockSwitchTenant = jest.fn();
const mockLogout = jest.fn();

let mockCurrentUser: Record<string, unknown> = {
  username: 'alice',
  displayName: 'Alice',
  englishName: 'Alice W',
  avatar: '',
  currentTenantName: 'Tenant A',
  roles: ['ADMIN'],
};
let mockSwitchingTenant = false;

const mockAuthApi = {
  preferences: jest.fn(),
  updatePreferences: jest.fn(),
  updateProfile: jest.fn(),
  updatePassword: jest.fn(),
  logoutAll: jest.fn(),
};
const mockTenantApi = {
  mine: jest.fn(),
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
}));
jest.mock(
  '@ant-design/icons',
  () =>
    new Proxy(
      { __esModule: true },
      {
        get: (target, prop) =>
          typeof prop === 'string' && prop in target
            ? (target as Record<string, unknown>)[prop]
            : () => null,
      },
    ),
);
jest.mock('antd', () => {
  const React = require('react');
  const App = Object.assign(
    ({ children }: { children?: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    {
      useApp: () => ({ message: mockMessage }),
    },
  );
  const Button = ({
    children,
    loading,
    disabled,
    onClick,
    icon,
    type,
    danger,
    size,
    ...rest
  }: {
    children?: ReactNode;
    loading?: boolean;
    disabled?: boolean;
    onClick?: () => void;
    icon?: ReactNode;
    type?: string;
    danger?: boolean;
    size?: string;
    [key: string]: unknown;
  }) => {
    void icon;
    void type;
    void danger;
    void size;
    return React.createElement(
      'button',
      {
        type: 'button',
        disabled: disabled || loading,
        onClick,
        ...rest,
      },
      children,
    );
  };
  const Input: any = (props: any) => {
    const { maxLength, ...rest } = props;
    return React.createElement('input', { maxLength, ...rest });
  };
  Input.Password = (props: any) =>
    React.createElement('input', { type: 'password', ...props });
  const Select = ({
    options,
    loading,
    className,
    value,
    onChange,
    disabled,
    placeholder,
  }: any) => {
    void loading;
    void placeholder;
    return React.createElement(
      'select',
      {
        className,
        value: value ?? '',
        disabled,
        onChange: (event: { target: { value: string } }) =>
          onChange?.(event.target.value),
      },
      (options || []).map((option: any) =>
        React.createElement(
          'option',
          { key: String(option.value), value: option.value },
          option.label,
        ),
      ),
    );
  };
  const Form: any = ({ children }: any) =>
    React.createElement('form', null, children);
  Form.useForm = () => [mockForm];
  Form.Item = ({ children, label, name }: any) =>
    React.createElement(
      'div',
      { 'data-field': name },
      label ? React.createElement('span', null, label) : null,
      children,
    );
  return { App, Button, Form, Input, Select };
});
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    refreshUser: mockRefreshUser,
    switchTenant: mockSwitchTenant,
    switchingTenant: mockSwitchingTenant,
    logout: mockLogout,
  }),
}));
jest.mock('@/services/agentSphere/auth', () => ({
  authApi: mockAuthApi,
  tenantApi: mockTenantApi,
}));
jest.mock('@/services/http', () => ({
  toErrorMessage: (error: unknown, fallback: string) =>
    error instanceof Error && error.message ? error.message : fallback,
}));
jest.mock('@/utils/i18nDefaults', () => ({
  localizedKnownText: (_intl: unknown, value: string | null | undefined) =>
    value ?? '',
}));

class MockFileReader {
  result: string | null = null;
  onload: (() => void) | null = null;
  readAsDataURL = jest.fn(() => {
    this.result = 'data:image/png;base64,avatar';
    this.onload?.();
  });
}

let accountModule: typeof import('@/features/settings/AccountSettings');
const originalFileReader = globalThis.FileReader;

function renderAccount() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <accountModule.AccountSettings onClose={mockOnClose} />
    </QueryClientProvider>,
  );
}

describe('AccountSettings', () => {
  beforeAll(() => {
    accountModule = require('@/features/settings/AccountSettings');
    (globalThis as any).FileReader = MockFileReader;
  });

  afterAll(() => {
    (globalThis as any).FileReader = originalFileReader;
  });

  beforeEach(() => {
    mockCurrentUser = {
      username: 'alice',
      displayName: 'Alice',
      englishName: 'Alice W',
      avatar: '',
      currentTenantName: 'Tenant A',
      roles: ['ADMIN'],
    };
    mockSwitchingTenant = false;
    mockForm.validateFields.mockReset();
    mockForm.resetFields.mockReset();
    mockForm.setFieldsValue.mockReset();
    mockAuthApi.preferences.mockResolvedValue({
      activeInputMode: null,
      defaultActiveInputMode: ACTIVE_INPUT_MODE.APPEND,
    });
    mockAuthApi.updatePreferences.mockResolvedValue({});
    mockAuthApi.updateProfile.mockResolvedValue(undefined);
    mockAuthApi.updatePassword.mockResolvedValue(undefined);
    mockAuthApi.logoutAll.mockResolvedValue(undefined);
    mockRefreshUser.mockResolvedValue(undefined);
    mockSwitchTenant.mockResolvedValue(undefined);
    mockLogout.mockResolvedValue(undefined);
    mockTenantApi.mine.mockResolvedValue([
      {
        tenantId: 1,
        tenantName: 'Tenant A',
        tenantCode: 'tenant-a',
        tenantStatus: TENANT_STATUS.ACTIVE,
        isCurrent: true,
      },
      {
        tenantId: 2,
        tenantName: 'Tenant B',
        tenantCode: 'tenant-b',
        tenantStatus: TENANT_STATUS.ACTIVE,
        isCurrent: false,
      },
      {
        tenantId: 3,
        tenantName: 'Tenant C',
        tenantCode: 'tenant-c',
        tenantStatus: TENANT_STATUS.DISABLED,
        isCurrent: false,
      },
    ]);
  });

  it('renders account sections and uses a styled avatar trigger', async () => {
    const { container } = renderAccount();
    expect(screen.getByText('account.profile')).toBeTruthy();
    expect(screen.getByText('account.preferences')).toBeTruthy();
    expect(screen.getByText('account.tenants')).toBeTruthy();
    expect(screen.getByText('account.changePassword')).toBeTruthy();
    expect(screen.getByText('account.security')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText('Tenant B')).toBeTruthy();
    });

    const avatarInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    expect(avatarInput).not.toBeNull();
    expect(avatarInput.className).toContain('account-avatar-input');
    expect(avatarInput.accept).toBe('image/*');
    const clickSpy = jest.spyOn(avatarInput, 'click');
    fireEvent.click(
      screen.getByRole('button', { name: 'account.changeAvatar' }),
    );
    expect(clickSpy).toHaveBeenCalled();
  });

  it('uploads an avatar and saves trimmed profile fields', async () => {
    mockForm.validateFields.mockResolvedValue({
      displayName: ' Alice ',
      englishName: ' Alice W ',
    });
    const { container } = renderAccount();
    const file = new File(['avatar'], 'avatar.png', { type: 'image/png' });
    const avatarInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(avatarInput, { target: { files: [file] } });

    await waitFor(() => {
      const image = container.querySelector('.account-avatar img');
      expect(image?.getAttribute('src')).toBe('data:image/png;base64,avatar');
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'account.saveProfile' }),
    );
    await waitFor(() => {
      expect(mockAuthApi.updateProfile).toHaveBeenCalledWith({
        displayName: 'Alice',
        englishName: 'Alice W',
        avatar: 'data:image/png;base64,avatar',
      });
    });
    expect(mockRefreshUser).toHaveBeenCalled();
    expect(mockMessage.success).toHaveBeenCalledWith('settings.saved');
  });

  it('rejects an oversized avatar file', async () => {
    const { container } = renderAccount();
    const file = new File(['avatar'], 'avatar.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 3 * 1024 * 1024 });
    const avatarInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(avatarInput, { target: { files: [file] } });
    await waitFor(() => {
      expect(mockMessage.error).toHaveBeenCalledWith('account.avatarTooLarge');
    });
  });

  it('updates the active input preference', async () => {
    renderAccount();
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    await waitFor(() => {
      expect(select.value).toBe('');
    });
    fireEvent.change(select, {
      target: { value: ACTIVE_INPUT_MODE.INTERRUPT },
    });
    await waitFor(() => {
      expect(mockAuthApi.updatePreferences).toHaveBeenCalledWith(
        ACTIVE_INPUT_MODE.INTERRUPT,
      );
    });
    expect(mockMessage.success).toHaveBeenCalledWith('settings.saved');
  });

  it('switches tenants and disables inactive ones', async () => {
    renderAccount();
    await waitFor(() => {
      expect(screen.getByText('Tenant B')).toBeTruthy();
    });
    const rowB = screen
      .getByText('Tenant B')
      .closest('.account-tenant-row') as HTMLElement;
    const rowC = screen
      .getByText('Tenant C')
      .closest('.account-tenant-row') as HTMLElement;
    const switchButton = within(rowB).getByRole('button', {
      name: 'account.switchTenant',
    });
    expect(
      (
        within(rowC).getByRole('button', {
          name: 'account.switchTenant',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.click(switchButton);
    await waitFor(() => {
      expect(mockSwitchTenant).toHaveBeenCalledWith(2);
    });
    expect(mockMessage.success).toHaveBeenCalledWith('account.tenantSwitched');
  });

  it('updates the password and resets the form', async () => {
    mockForm.validateFields.mockResolvedValue({
      oldPassword: 'old-pass',
      newPassword: 'new-pass',
      confirmPassword: 'new-pass',
    });
    renderAccount();
    fireEvent.click(
      screen.getByRole('button', { name: 'account.updatePassword' }),
    );
    await waitFor(() => {
      expect(mockAuthApi.updatePassword).toHaveBeenCalledWith({
        oldPassword: 'old-pass',
        newPassword: 'new-pass',
      });
    });
    expect(mockForm.resetFields).toHaveBeenCalled();
    expect(mockMessage.success).toHaveBeenCalledWith('account.passwordUpdated');
  });

  it('signs out all devices and signs out the current account', async () => {
    renderAccount();
    fireEvent.click(screen.getByRole('button', { name: 'account.logoutAll' }));
    await waitFor(() => {
      expect(mockAuthApi.logoutAll).toHaveBeenCalled();
    });
    expect(mockMessage.success).toHaveBeenCalledWith('account.loggedOutAll');

    fireEvent.click(screen.getByRole('button', { name: 'account.logout' }));
    expect(mockOnClose).toHaveBeenCalled();
    expect(mockLogout).toHaveBeenCalled();
  });
});
