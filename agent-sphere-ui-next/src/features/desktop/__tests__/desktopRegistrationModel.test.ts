import {
  buildDeviceRegistrationPayload,
  DESKTOP_REGISTRATION_ERROR_CODE,
  DesktopRegistrationError,
  desktopRegistrationErrorKey,
  isValidRegisteredDevice,
  needsDeviceRegistration,
} from '@/features/desktop/desktopRegistrationModel';
import type {
  DesktopBridgeInfo,
  DesktopBridgeSettings,
} from '@/utils/desktopBridge';

const settings: DesktopBridgeSettings = {
  serverUrl: 'https://as.example.com',
  webOrigin: 'https://as.example.com',
  deviceKey: 'device-key',
  runtimeName: 'opencode-elvina',
  language: 'system',
};

const info: DesktopBridgeInfo = {
  appVersion: '1.0.337',
  electronVersion: '30.0.0',
  platform: 'darwin',
  arch: 'arm64',
  serverUrl: 'https://as.example.com',
  configured: false,
  deviceConfigured: false,
  connectionConfigured: false,
};

describe('desktop registration model', () => {
  it('requires registration until the binding is complete', () => {
    expect(needsDeviceRegistration(undefined, { id: 1 })).toBe(true);
    expect(needsDeviceRegistration(info, { id: 1 })).toBe(true);
    expect(
      needsDeviceRegistration(
        {
          ...info,
          configured: true,
          deviceConfigured: true,
          connectionConfigured: true,
        },
        { id: 1 },
      ),
    ).toBe(true);
  });

  it('requires registration when the binding belongs to another user', () => {
    const bound: DesktopBridgeInfo = {
      ...info,
      configured: true,
      deviceConfigured: true,
      connectionConfigured: true,
      ownerUserId: 7,
    };
    expect(needsDeviceRegistration(bound, { id: 42 })).toBe(true);
    expect(needsDeviceRegistration(bound, { id: 7 })).toBe(false);
    expect(needsDeviceRegistration(bound, { id: 7, token: 'token' })).toBe(
      false,
    );
    expect(needsDeviceRegistration(bound, null)).toBe(true);
  });

  it('backfills ownership for a legacy complete binding without owner metadata', () => {
    const legacyBound: DesktopBridgeInfo = {
      ...info,
      configured: true,
      deviceConfigured: true,
      connectionConfigured: true,
    };
    expect(needsDeviceRegistration(legacyBound, { id: 42 })).toBe(true);
  });

  it('builds the registration payload from desktop settings and main-process info', () => {
    expect(buildDeviceRegistrationPayload(settings, info)).toEqual({
      deviceKey: 'device-key',
      name: 'opencode-elvina',
      os: 'darwin',
      arch: 'arm64',
      appVersion: '1.0.337',
    });
    expect(
      buildDeviceRegistrationPayload(
        { ...settings, deviceName: '  Studio Mac  ' },
        info,
      ).name,
    ).toBe('Studio Mac');
  });

  it('accepts only complete registration responses', () => {
    expect(
      isValidRegisteredDevice({
        deviceId: 12,
        deviceName: 'Studio Mac',
        deviceToken: 'device-token',
        connectionId: 78,
        connectionToken: 'connection-token',
      }),
    ).toBe(true);
    expect(isValidRegisteredDevice({ deviceId: 12 })).toBe(false);
    expect(isValidRegisteredDevice(null)).toBe(false);
  });

  it('maps known registration errors to i18n keys', () => {
    const error = new DesktopRegistrationError(
      DESKTOP_REGISTRATION_ERROR_CODE.INVALID_RESPONSE,
    );
    expect(desktopRegistrationErrorKey(error)).toBe(
      'desktop.registration.invalidResponse',
    );
    expect(desktopRegistrationErrorKey(new Error('boom'))).toBeUndefined();
  });
});
