import {
  AUTOMATION_ACTION_LABEL_KEYS,
  BUILTIN_TOOL_NAME,
  LOCAL_TOOL_NAME,
} from './constants';
import { extractTodoView, parseMaybeJson } from './toolModel';

export type ToolVisualKey =
  | 'browser'
  | 'webFetch'
  | 'webRead'
  | 'textContains'
  | 'shell'
  | 'desktop'
  | 'document'
  | 'skillLibrary'
  | 'skillManage'
  | 'todo'
  | 'automation'
  | 'toolLibrary'
  | 'project'
  | 'projectComment'
  | 'worker'
  | 'sendMessage'
  | 'thread'
  | 'progress'
  | 'time'
  | 'wait'
  | 'readResult'
  | 'mcp'
  | 'media'
  | 'audio'
  | 'job'
  | 'approval'
  | 'clarification'
  | 'subagent'
  | 'error'
  | 'tool';

export type ToolMessageFormatter = (
  id: string,
  values?: Record<string, string | number>,
) => string;

export interface ToolIdentity {
  toolName?: unknown;
  toolRef?: unknown;
  name?: unknown;
  displayName?: unknown;
  displayNameEn?: unknown;
  displayNameCn?: unknown;
  title?: unknown;
  channel?: unknown;
}

export interface ToolPresentation {
  toolName: string;
  visual: ToolVisualKey;
  summary: string;
  target: string;
  details: string[];
}

const TOOL_VISUAL_BY_NAME: Record<string, ToolVisualKey> = {
  [BUILTIN_TOOL_NAME.LOCAL]: 'tool',
  [BUILTIN_TOOL_NAME.WEB_FETCH]: 'webFetch',
  [BUILTIN_TOOL_NAME.TODO_WRITE]: 'todo',
  [BUILTIN_TOOL_NAME.WEB_READ]: 'webRead',
  [BUILTIN_TOOL_NAME.BROWSER]: 'browser',
  [BUILTIN_TOOL_NAME.DOC_WRITE]: 'document',
  [BUILTIN_TOOL_NAME.ASK_CLARIFICATION]: 'clarification',
  [BUILTIN_TOOL_NAME.SKILL_LIBRARY]: 'skillLibrary',
  [BUILTIN_TOOL_NAME.SKILL_MANAGE]: 'skillManage',
  [BUILTIN_TOOL_NAME.WAIT]: 'wait',
  [BUILTIN_TOOL_NAME.TEXT_CONTAINS]: 'textContains',
  [BUILTIN_TOOL_NAME.FINISH]: 'tool',
  [BUILTIN_TOOL_NAME.CURRENT_TIME]: 'time',
  [BUILTIN_TOOL_NAME.READ_TOOL_RESULT]: 'readResult',
  [BUILTIN_TOOL_NAME.DOC_READ]: 'document',
  [BUILTIN_TOOL_NAME.PROGRESS]: 'progress',
  [BUILTIN_TOOL_NAME.DISPATCH_WORKER]: 'worker',
  [BUILTIN_TOOL_NAME.SEND_MESSAGE]: 'sendMessage',
  [BUILTIN_TOOL_NAME.RECALL_EVENT]: 'thread',
  [BUILTIN_TOOL_NAME.SUBSCRIBE_THREAD]: 'thread',
  [BUILTIN_TOOL_NAME.CLOSE_THREAD]: 'thread',
  [BUILTIN_TOOL_NAME.WORKER_CAPABILITY]: 'worker',
  [BUILTIN_TOOL_NAME.PROJECT_QUERY]: 'project',
  [BUILTIN_TOOL_NAME.PROJECT_MUTATE]: 'project',
  [BUILTIN_TOOL_NAME.PROJECT_AVATAR]: 'project',
  [BUILTIN_TOOL_NAME.PROJECT_COMMENT]: 'projectComment',
  [BUILTIN_TOOL_NAME.AUTOMATION]: 'automation',
  [BUILTIN_TOOL_NAME.TOOL_LIBRARY]: 'toolLibrary',
  [LOCAL_TOOL_NAME.SHELL]: 'shell',
  [LOCAL_TOOL_NAME.SHELL_BACKGROUND]: 'shell',
  [LOCAL_TOOL_NAME.COMPUTER]: 'desktop',
  [LOCAL_TOOL_NAME.VIDEO_GENERATE]: 'media',
  [LOCAL_TOOL_NAME.VIDEO_EDIT]: 'media',
  [LOCAL_TOOL_NAME.TTS]: 'audio',
  [LOCAL_TOOL_NAME.JOB]: 'job',
};

