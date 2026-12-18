/** Browser identity helpers for the embedded desktop browser (pure functions, no Electron imports). */

const FALLBACK_CHROME_VERSION = '120.0.0.0';
const WINDOWS_UA_PLATFORM = 'Windows NT 10.0; Win64; x64';
const MAC_UA_PLATFORM = 'Macintosh; Intel Mac OS X 10_15_7';
const LINUX_UA_PLATFORM = 'X11; Linux x86_64';
const SAFARI_TOKEN = 'Safari/537.36';
const BRAND_NOT_A_BRAND = 'Not_A Brand';
const BRAND_CHROMIUM = 'Chromium';
const BRAND_CHROME = 'Google Chrome';
const BRAND_NOT_A_BRAND_VERSION = '24';
const DEFAULT_LOCALE = 'en-US';
const CHROME_VERSION_PATTERN = /^\d+(?:\.\d+)*$/;

function normalizeLocale(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return DEFAULT_LOCALE;
  return value.replace(/_/g, '-');
}

export function browserChromeVersion(rawVersion: string | undefined = process.versions.chrome): string {
  const value = (rawVersion ?? '').trim();
  return CHROME_VERSION_PATTERN.test(value) ? value : FALLBACK_CHROME_VERSION;
}

export function browserMajorVersion(rawVersion?: string): string {
  return browserChromeVersion(rawVersion).split('.')[0] || '120';
}

export function browserUaPlatform(platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') return WINDOWS_UA_PLATFORM;
  if (platform === 'darwin') return MAC_UA_PLATFORM;
  return LINUX_UA_PLATFORM;
}

export function browserUserAgent(
  platform: NodeJS.Platform = process.platform,
  chromeVersion?: string,
): string {
  return `Mozilla/5.0 (${browserUaPlatform(platform)}) AppleWebKit/537.36 (KHTML, like Gecko) `
    + `Chrome/${browserChromeVersion(chromeVersion)} ${SAFARI_TOKEN}`;
}

export function browserAcceptLanguages(rawLocale: string | undefined): string {
  const locale = normalizeLocale(rawLocale);
  const base = locale.split('-')[0] || 'en';
  if (locale === DEFAULT_LOCALE) return 'en-US,en;q=0.9';
  return `${locale},${base};q=0.9,en;q=0.8`;
}

export interface BrowserUserAgentMetadata {
  brands: Array<{ brand: string; version: string }>;
  fullVersionList: Array<{ brand: string; version: string }>;
  platform: string;
  platformVersion: string;
  architecture: string;
  model: string;
  mobile: boolean;
  bitness: string;
  wow64: boolean;
}

export function browserNavigatorPlatform(platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') return 'Win32';
  if (platform === 'darwin') return 'MacIntel';
  return 'Linux x86_64';
}

export function browserUaMetadata(
  platform: NodeJS.Platform = process.platform,
  chromeVersion?: string,
): BrowserUserAgentMetadata {
  const version = browserChromeVersion(chromeVersion);
  const major = browserMajorVersion(chromeVersion);
  return {
    brands: [
      { brand: BRAND_NOT_A_BRAND, version: BRAND_NOT_A_BRAND_VERSION },
      { brand: BRAND_CHROMIUM, version: major },
      { brand: BRAND_CHROME, version: major },
    ],
    fullVersionList: [
      { brand: BRAND_NOT_A_BRAND, version: `${BRAND_NOT_A_BRAND_VERSION}.0.0.0` },
      { brand: BRAND_CHROMIUM, version },
      { brand: BRAND_CHROME, version },
    ],
    platform: platform === 'win32' ? 'Windows' : platform === 'darwin' ? 'macOS' : 'Linux',
    platformVersion: platform === 'win32' ? '10.0.0' : platform === 'darwin' ? '14.0.0' : '6.0.0',
    architecture: 'x86',
    model: '',
    mobile: false,
    bitness: '64',
    wow64: false,
  };
}

export function browserProfileId(deviceKey?: string, connectionId?: number): string {
  const raw = (deviceKey ?? '').trim();
  if (raw) return raw.replace(/[^a-zA-Z0-9._-]/g, '-');
  return connectionId != null ? String(connectionId) : 'local';
}

/** Stable profile key: deviceKey survives reconnect/re-authorization, connectionId is only a fallback. */
export function browserProfilePartition(deviceKey?: string, connectionId?: number): string {
  return `persist:agentsphere-browser:${browserProfileId(deviceKey, connectionId)}`;
}

/** Chromium's on-disk partition directory name (URL-encoded partition name). */
export function browserProfileDirectoryName(deviceKey?: string, connectionId?: number): string {
  return encodeURIComponent(`agentsphere-browser:${browserProfileId(deviceKey, connectionId)}`);
}

export function browserStealthScript(): string {
  return `(() => {
    try {
      if (navigator.webdriver) {
        Object.defineProperty(Navigator.prototype, 'webdriver', {
          get: () => undefined,
          configurable: true,
        });
      }
    } catch (e) {}
  })();`;
}
