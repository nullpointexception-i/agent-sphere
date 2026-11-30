import { readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { shell } from 'electron';
import { normalizeApp } from '../tools/apps';

export interface InstalledApplication {
  id: string;
  name: string;
  path: string;
  executable: string;
  platform: NodeJS.Platform;
}

const MAX_APPS = 500;

/** List launchable applications on this machine; best effort, platform-specific. */
export async function listInstalledApplications(): Promise<InstalledApplication[]> {
  try {
    const rows = process.platform === 'win32'
      ? await listWindowsApps()
      : process.platform === 'darwin'
        ? await listMacApps()
        : await listLinuxApps();
    const seen = new Set<string>();
    return rows
      .filter((item) => {
        const key = normalizeApp(item.executable || item.path || item.name);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, MAX_APPS);
  } catch {
    return [];
  }
}

async function listWindowsApps(): Promise<InstalledApplication[]> {
  const roots = [
    process.env.ProgramData
      ? path.join(process.env.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs')
      : '',
    process.env.APPDATA
      ? path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs')
      : '',
  ].filter(Boolean);
  const files = await collectFiles(roots, (name) => name.toLowerCase().endsWith('.lnk'));
  const rows: InstalledApplication[] = [];
  for (const file of files) {
    let target = file;
    try {
      target = shell.readShortcutLink(file).target || file;
    } catch {
      // A broken shortcut is still shown; launching it will report the real error.
    }
    const name = path.basename(file, path.extname(file));
    rows.push({
      id: target,
      name,
      path: target,
      executable: path.basename(target),
      platform: process.platform,
    });
  }
  return rows;
}

async function listMacApps(): Promise<InstalledApplication[]> {
  const roots = ['/Applications', path.join(os.homedir(), 'Applications')];
  const rows: InstalledApplication[] = [];
  for (const root of roots) {
    for (const entry of await safeReadDir(root)) {
      if (!entry.isDirectory() || !entry.name.endsWith('.app')) continue;
      const full = path.join(root, entry.name);
      rows.push({
        id: full,
        name: entry.name.slice(0, -4),
        path: full,
        executable: entry.name,
        platform: process.platform,
      });
    }
  }
  return rows;
}

async function listLinuxApps(): Promise<InstalledApplication[]> {
  const roots = [
    '/usr/share/applications',
    '/usr/local/share/applications',
    path.join(os.homedir(), '.local/share/applications'),
  ];
  const files = await collectFiles(roots, (name) => name.endsWith('.desktop'));
  const rows: InstalledApplication[] = [];
  for (const file of files) {
    try {
      const content = await readFile(file, 'utf8');
      const name = /^Name=(.+)$/m.exec(content)?.[1]?.trim();
      const exec = /^Exec=(.+)$/m.exec(content)?.[1]?.trim();
      if (!name || !exec) continue;
      const command = exec.replace(/%[a-zA-Z]/g, '').trim().split(/\s+/)[0];
      if (!command) continue;
      rows.push({
        id: file,
        name,
        path: command,
        executable: path.basename(command),
        platform: process.platform,
      });
    } catch {
      // Ignore unreadable desktop entries.
    }
  }
  return rows;
}

async function collectFiles(
  roots: string[],
  match: (name: string) => boolean,
): Promise<string[]> {
  const result: string[] = [];
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > 5) return;
    for (const entry of await safeReadDir(dir)) {
      if (result.length >= MAX_APPS * 2) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full, depth + 1);
      } else if (entry.isFile() && match(entry.name)) {
        result.push(full);
      }
    }
  };
  for (const root of roots) {
    await walk(root, 0);
  }
  return result;
}

async function safeReadDir(dir: string) {
  try {
    return await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}