const BROWSER_ACTION_LABEL_KEYS: Record<string, string> = {
  navigate: 'chat.toolSummary.browser.navigate',
  click: 'chat.toolSummary.browser.click',
  clickat: 'chat.toolSummary.browser.clickAt',
  hover: 'chat.toolSummary.browser.hover',
  type: 'chat.toolSummary.browser.type',
  key: 'chat.toolSummary.browser.key',
  scroll: 'chat.toolSummary.browser.scroll',
  select: 'chat.toolSummary.browser.select',
  upload: 'chat.toolSummary.browser.upload',
  getcontent: 'chat.toolSummary.browser.getContent',
  screenshot: 'chat.toolSummary.browser.screenshot',
  executejs: 'chat.toolSummary.browser.executeJs',
  readinput: 'chat.toolSummary.browser.readInput',
  closedialogs: 'chat.toolSummary.browser.closeDialogs',
  locate: 'chat.toolSummary.browser.locate',
  locatepoint: 'chat.toolSummary.browser.locate',
  verify: 'chat.toolSummary.browser.verify',
};

const DESKTOP_ACTION_LABEL_KEYS: Record<string, string> = {
  screenshot: 'chat.toolSummary.desktop.screenshot',
  observe: 'chat.toolSummary.desktop.observe',
  click: 'chat.toolSummary.desktop.click',
  scroll: 'chat.toolSummary.desktop.scroll',
  type: 'chat.toolSummary.desktop.type',
  key: 'chat.toolSummary.desktop.key',
  launchapp: 'chat.toolSummary.desktop.launchApp',
  focuswindow: 'chat.toolSummary.desktop.focusWindow',
  listwindows: 'chat.toolSummary.desktop.listWindows',
  activewindow: 'chat.toolSummary.desktop.activeWindow',
};

const DOCUMENT_ACTION_LABEL_KEYS: Record<string, string> = {
  create: 'chat.toolSummary.document.create',
  append: 'chat.toolSummary.document.append',
  patch: 'chat.toolSummary.document.patch',
  update: 'chat.toolSummary.document.patch',
  get: 'chat.toolSummary.document.get',
  read: 'chat.toolSummary.document.get',
  list: 'chat.toolSummary.document.list',
  error: 'chat.toolSummary.document.error',
};

const SKILL_ACTION_LABEL_KEYS: Record<string, string> = {
  list: 'chat.toolSummary.skill.list',
  search: 'chat.toolSummary.skill.list',
  find: 'chat.toolSummary.skill.list',
  get: 'chat.toolSummary.skill.get',
  read: 'chat.toolSummary.skill.get',
  preview: 'chat.toolSummary.skill.get',
  create: 'chat.toolSummary.skill.create',
  append: 'chat.toolSummary.skill.update',
  update: 'chat.toolSummary.skill.update',
};

const TOOL_LIBRARY_ACTION_LABEL_KEYS: Record<string, string> = {
  groups: 'chat.toolLibrary.action.groups',
  list: 'chat.toolLibrary.action.list',
  search: 'chat.toolLibrary.action.search',
  load: 'chat.toolLibrary.action.load',
  loaded: 'chat.toolLibrary.action.loaded',
  unload: 'chat.toolLibrary.action.unload',
};

const TARGET_TEXT_MAX = 140;

function asRecord(value: unknown): Record<string, any> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : null;
}

function parseRecord(value: unknown): Record<string, any> | null {
  return asRecord(parseMaybeJson(value));
}

function textValue(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const text = textValue(value);
    if (text) return text;
  }
  return '';
}

function numberValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function booleanValue(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

function clip(value: string, max = TARGET_TEXT_MAX): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, max - 1)}…`;
}

function joinUnique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function normalizeAction(value: string): string {
  return value.toLowerCase().replace(/[\s_-]+/g, '');
}

function hostFromUrl(url: string): string {
  if (!url) return '';
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

function localizedToolValue(
  content: Record<string, any>,
  toolName: string,
): string {
  return firstText(
    content.name,
    content.displayNameEn,
    content.displayName,
    content.displayNameCn,
    content.title,
    toolName,
  );
}

export function resolveToolVisualKey(
  identity: ToolIdentity | null | undefined,
  fallback: ToolVisualKey = 'tool',
): ToolVisualKey {
  if (!identity) return fallback;
  const toolName = firstText(identity.toolName, identity.name).toLowerCase();
  const toolRef = textValue(identity.toolRef).toLowerCase();
  if (toolName) {
    const direct = TOOL_VISUAL_BY_NAME[toolName];
    if (direct) return direct;
  }
  if (toolRef) {
    const refDirect = TOOL_VISUAL_BY_NAME[toolRef];
    if (refDirect) return refDirect;
    const refTail = toolRef.split(/[:/]/).filter(Boolean).pop() || '';
    if (refTail) {
      const tailDirect = TOOL_VISUAL_BY_NAME[refTail];
      if (tailDirect) return tailDirect;
    }
  }
  const probe = [
    toolName,
    toolRef,
    textValue(identity.displayNameEn),
    textValue(identity.displayName),
    textValue(identity.displayNameCn),
    textValue(identity.title),
    textValue(identity.channel),
  ]
    .join(' ')
    .toLowerCase();
  if (/\blocal_shell|\bcli_|shell|terminal/.test(probe)) return 'shell';
  if (/\blocal_computer|computer|desktop/.test(probe)) return 'desktop';
  if (/\bbuiltin_5\b|browser|chrome/.test(probe)) return 'browser';
  if (/\bbuiltin_2\b|web\s*fetch|fetch/.test(probe)) return 'webFetch';
  if (/\bbuiltin_4\b|web\s*read|read\s*page/.test(probe)) return 'webRead';
  if (/\bbuiltin_11\b|text\s*contains/.test(probe)) return 'textContains';
  if (/\bbuiltin_6\b|\bbuiltin_15\b|document|\bdoc[_\s-]/.test(probe)) {
    return 'document';
  }
  if (/\bbuiltin_8\b|skill\s*library/.test(probe)) return 'skillLibrary';
  if (/\bbuiltin_9\b|skill\s*manage/.test(probe)) return 'skillManage';
  if (/\bbuiltin_3\b|todo/.test(probe)) return 'todo';
  if (/\bbuiltin_27\b|automation/.test(probe)) return 'automation';
  if (/\bbuiltin_28\b|tool\s*library/.test(probe)) return 'toolLibrary';
  if (/\bbuiltin_13\b|current\s*time/.test(probe)) return 'time';
  if (/\bbuiltin_10\b|\bwait\b/.test(probe)) return 'wait';
  if (/\bbuiltin_14\b|read\s*tool\s*result/.test(probe)) return 'readResult';
  if (/\bbuiltin_16\b|progress/.test(probe)) return 'progress';
  if (/\bbuiltin_17\b|\bbuiltin_22\b|worker/.test(probe)) return 'worker';
  if (/\bbuiltin_18\b|send\s*message/.test(probe)) return 'sendMessage';
  if (/\bbuiltin_19\b|\bbuiltin_20\b|\bbuiltin_21\b|thread/.test(probe)) {
    return 'thread';
  }
  if (/\bbuiltin_23\b|\bbuiltin_24\b|\bbuiltin_25\b|project/.test(probe)) {
    return 'project';
  }
  if (/\bbuiltin_26\b|project\s*comment/.test(probe)) {
    return 'projectComment';
  }
  if (/\bmcp_|\bmcp:|^mcp\b/.test(probe)) return 'mcp';
  if (/video/.test(probe)) return 'media';
  if (/tts|audio|speech/.test(probe)) return 'audio';
  if (/\blocal_job\b|\bjob\b/.test(probe)) return 'job';
  return fallback;
}

export function toolVisualKeyFromContent(
  content: Record<string, any> | null | undefined,
  fallback: ToolVisualKey = 'tool',
): ToolVisualKey {
  return resolveToolVisualKey(
    content
      ? {
          ...content,
          toolName: content.toolName,
          toolRef: content.toolRef,
          name: content.name,
          displayName: content.displayName,
          displayNameEn: content.displayNameEn,
          displayNameCn: content.displayNameCn,
          title: content.title,
          channel: content.channel,
        }
      : null,
    fallback,
  );
}

export function toolDurationMs(
  content: Record<string, any> | null | undefined,
): number | null {
  if (!content) return null;
  const meta = parseRecord(content.meta) ?? asRecord(content.meta) ?? {};
  return (
    numberValue(meta.durationMs) ?? numberValue(content.durationMs) ?? null
  );
}

function pushMetric(details: string[], value: string) {
  if (value) details.push(value);
}

function commonMetrics(
  content: Record<string, any>,
  meta: Record<string, any>,
  t: ToolMessageFormatter,
  skip: Set<string> = new Set(),
): string[] {
  const details: string[] = [];
  if (!skip.has('statusCode')) {
    const statusCode = numberValue(meta.statusCode);
    if (statusCode != null) {
      details.push(t('chat.toolMetric.httpStatus', { code: statusCode }));
    }
  }
  if (!skip.has('exitCode')) {
    const exitCode = numberValue(meta.exitCode);
    if (exitCode != null) {
      details.push(t('chat.toolMetric.exitCode', { code: exitCode }));
    }
  }
  if (!skip.has('chars')) {
    const chars = numberValue(meta.chars);
    if (chars != null && chars > 0) {
      details.push(t('chat.toolMetric.chars', { count: chars }));
    }
  }
  if (!skip.has('truncated') && booleanValue(meta.truncated)) {
    details.push(t('chat.toolMetric.truncated'));
  }
  const resultType = textValue(meta.resultType);
  if (!skip.has('resultType') && resultType) {
    details.push(t('chat.toolMetric.resultType', { value: resultType }));
  }
  const method = textValue(meta.method);
  if (!skip.has('method') && method) {
    details.push(t('chat.toolMetric.method', { value: method }));
  }
  const warning = firstText(meta.warning, content.errorMessage);
  if (!skip.has('warning') && warning) {
    details.push(t('chat.toolMetric.warning', { value: clip(warning, 100) }));
  }
  return details;
}

function buildBrowser(
  content: Record<string, any>,
  meta: Record<string, any>,
  args: Record<string, any>,
  artifact: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const data = asRecord(artifact.data) ?? {};
  const action = firstText(meta.action, args.action, artifact.action);
  const normalized = normalizeAction(action);
  const url = firstText(args.url, meta.url, data.url, artifact.url);
  const host = firstText(meta.host, hostFromUrl(url));
  const title = firstText(meta.title, data.title, artifact.title);
  const selector = firstText(meta.selector, args.selector);
  const inputText = firstText(meta.text, args.text);
  const key = firstText(meta.key, args.key);
  const direction = firstText(meta.direction, args.direction);
  const fileName = firstText(meta.fileName, args.fileName);
  const mode = firstText(meta.mode, args.mode);
  const code = firstText(meta.code, args.code);
  const x = numberValue(meta.x) ?? numberValue(args.x);
  const y = numberValue(meta.y) ?? numberValue(args.y);
  const coordinate =
    x != null && y != null ? `${Math.round(x)}, ${Math.round(y)}` : '';
  const actionKey = BROWSER_ACTION_LABEL_KEYS[normalized];
  const summary =
    actionKey || action
      ? actionKey
        ? t(actionKey)
        : t('chat.toolSummary.browser.action', { action })
      : t('chat.toolSummary.browser.general');
  let target = '';
  if (normalized === 'navigate') {
    target = firstText(url, host, title);
  } else if (normalized === 'getcontent') {
    target = firstText(title, host, url, mode);
  } else if (
    normalized === 'click' ||
    normalized === 'clickat' ||
    normalized === 'hover' ||
    normalized === 'type' ||
    normalized === 'readinput'
  ) {
    target = firstText(
      selector,
      inputText,
      normalized === 'clickat' ? coordinate : '',
      title,
      host,
    );
  } else if (normalized === 'key') {
    target = key;
  } else if (normalized === 'scroll') {
    target = firstText(direction, selector, title);
  } else if (normalized === 'executejs') {
    target = code;
  } else if (normalized === 'upload') {
    target = fileName || selector;
  } else if (normalized === 'select') {
    target = firstText(args.value, args.label, selector);
  } else {
    target = firstText(selector, title, host, url, coordinate);
  }
  if (!target) target = firstText(title, host, url);
  const details = commonMetrics(content, meta, t);
  if (host && target !== host && !target.includes(host)) {
    pushMetric(details, host);
  }
  if (title && target !== title && !target.includes(title)) {
    pushMetric(details, t('chat.toolMetric.title', { title: clip(title, 80) }));
  }
  return { summary, target: clip(target), details: joinUnique(details) };
}

function buildWeb(
  toolName: string,
  meta: Record<string, any>,
  args: Record<string, any>,
  artifact: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const data = asRecord(artifact.data) ?? {};
  const url = firstText(meta.url, args.url, data.url, artifact.url);
  const host = firstText(meta.host, hostFromUrl(url));
  const title = firstText(meta.title, data.title, artifact.title);
  const query = firstText(meta.query, args.query);
  const isSearch = Boolean(query);
  const summary = isSearch
    ? t('chat.toolSummary.web.search')
    : toolName === BUILTIN_TOOL_NAME.WEB_READ
      ? t('chat.toolSummary.web.read')
      : t('chat.toolSummary.web.fetch');
  const target = clip(firstText(query, url, host, title));
  const details = commonMetrics({}, meta, t);
  if (target && !target.includes(title) && title) {
    pushMetric(details, t('chat.toolMetric.title', { title: clip(title, 80) }));
  }
  return { summary, target, details: joinUnique(details) };
}

function shellCommand(
  meta: Record<string, any>,
  args: Record<string, any>,
  artifact: Record<string, any>,
): string {
  const argv = Array.isArray(args.argv)
    ? args.argv.map(textValue).filter(Boolean)
    : [];
  return firstText(
    meta.command,
    argv.join(' '),
    args.command,
    args.cmd,
    artifact.command,
  );
}

function buildShell(
  toolName: string,
  meta: Record<string, any>,
  args: Record<string, any>,
  artifact: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const command = shellCommand(meta, args, artifact);
  const summary =
    toolName === LOCAL_TOOL_NAME.SHELL_BACKGROUND
      ? t('chat.toolSummary.shell.background')
      : t('chat.toolSummary.shell.run');
  const cwd = firstText(meta.cwd, args.cwd);
  const nestedResult = parseRecord(artifact.resultJson);
  const result = { ...(nestedResult ?? artifact), ...meta };
  const stdout = textValue(result.stdout);
  const stderr = textValue(result.stderr);
  const outputFirstLine = firstText(stderr, stdout).split(/\r?\n/)[0]?.trim();
  const details = commonMetrics({}, result, t);
  if (cwd) {
    pushMetric(details, t('chat.toolMetric.cwd', { path: clip(cwd, 80) }));
  }
  const firstLine = firstText(meta.firstLine, outputFirstLine);
  if (firstLine) {
    pushMetric(details, clip(firstLine, 100));
  }
  return {
    summary,
    target: clip(command || cwd),
    details: joinUnique(details),
  };
}

function buildDesktop(
  meta: Record<string, any>,
  args: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const action = firstText(meta.action, args.action);
  const normalized = normalizeAction(action);
  const actionKey = DESKTOP_ACTION_LABEL_KEYS[normalized];
  const summary = actionKey
    ? t(actionKey)
    : action
      ? t('chat.toolSummary.desktop.action', { action })
      : t('chat.toolSummary.desktop.general');
  const app = firstText(meta.app, args.app);
  const windowTitle = firstText(meta.windowTitle, args.title);
  const inputText = firstText(meta.text, args.text);
  const keys = firstText(meta.keys, args.keys);
  const x = numberValue(meta.x) ?? numberValue(args.x);
  const y = numberValue(meta.y) ?? numberValue(args.y);
  const coordinate =
    x != null && y != null ? `${Math.round(x)}, ${Math.round(y)}` : '';
  let target = '';
  if (normalized === 'launchapp') target = app;
  else if (normalized === 'focuswindow') target = firstText(windowTitle, app);
  else if (normalized === 'type') target = inputText;
  else if (normalized === 'key') target = keys;
  else if (normalized === 'click' || normalized === 'scroll') {
    target = firstText(coordinate, windowTitle, app);
  } else target = firstText(windowTitle, app);
  const details = commonMetrics({}, meta, t);
  if (app && target !== app) pushMetric(details, app);
  if (windowTitle && target !== windowTitle) {
    pushMetric(
      details,
      t('chat.toolMetric.title', { title: clip(windowTitle, 80) }),
    );
  }
  return { summary, target: clip(target), details: joinUnique(details) };
}

function buildDocument(
  meta: Record<string, any>,
  args: Record<string, any>,
  artifact: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const action = firstText(meta.action, args.action, artifact.action);
  const normalized = action.toLowerCase();
  const actionKey = DOCUMENT_ACTION_LABEL_KEYS[normalized];
  const summary = actionKey
    ? t(actionKey)
    : t('chat.toolSummary.document.general');
  const title = firstText(meta.title, artifact.title, args.title, args.name);
  const documentId =
    numberValue(meta.documentId) ??
    numberValue(artifact.documentId) ??
    numberValue(args.documentId);
  const target = firstText(title, documentId != null ? `#${documentId}` : '');
  const details = commonMetrics({}, meta, t);
  const version = numberValue(meta.version);
  if (version != null) {
    pushMetric(details, t('chat.toolMetric.version', { version }));
  }
  const totalLines = numberValue(meta.totalLines);
  if (totalLines != null) {
    pushMetric(details, t('chat.toolMetric.lines', { count: totalLines }));
  }
  return { summary, target: clip(target), details: joinUnique(details) };
}

