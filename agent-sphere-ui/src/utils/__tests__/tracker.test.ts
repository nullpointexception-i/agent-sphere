/**
 * Round-3 F12: host telemetry must not capture business text from an embedded micro-app.
 * The host marks the micro-app mount region with `data-microapp-host`; clicks and selections
 * inside it are the slave app's own business and must never enter the host telemetry batch.
 */
jest.mock('@/utils/auth', () => ({ getToken: () => 'test-token' }));

import { tracker } from '@/utils/tracker';

const fetchMock = jest.fn(() => Promise.resolve({ ok: true }));
// @ts-expect-error test stub for native fetch
global.fetch = fetchMock;

const PRODUCT_CODE = 'HA004044';
const AMOUNT = '22,565';

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockClear();
  document.body.innerHTML = '';
});

afterEach(() => {
  jest.useRealTimers();
});

function flushBatch(): Array<Record<string, unknown>> {
  // The tracker buffers events and flushes on its timer; advance past it and read the POST body.
  jest.advanceTimersByTime(30000);
  const call = fetchMock.mock.calls.find((c) => String(c[0]).includes('/track/frontend'));
  return call ? JSON.parse((call[1] as { body: string }).body) : [];
}

test('clicks inside an embedded micro-app are not tracked, host clicks still are', () => {
  const host = document.createElement('div');
  host.setAttribute('data-microapp-host', '');
  const inside = document.createElement('button');
  inside.textContent = `${PRODUCT_CODE} · ${AMOUNT} 元`;
  host.appendChild(inside);
  document.body.appendChild(host);

  const outside = document.createElement('button');
  outside.textContent = 'Host Action';
  document.body.appendChild(outside);

  tracker.init();
  inside.click();
  outside.click();

  const batch = flushBatch();
  const clicks = batch.filter((e) => e.eventType === 'CLICK');
  expect(clicks).toHaveLength(1);
  expect(String(clicks[0].elementText)).toContain('Host Action');
  expect(JSON.stringify(batch)).not.toContain(PRODUCT_CODE);
  expect(JSON.stringify(batch)).not.toContain(AMOUNT);
});
