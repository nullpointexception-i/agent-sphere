import { getDesktopBridge } from '@/utils/desktopBridge';

export function setDesktopTaskbarWorking(working: boolean): void {
  try {
    void getDesktopBridge()
      ?.taskbar?.setWorking(working)
      .catch(() => undefined);
  } catch {
    // Taskbar progress is optional; browsers and older desktop shells ignore it.
  }
}