function buildSkill(
  meta: Record<string, any>,
  args: Record<string, any>,
  artifact: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const action = firstText(meta.action, args.action, artifact.action);
  const normalized = action.toLowerCase();
  const actionKey =
    SKILL_ACTION_LABEL_KEYS[normalized] || 'chat.toolSummary.skill.general';
  const names = Array.isArray(meta.names)
    ? meta.names.map(textValue).filter(Boolean)
    : [];
  const target = clip(
    firstText(meta.name, args.name, names.join(', '), args.query),
  );
  const details: string[] = [];
  const total = numberValue(meta.total);
  if (total != null) {
    pushMetric(details, t('chat.toolMetric.items', { count: total }));
  }
  return {
    summary: t(actionKey),
    target,
    details: joinUnique(details),
  };
}

function buildTodo(
  content: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const view = extractTodoView(content);
  return {
    summary: t('chat.toolSummary.todo.update'),
    target: view
      ? t('chat.todo.progress', { done: view.done, total: view.total })
      : '',
    details: [],
  };
}

function buildAutomation(
  meta: Record<string, any>,
  args: Record<string, any>,
  artifact: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const action = firstText(
    meta.action,
    args.action,
    artifact.action,
  ).toUpperCase();
  const actionLabelKey = action ? AUTOMATION_ACTION_LABEL_KEYS[action] : '';
  const automation = asRecord(artifact.automation) ?? {};
  const name = firstText(
    args.name,
    automation.name,
    args.automationId,
    artifact.automationId,
  );
  const actionLabel = actionLabelKey ? t(actionLabelKey) : '';
  return {
    summary: t('chat.toolSummary.automation.general'),
    target: clip([actionLabel, name].filter(Boolean).join(' · ')),
    details: [],
  };
}

