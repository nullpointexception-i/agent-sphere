import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Generates every raster brand icon from the single canonical fox logo:
 *   ../agent-sphere-ui-next/public/logo.svg
 *
 * Outputs:
 *   resources/logo.svg      copied canonical source
 *   resources/icon.png      1024x1024 desktop/window icon
 *   resources/tray.png      32x32 tray icon
 *   resources/icon.ico      Windows executable icon (16..256)
 *   ../agent-sphere-ui-next/public/favicon.ico  web favicon (16..256)
 *
 * Rendering uses a locally installed Chromium browser in headless mode so no
 * extra npm dependency is required. Override discovery with BROWSER_PATH.
 */

const desktopDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const repoRoot = path.resolve(desktopDir, '..');
const sourceSvg = path.resolve(repoRoot, 'agent-sphere-ui-next', 'public', 'logo.svg');
const resourcesDir = path.resolve(desktopDir, 'resources');
const webPublicDir = path.resolve(repoRoot, 'agent-sphere-ui-next', 'public');
const tempRoot = path.join(os.tmpdir(), `agentsphere-icons-${process.pid}`);

// electron-builder rejects Windows icons without a 256x256 entry.
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

function buildSheetHtml(svg, size) {
  // Explicit pixel sizing avoids headless Chromium's minimum viewport width
  // shifting/cropping small icons such as 256x256.
  return `<!doctype html><html><head><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`;
}

function renderPng(browser, svg, size, outputPath) {
  const sheetPath = path.join(tempRoot, `logo-${size}.html`);
  writeFileSync(sheetPath, buildSheetHtml(svg, size));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--default-background-color=00000000',
    '--force-device-scale-factor=1',
    `--window-size=${size},${size}`,
    `--user-data-dir=${path.join(tempRoot, `profile-${size}`)}`,
    `--screenshot=${outputPath}`,
    `file:///${sheetPath.replace(/\\/g, '/')}`,
  ];
  const result = spawnSync(browser, args, { encoding: 'utf8' });
  if (result.status !== 0 || !existsSync(outputPath)) {
    throw new Error(
      `Failed to render ${size}x${size} icon with browser: ${result.stderr || result.stdout || 'no output'}`,
    );
  }
}

function buildIco(pngPaths, sizes) {
  const images = pngPaths.map((file) => readFileSync(file));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  const entries = [];
  let offset = 6 + images.length * 16;
  images.forEach((png, index) => {
    const size = sizes[index];
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    entries.push(entry);
  });

  return Buffer.concat([header, ...entries, ...images]);
}

function main() {
  if (!existsSync(sourceSvg)) {
    throw new Error(`Canonical logo not found: ${sourceSvg}`);
  }
  const browser = findBrowser();
  if (!browser) {
    throw new Error(
      'No Chromium browser found. Set BROWSER_PATH to Chrome or Edge to regenerate icons.',
    );
  }

  mkdirSync(resourcesDir, { recursive: true });
  mkdirSync(webPublicDir, { recursive: true });
  mkdirSync(tempRoot, { recursive: true });

  const svg = readFileSync(sourceSvg, 'utf8');
  copyFileSync(sourceSvg, path.join(resourcesDir, 'logo.svg'));
  renderPng(browser, svg, 1024, path.join(resourcesDir, 'icon.png'));
  renderPng(browser, svg, 32, path.join(resourcesDir, 'tray.png'));

  const icoPngs = ICO_SIZES.map((size) => {
    const target = path.join(tempRoot, `ico-${size}.png`);
    renderPng(browser, svg, size, target);
    return target;
  });
  const ico = buildIco(icoPngs, ICO_SIZES);
  writeFileSync(path.join(resourcesDir, 'icon.ico'), ico);
  writeFileSync(path.join(webPublicDir, 'favicon.ico'), ico);

  rmSync(tempRoot, { recursive: true, force: true });
  console.log(
    'Generated resources/icon.png, resources/tray.png, resources/icon.ico and public/favicon.ico from public/logo.svg',
  );
}

main();
