import { getDesktopBridge } from '@/utils/desktopBridge';

const FALLBACK_COPY_AREA_SIZE = 1;

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.width = `${FALLBACK_COPY_AREA_SIZE}px`;
  textarea.style.height = `${FALLBACK_COPY_AREA_SIZE}px`;
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } finally {
    textarea.remove();
  }
  return copied;
}

/**
 * Copies text in both browser and Electron renderers. Desktop uses the native
 * Electron clipboard bridge first because the clipboard API may be blocked in
 * packaged app:// pages.
 */
export async function copyPlainText(text: string): Promise<void> {
  if (!text) throw new Error('copy text is empty');
  const desktop = getDesktopBridge();
  if (desktop?.clipboard?.writeText) {
    await desktop.clipboard.writeText(text);
    return;
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  if (legacyCopy(text)) return;
  throw new Error('clipboard unavailable');
}