function buildToolLibrary(
  meta: Record<string, any>,
  args: Record<string, any>,
  artifact: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const action = firstText(meta.action, args.action, artifact.action);
  const normalized = action.toLowerCase();
  const actionKey = TOOL_LIBRARY_ACTION_LABEL_KEYS[normalized];
  const query = firstText(meta.query, args.query);
  const group = firstText(meta.group, args.group);
  const actionLabel = actionKey ? t(actionKey) : '';
  const target = clip([actionLabel, query, group].filter(Boolean).join(' · '));
  const details: string[] = [];
  const total = numberValue(meta.total);
  if (total != null) {
    pushMetric(details, t('chat.toolMetric.items', { count: total }));
  }
  const loaded = numberValue(meta.loaded);
  if (loaded != null) {
    pushMetric(details, t('chat.toolMetric.loadedItems', { count: loaded }));
  }
  const removed = numberValue(meta.removed);
  if (removed != null) {
    pushMetric(details, t('chat.toolMetric.removedItems', { count: removed }));
  }
  return {
    summary: t('chat.toolSummary.toolLibrary.general'),
    target,
    details: joinUnique(details),
  };
}

function buildProgress(
  content: Record<string, any>,
  meta: Record<string, any>,
  args: Record<string, any>,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const summaryText = firstText(
    meta.summary,
    args.summary,
    content.text,
    args.nextAction,
  );
  const nextAction = firstText(meta.nextAction, args.nextAction, args.summary);
  const details: string[] = [];
  const percent = numberValue(meta.percent) ?? numberValue(args.percent);
  if (percent != null) {
    pushMetric(
      details,
      t('chat.toolMetric.percent', { percent: Math.round(percent) }),
    );
  }
  return {
    summary: t('chat.toolSummary.progress.general'),
    target: clip(firstText(summaryText, nextAction)),
    details: joinUnique(details),
  };
}

