import { spawn } from 'node:child_process';

const CS = String.raw`
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class ASWin32 {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, int dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
  [DllImport("kernel32.dll")] public static extern uint GetTickCount();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct GUITHREADINFO {
    public uint cbSize; public uint flags;
    public IntPtr hwndActive; public IntPtr hwndFocus; public IntPtr hwndCapture;
    public IntPtr hwndMenuOwner; public IntPtr hwndMoveSize; public IntPtr hwndCaret;
    public RECT rcCaret;
  }
  [DllImport("user32.dll")] public static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO pgui);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lp);

  public static void Init() { SetProcessDPIAware(); }

  private static string ClassName(IntPtr h) {
    var sb = new StringBuilder(256);
    GetClassName(h, sb, 256);
    return sb.ToString();
  }

  /**
   * Empty when the foreground window is safe to automate. Otherwise returns a
   * reason: secure_desktop, credential_window, credential_process, password_field.
   * Language-independent so it also works on localized Windows builds.
   */
  public static string SensitiveWindow() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return "secure_desktop";
    uint pid;
    uint tid = GetWindowThreadProcessId(h, out pid);
    string cls = ClassName(h);
    string proc = "";
    try { proc = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch {}
    if (cls == "Credential Dialog Xaml Host" || cls == "LogonUI" || cls == "ConsentUI") {
      return "credential_window";
    }
    if (proc == "LogonUI" || proc == "ConsentUI" || proc == "CredentialUIBroker") {
      return "credential_process";
    }
    var info = new GUITHREADINFO();
    info.cbSize = (uint)Marshal.SizeOf(info);
    if (GetGUIThreadInfo(tid, ref info) && info.hwndFocus != IntPtr.Zero) {
      string focusClass = ClassName(info.hwndFocus);
      int style = GetWindowLong(info.hwndFocus, -16);
      const int ES_PASSWORD = 0x0020;
      bool editClass = focusClass == "Edit" || focusClass == "RichEdit20W"
        || focusClass == "RichEdit50W";
      if (editClass && (style & ES_PASSWORD) != 0) return "password_field";
      if (focusClass.IndexOf("Password", StringComparison.OrdinalIgnoreCase) >= 0) {
        return "password_field";
      }
    }
    return "";
  }

  public static uint UserIdleMs() {
    var info = new LASTINPUTINFO();
    info.cbSize = (uint)Marshal.SizeOf(info);
    if (!GetLastInputInfo(ref info)) return 0;
    return GetTickCount() - info.dwTime;
  }

  public static void Click(int x, int y, int button, int count) {
    SetCursorPos(x, y);
    uint down = button == 2 ? 0x0008u : 0x0002u;
    uint up = button == 2 ? 0x0010u : 0x0004u;
    for (int i = 0; i < count; i++) {
      mouse_event(down, 0, 0, 0, UIntPtr.Zero);
      mouse_event(up, 0, 0, 0, UIntPtr.Zero);
    }
  }

  public static void Scroll(int x, int y, int delta) {
    SetCursorPos(x, y);
    mouse_event(0x0800, 0, 0, delta, UIntPtr.Zero);
  }

  public static void KeyDown(int vk) { keybd_event((byte)vk, 0, 0, UIntPtr.Zero); }
  public static void KeyUp(int vk) { keybd_event((byte)vk, 0, 0x0002, UIntPtr.Zero); }

  public static string ActiveWindow() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return "";
    var sb = new StringBuilder(1024);
    GetWindowText(h, sb, 1024);
    uint pid;
    GetWindowThreadProcessId(h, out pid);
    return h.ToInt64().ToString() + "\u001f" + pid.ToString() + "\u001f" + sb.ToString();
  }

  public static string[] ListWindows() {
    var list = new List<string>();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(1024);
      GetWindowText(h, sb, 1024);
      if (sb.Length == 0) return true;
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      list.Add(h.ToInt64().ToString() + "\u001f" + pid.ToString() + "\u001f" + sb.ToString());
      return true;
    }, IntPtr.Zero);
    return list.ToArray();
  }

  public static bool FocusWindow(string title) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(1024);
      GetWindowText(h, sb, 1024);
      if (sb.ToString().IndexOf(title, StringComparison.OrdinalIgnoreCase) >= 0) {
        found = h;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    if (found == IntPtr.Zero) return false;
    ShowWindow(found, 9);
    return SetForegroundWindow(found);
  }
}
`;