function buildMcp(
  content: Record<string, any>,
  meta: Record<string, any>,
  toolName: string,
  t: ToolMessageFormatter,
): Pick<ToolPresentation, 'summary' | 'target' | 'details'> {
  const server = firstText(meta.server, content.server);
  const toolLabel = localizedToolValue(content, toolName);
  const target = clip(
    [server, toolLabel && toolLabel !== toolName ? toolLabel : '']
      .filter(Boolean)
      .join(' / ') || toolName,
  );
  return {
    summary: t('chat.toolSummary.mcp.call'),
    target,
    details: [],
  };
}

function firstScalarArg(args: Record<string, any>): string {
  const keys = [
    'query',
    'url',
    'path',
    'command',
    'cmd',
    'prompt',
    'title',
    'name',
    'text',
    'goal',
    'message',
    'target',
    'worker',
    'threadId',
    'eventId',
    'projectId',
    'needle',
    'app',
    'selector',
    'id',
  ];
  for (const key of keys) {
    const value = textValue(args[key]);
    if (value) return value;
  }
  return '';
}

export function buildToolPresentation(
  contentInput: Record<string, any> | null | undefined,
  t: ToolMessageFormatter,
): ToolPresentation {
  const content = contentInput ?? {};
  const meta = parseRecord(content.meta) ?? asRecord(content.meta) ?? {};
  const args = parseRecord(content.args) ?? asRecord(content.args) ?? {};
  const artifact =
    parseRecord(content.artifact) ?? asRecord(content.artifact) ?? {};
  const toolName = firstText(content.toolName, content.toolRef);
  const visual = toolVisualKeyFromContent(content);
  const normalizedTool = toolName.toLowerCase();

  let result: Pick<ToolPresentation, 'summary' | 'target' | 'details'>;

  if (visual === 'browser' && normalizedTool !== 'browser_error') {
    result = buildBrowser(content, meta, args, artifact, t);
  } else if (visual === 'webFetch' || visual === 'webRead') {
    result = buildWeb(normalizedTool, meta, args, artifact, t);
  } else if (visual === 'shell') {
    result = buildShell(normalizedTool, meta, args, artifact, t);
  } else if (visual === 'desktop') {
    result = buildDesktop(meta, args, t);
  } else if (visual === 'document') {
    result = buildDocument(meta, args, artifact, t);
  } else if (visual === 'skillLibrary' || visual === 'skillManage') {
    result = buildSkill(meta, args, artifact, t);
  } else if (visual === 'todo') {
    result = buildTodo(content, t);
  } else if (visual === 'automation') {
    result = buildAutomation(meta, args, artifact, t);
  } else if (visual === 'toolLibrary') {
    result = buildToolLibrary(meta, args, artifact, t);
  } else if (visual === 'progress') {
    result = buildProgress(content, meta, args, t);
  } else if (visual === 'time') {
    const timezone = firstText(meta.timezone, artifact.timezone);
    result = {
      summary: t('chat.toolSummary.time.current'),
      target: clip(
        firstText(meta.time, artifact.time, asRecord(artifact.data)?.time),
      ),
      details: joinUnique([
        timezone ? t('chat.toolMetric.timezone', { timezone }) : '',
        firstText(meta.weekday, artifact.weekday),
      ]),
    };
  } else if (visual === 'readResult') {
    const totalChars = numberValue(meta.totalChars);
    const offset = numberValue(meta.offset);
    result = {
      summary: t('chat.toolSummary.readResult'),
      target: clip(
        firstText(
          meta.toolName,
          artifact.toolName,
          meta.callId,
          artifact.callId,
          args.callId,
        ),
      ),
      details: joinUnique([
        totalChars != null && totalChars > 0
          ? t('chat.toolMetric.chars', { count: totalChars })
          : '',
        offset != null ? t('chat.toolMetric.offset', { offset }) : '',
        booleanValue(meta.truncated) ? t('chat.toolMetric.truncated') : '',
      ]),
    };
  } else if (visual === 'textContains') {
    const needle = firstText(meta.needle, args.needle);
    const hit = booleanValue(meta.hit) ?? booleanValue(artifact.contains);
    const haystackChars = numberValue(meta.haystackChars);
    result = {
      summary: t('chat.toolSummary.textContains'),
      target: clip(needle),
      details: joinUnique([
        hit === true
          ? t('chat.toolMetric.hit')
          : hit === false
            ? t('chat.toolMetric.miss')
            : '',
        haystackChars != null
          ? t('chat.toolMetric.chars', { count: haystackChars })
          : '',
      ]),
    };
  } else if (visual === 'worker') {
    const isDispatch = normalizedTool === BUILTIN_TOOL_NAME.DISPATCH_WORKER;
    result = {
      summary: isDispatch
        ? t('chat.toolSummary.worker.dispatch')
        : t('chat.toolSummary.worker.capability'),
      target: clip(
        firstText(
          args.worker,
          args.workerId,
          args.agent,
          args.agentName,
          args.agentId,
          args.title,
          args.name,
          args.goal,
          args.prompt,
          meta.name,
        ),
      ),
      details: joinUnique([
        firstText(args.mode, meta.mode) &&
          t('chat.toolMetric.mode', {
            mode: firstText(args.mode, meta.mode),
          }),
      ]),
    };
  } else if (visual === 'sendMessage') {
    result = {
      summary: t('chat.toolSummary.message.send'),
      target: clip(
        firstText(
          args.target,
          args.targetUser,
          args.targetUserId,
          args.conversationId,
          args.threadId,
          args.title,
          args.name,
          args.message,
          meta.title,
        ),
      ),
      details: [],
    };
  } else if (visual === 'thread') {
    const isRecall = normalizedTool === BUILTIN_TOOL_NAME.RECALL_EVENT;
    const isClose = normalizedTool === BUILTIN_TOOL_NAME.CLOSE_THREAD;
    result = {
      summary: isRecall
        ? t('chat.toolSummary.message.recall')
        : isClose
          ? t('chat.toolSummary.message.close')
          : t('chat.toolSummary.message.subscribe'),
      target: clip(
        firstText(
          args.threadId,
          args.eventId,
          args.callId,
          args.title,
          args.reason,
          args.name,
          args.id,
        ),
      ),
      details: [],
    };
  } else if (visual === 'project' || visual === 'projectComment') {
    const projectSummaryKey =
      visual === 'projectComment'
        ? 'chat.toolSummary.project.comment'
        : normalizedTool === BUILTIN_TOOL_NAME.PROJECT_QUERY
          ? 'chat.toolSummary.project.query'
          : normalizedTool === BUILTIN_TOOL_NAME.PROJECT_AVATAR
            ? 'chat.toolSummary.project.avatar'
            : 'chat.toolSummary.project.mutate';
    const action = firstText(args.action, args.operation, meta.action);
    result = {
      summary: t(projectSummaryKey),
      target: clip(
        firstText(
          args.projectName,
          args.projectId,
          args.projectTitle,
          args.name,
          args.title,
          args.id,
        ),
      ),
      details: joinUnique([
        action ? t('chat.toolMetric.actionValue', { action }) : '',
      ]),
    };
  } else if (visual === 'mcp') {
    result = buildMcp(content, meta, toolName, t);
  } else if (visual === 'clarification') {
    result = {
      summary: t('chat.toolSummary.clarification.request'),
      target: clip(
        firstText(
          meta.title,
          args.title,
          content.title,
          content.description,
          artifact.title,
        ),
      ),
      details: [],
    };
  } else if (visual === 'error') {
    result = {
      summary: t('chat.toolSummary.error'),
      target: clip(firstText(content.errorMessage, meta.error, content.text)),
      details: [],
    };
  } else if (visual === 'job') {
    const action = firstText(meta.action, args.action);
    const jobId = firstText(args.jobId, meta.jobId, content.jobId);
    result = {
      summary: t('chat.toolSummary.job.general'),
      target: clip([action, jobId].filter(Boolean).join(' · ')),
      details: [],
    };
  } else {
    const action = firstText(meta.action, args.action, artifact.action);
    const summary = action
      ? t('chat.toolSummary.generic.action', { action })
      : t('chat.toolSummary.generic.run');
    const target = clip(
      firstText(
        firstScalarArg(args),
        meta.summary,
        meta.title,
        firstScalarArg(meta),
        artifact.summary,
        artifact.title,
        content.text,
      ),
    );
    const details = commonMetrics(content, meta, t);
    const firstLine = firstText(meta.firstLine);
    if (firstLine) pushMetric(details, clip(firstLine, 100));
    result = {
      summary,
      target,
      details: joinUnique(details),
    };
  }

  return {
    toolName,
    visual,
    summary: result.summary,
    target: result.target,
    details: result.details,
  };
}