const VK: Record<string, number> = {
  CTRL: 0x11,
  CONTROL: 0x11,
  SHIFT: 0x10,
  ALT: 0x12,
  WIN: 0x5b,
  META: 0x5b,
  ENTER: 0x0d,
  RETURN: 0x0d,
  TAB: 0x09,
  ESC: 0x1b,
  ESCAPE: 0x1b,
  BACKSPACE: 0x08,
  DELETE: 0x2e,
  DEL: 0x2e,
  SPACE: 0x20,
  UP: 0x26,
  DOWN: 0x28,
  LEFT: 0x25,
  RIGHT: 0x27,
  HOME: 0x24,
  END: 0x23,
  PAGEUP: 0x21,
  PAGEDOWN: 0x22,
};

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function runPowerShell(script: string, timeoutMs = 20_000): Promise<string> {
  if (process.platform !== 'win32') {
    return Promise.reject(new Error('unsupported_platform'));
  }
  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', '-'],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (error?: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(stdout.trim());
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      finish(new Error('powershell_timeout'));
    }, timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => finish(error));
    child.on('close', (code) => {
      if (code === 0) finish();
      else finish(new Error(stderr.trim() || `powershell_exit_${code ?? 'unknown'}`));
    });
    child.stdin.write(`$ErrorActionPreference = 'Stop'\nAdd-Type -TypeDefinition @'\n${CS}\n'@\n[ASWin32]::Init()\n${script}\n`);
    child.stdin.end();
  });
}

export async function clickAt(
  x: number,
  y: number,
  button: 'left' | 'right' = 'left',
  count = 1,
): Promise<void> {
  const buttonCode = button === 'right' ? 2 : 1;
  await runPowerShell(`[ASWin32]::Click(${Math.round(x)}, ${Math.round(y)}, ${buttonCode}, ${Math.max(1, count)})`);
}

export async function scrollAt(x: number, y: number, delta: number): Promise<void> {
  await runPowerShell(`[ASWin32]::Scroll(${Math.round(x)}, ${Math.round(y)}, ${Math.round(delta)})`);
}

function resolveKey(value: string): number {
  const key = value.trim().toUpperCase();
  if (VK[key] !== undefined) return VK[key];
  if (key.length === 1) return key.charCodeAt(0);
  throw new Error(`unsupported_key: ${value}`);
}

export async function pressKeys(combo: string): Promise<void> {
  const parts = combo.split('+').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) throw new Error('empty_key_combo');
  const codes = parts.map(resolveKey);
  const down = codes.map((code) => `[ASWin32]::KeyDown(${code})`).join('\n');
  const up = [...codes].reverse().map((code) => `[ASWin32]::KeyUp(${code})`).join('\n');
  await runPowerShell(`${down}\n${up}`);
}

export interface WindowInfo {
  id: string;
  pid: number;
  title: string;
}

function parseWindowLine(line: string): WindowInfo | null {
  const [id, pid, ...title] = line.split('\u001f');
  if (!id || !pid) return null;
  return { id, pid: Number(pid), title: title.join('\u001f') };
}

export async function listWindows(): Promise<WindowInfo[]> {
  const output = await runPowerShell('[ASWin32]::ListWindows() | ForEach-Object { $_.ToString() }');
  return output.split(/\r?\n/).map(parseWindowLine).filter((item): item is WindowInfo => Boolean(item));
}

export async function activeWindow(): Promise<WindowInfo | null> {
  const output = await runPowerShell('[ASWin32]::ActiveWindow()');
  return parseWindowLine(output);
}

export async function focusWindow(title: string): Promise<boolean> {
  const output = await runPowerShell(`[ASWin32]::FocusWindow(${psQuote(title)})`);
  return output.trim().toLowerCase() === 'true';
}

export async function userIdleMs(): Promise<number> {
  const output = await runPowerShell('[ASWin32]::UserIdleMs()');
  const value = Number(output.trim());
  return Number.isFinite(value) ? value : 0;
}

/** Reason the foreground window must not be automated, or '' when it is safe. */
export async function sensitiveWindow(): Promise<string> {
  const output = await runPowerShell('[ASWin32]::SensitiveWindow()');
  return output.trim();
}
