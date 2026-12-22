import dayjs from 'dayjs';
import type { TagTone } from '@/components/ui/TagPill';
import { SESSION_TYPE } from '@/constants/status';
import {
  AVATAR_TONE_COUNT,
  FILE_SIZE_UNIT,
  FILE_SIZE_UNITS,
  GROUP_AUTO_TITLE_ELLIPSIS,
  GROUP_AUTO_TITLE_MEMBER_LIMIT,
  GROUP_AUTO_TITLE_SEPARATOR,
  GROUP_TITLE_MAX_LENGTH,
  IM_MESSAGE_STATUS,
  IM_MESSAGE_TYPE,
  IM_SENDER_TYPE,
  SUPER_AGENT_ACTION,
  SUPER_AGENT_STATUS,
  WORK_ITEM_STATUS_FALLBACK_LABEL_KEY,
  WORK_ITEM_STATUS_LABEL_KEYS,
  WORK_ITEM_STATUS_TONES,
} from './constants';

export interface ImMessage {
  id?: number;
  conversationId?: number;
  seq?: number;
  senderType?: string;
  senderId?: number;
  senderName?: string;
  senderOwnerName?: string;
  ownAgent?: boolean;
  clientMsgId?: string;
  type?: string;
  content?: unknown;
  status?: string;
  createdAt?: string;
  canView?: boolean;
  canAnswer?: boolean;
  deniedReason?: string;
  [key: string]: unknown;
}

export interface ImParticipant {
  id?: number;
  conversationId?: number;
  participantType?: string;
  participantId?: number;
  role?: string;
  displayName?: string;
  username?: string;
  avatar?: string;
  muted?: boolean;
  autoAdded?: boolean;
  ownerUserId?: number;
  joinedAt?: string;
  [key: string]: unknown;
}

export interface ImConversationAgent {
  participantId?: number;
  displayName?: string;
  ownerUserId?: number;
  status?: string;
  source?: string;
  [key: string]: unknown;
}

export interface ImConversationSetting {
  conversationId: number;
  pinned?: boolean;
  muted?: boolean;
  hidden?: boolean;
  remark?: string;
  [key: string]: unknown;
}

export interface ImGateConfig {
  trigger?: string;
  allowMemberInvite?: boolean;
  clarificationStrict?: boolean;
  [key: string]: unknown;
}

export interface ImConversationSummary {
  id: number;
  type?: string;
  title?: string;
  remark?: string;
  purpose?: string;
  displayName?: string;
  avatar?: string;
  lastSeq?: number;
  unread?: number;
  pinned?: boolean;
  muted?: boolean;
  participantCount?: number;
  lastMessage?: ImMessage | null;
  lastMessageAt?: string;
  pinnedMessage?: ImMessage | null;
  selfConversation?: boolean;
  threadId?: number;
  myRole?: string;
  allowMemberInvite?: boolean;
  participants?: ImParticipant[];
  [key: string]: unknown;
}

export interface SuperAgentSummary {
  id: number;
  ownerUserId?: number;
  agentKey?: string;
  agentType?: string;
  deviceConnectionId?: number;
  name?: string;
  description?: string;
  publicVisible?: boolean;
  routerInstanceId?: number;
  workerInstanceId?: number;
  positionCode?: string;
  positionNameCn?: string;
  positionNameEn?: string;
  config?: string;
  status?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface ImConversationPage {
  pinned?: ImConversationSummary[];
  rows?: ImConversationSummary[];
  hasMore?: boolean;
  nextCursor?: string;
}

export interface ImMessagePage {
  rows?: ImMessage[];
  hasMore?: boolean;
  nextBeforeSeq?: number;
  nextAfterSeq?: number;
}

export interface InfiniteMessagesData {
  pages: ImMessagePage[];
  pageParams: unknown[];
}

export interface WorkspaceContact {
  id: number;
  username?: string;
  displayName?: string;
  englishName?: string;
  avatar?: string;
  status?: string;
  roles?: string[];
  [key: string]: unknown;
}

export interface MessageAttachment {
  fileName: string;
  fileKey?: string;
  url?: string;
  contentType?: string;
  sizeBytes?: number;
}

export interface ImStreamEventPayload {
  type: string;
  conversationId?: number;
  messageId?: number;
  seq?: number;
  unread?: number;
  previewText?: string;
  createdAt?: string;
  [key: string]: unknown;
}

function asNonEmptyString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function normalizeConversationId(
  raw: string | number | null | undefined,
): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return value;
}

export function conversationTitle(
  conversation?: ImConversationSummary | null,
): string {
  if (!conversation) return '';
  return (
    asNonEmptyString(conversation.remark) ||
    asNonEmptyString(conversation.displayName) ||
    asNonEmptyString(conversation.title)
  );
}

export function mergeConversationPages(
  pages?: ImConversationPage[] | null,
): ImConversationSummary[] {
  const map = new Map<number, ImConversationSummary>();
  for (const page of pages ?? []) {
    for (const item of page?.pinned ?? []) {
      if (item?.id !== undefined && item?.id !== null)
        map.set(Number(item.id), item);
    }
    for (const item of page?.rows ?? []) {
      if (item?.id !== undefined && item?.id !== null)
        map.set(Number(item.id), item);
    }
  }
  return Array.from(map.values());
}

export function messageText(message?: ImMessage | null): string {
  if (!message) return '';
  const content = message.content;
  if (typeof content === 'string') return content;
  const record = asRecord(content);
  for (const key of [
    'text',
    'title',
    'summary',
    'fileName',
    'content',
    'description',
  ]) {
    const value = record[key];
    if (typeof value === 'string' && value) return value;
  }
  return '';
}

export function messageAttachment(
  message?: ImMessage | null,
): MessageAttachment | null {
  if (!message) return null;
  const record = asRecord(message.content);
  const fileName = asNonEmptyString(record.fileName);
  const fileKey = asNonEmptyString(record.fileKey);
  const url = asNonEmptyString(record.url);
  if (!fileName && !fileKey && !url) return null;
  const contentType = asNonEmptyString(record.contentType);
  const rawSize = record.sizeBytes;
  return {
    fileName: fileName || fileKey || url,
    fileKey: fileKey || undefined,
    url: url || undefined,
    contentType: contentType || undefined,
    sizeBytes: typeof rawSize === 'number' ? rawSize : undefined,
  };
}

export function isRecalledMessage(message?: ImMessage | null): boolean {
  return message?.status === IM_MESSAGE_STATUS.RECALLED;
}

export function isSystemMessage(message?: ImMessage | null): boolean {
  if (!message) return false;
  return (
    message.senderType === IM_SENDER_TYPE.SYSTEM ||
    message.type === IM_MESSAGE_TYPE.SYSTEM
  );
}

export function isOwnMessage(
  message: ImMessage | undefined,
  userId?: number | null,
): boolean {
  if (!message || userId === null || userId === undefined) return false;
  return (
    message.senderType === IM_SENDER_TYPE.USER &&
    Number(message.senderId) === Number(userId)
  );
}

export function messageSeq(message?: ImMessage | null): number | undefined {
  if (!message || message.seq === null || message.seq === undefined)
    return undefined;
  const seq = Number(message.seq);
  return Number.isFinite(seq) ? seq : undefined;
}

function messageKey(message: ImMessage): string {
  if (message.id !== undefined && message.id !== null)
    return `id:${message.id}`;
  const seq = messageSeq(message);
  if (seq !== undefined) return `seq:${seq}`;
  return `raw:${message.clientMsgId || message.createdAt || ''}`;
}

function compareMessages(left: ImMessage, right: ImMessage): number {
  const leftSeq = messageSeq(left);
  const rightSeq = messageSeq(right);
  if (leftSeq !== undefined && rightSeq !== undefined && leftSeq !== rightSeq) {
    return leftSeq - rightSeq;
  }
  if (leftSeq !== undefined && rightSeq === undefined) return -1;
  if (leftSeq === undefined && rightSeq !== undefined) return 1;
  const leftId = Number(left.id ?? 0);
  const rightId = Number(right.id ?? 0);
  if (
    Number.isFinite(leftId) &&
    Number.isFinite(rightId) &&
    leftId !== rightId
  ) {
    return leftId - rightId;
  }
  return 0;
}

export function mergeMessages(
  existing: ImMessage[],
  incoming: ImMessage[],
): ImMessage[] {
  const map = new Map<string, ImMessage>();
  for (const message of existing) {
    if (!message) continue;
    map.set(messageKey(message), message);
  }
  for (const message of incoming) {
    if (!message) continue;
    map.set(messageKey(message), message);
  }
  return Array.from(map.values()).sort(compareMessages);
}

export function flattenMessagePages(
  pages?: ImMessagePage[] | null,
): ImMessage[] {
  if (!pages?.length) return [];
  const reversed = pages.slice().reverse();
  const rows = reversed.flatMap((page) => page?.rows ?? []);
  return mergeMessages([], rows);
}

export function maxSeqOfMessages(
  messages?: ImMessage[] | null,
): number | undefined {
  let result: number | undefined;
  for (const message of messages ?? []) {
    const seq = messageSeq(message);
    if (seq !== undefined && (result === undefined || seq > result))
      result = seq;
  }
  return result;
}

export function maxSeqOfMessagePages(
  pages?: ImMessagePage[] | null,
): number | undefined {
  return maxSeqOfMessages((pages ?? []).flatMap((page) => page?.rows ?? []));
}

export function mergeIncomingIntoNewestPage(
  data: InfiniteMessagesData,
  incoming: ImMessage[],
): InfiniteMessagesData {
  if (!data?.pages?.length || !incoming.length) return data;
  const [newestPage, ...olderPages] = data.pages;
  const mergedRows = mergeMessages(newestPage?.rows ?? [], incoming);
  if (!mergedRows.length) return data;
  const firstSeq = messageSeq(mergedRows[0]);
  const nextNewestPage: ImMessagePage = {
    ...newestPage,
    rows: mergedRows,
    nextBeforeSeq: firstSeq ?? newestPage.nextBeforeSeq,
  };
  return {
    ...data,
    pages: [nextNewestPage, ...olderPages],
  };
}

export function recallMessageInData(
  data: InfiniteMessagesData,
  messageId: number,
): InfiniteMessagesData {
  if (!data?.pages?.length) return data;
  let changed = false;
  const pages = data.pages.map((page) => {
    let pageChanged = false;
    const rows = (page.rows ?? []).map((message) => {
      if (Number(message.id) !== Number(messageId)) return message;
      pageChanged = true;
      return {
        ...message,
        status: IM_MESSAGE_STATUS.RECALLED,
        content: { text: '' },
      };
    });
    if (!pageChanged) return page;
    changed = true;
    return { ...page, rows };
  });
  if (!changed) return data;
  return { ...data, pages };
}

export function conversationPreview(
  conversation: ImConversationSummary | undefined,
  recalledLabel?: string,
): string {
  if (!conversation) return '';
  const lastMessage = conversation.lastMessage;
  if (lastMessage && isRecalledMessage(lastMessage)) return recalledLabel || '';
  return messageText(lastMessage) || asNonEmptyString(conversation.purpose);
}

export function agentActionForStatus(
  status?: string | null,
): (typeof SUPER_AGENT_ACTION)[keyof typeof SUPER_AGENT_ACTION] | undefined {
  if (status === SUPER_AGENT_STATUS.ACTIVE) return SUPER_AGENT_ACTION.PAUSE;
  if (status === SUPER_AGENT_STATUS.PAUSED) return SUPER_AGENT_ACTION.RESUME;
  return undefined;
}

export function canChatWithAgent(status?: string | null): boolean {
  return status === SUPER_AGENT_STATUS.ACTIVE;
}

export function buildAttachmentContent(
  attachment: {
    fileName: string;
    fileKey: string;
    contentType: string;
    sizeBytes: number;
    url: string;
  },
  text?: string,
): Record<string, unknown> {
  const content: Record<string, unknown> = {
    fileName: attachment.fileName,
    fileKey: attachment.fileKey,
    contentType: attachment.contentType,
    sizeBytes: attachment.sizeBytes,
    url: attachment.url,
  };
  if (text) content.text = text;
  return content;
}

export function createClientMsgId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `im-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function initialsOf(name?: string | null): string {
  const text = (name || '').trim();
  return text ? text.slice(0, 1).toUpperCase() : '?';
}

export function avatarToneOf(name?: string | null): number {
  const text = (name || '').trim();
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 997;
  }
  return hash % AVATAR_TONE_COUNT;
}

export function agentPositionLabel<
  T extends {
    positionCode?: string | null;
    positionNameCn?: string | null;
    positionNameEn?: string | null;
  },
>(agent?: T | null, english = false): string {
  if (!agent) return '';
  const primary = english ? agent.positionNameEn : agent.positionNameCn;
  return (
    asNonEmptyString(primary) ||
    asNonEmptyString(agent.positionNameCn) ||
    asNonEmptyString(agent.positionNameEn) ||
    asNonEmptyString(agent.positionCode)
  );
}

export function contactDisplayName(contact?: WorkspaceContact | null): string {
  if (!contact) return '';
  return (
    asNonEmptyString(contact.displayName) ||
    asNonEmptyString(contact.englishName) ||
    asNonEmptyString(contact.username)
  );
}

export function buildAutoGroupTitle(
  contacts: Array<Partial<WorkspaceContact>>,
): string {
  const names = contacts
    .map((contact) =>
      contactDisplayName(contact as WorkspaceContact),
    )
    .filter(Boolean);
  if (!names.length) return '';
  const listed = names.slice(0, GROUP_AUTO_TITLE_MEMBER_LIMIT);
  const suffix =
    names.length > GROUP_AUTO_TITLE_MEMBER_LIMIT
      ? GROUP_AUTO_TITLE_ELLIPSIS
      : '';
  const title = `${listed.join(GROUP_AUTO_TITLE_SEPARATOR)}${suffix}`;
  if (title.length <= GROUP_TITLE_MAX_LENGTH) return title;
  return `${title.slice(0, GROUP_TITLE_MAX_LENGTH - 1)}${GROUP_AUTO_TITLE_ELLIPSIS}`;
}

export function filterConversationsByKeyword(
  conversations: ImConversationSummary[],
  keyword: string,
  recalledLabel?: string,
): ImConversationSummary[] {
  const normalized = keyword.trim().toLowerCase();
  if (!normalized) return conversations;
  return conversations.filter((conversation) => {
    const haystack = [
      conversationTitle(conversation),
      conversationPreview(conversation, recalledLabel),
      asNonEmptyString(conversation.title),
      asNonEmptyString(conversation.remark),
      asNonEmptyString(conversation.displayName),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function formatListTime(
  value?: string,
  yesterdayLabel?: string,
  now?: Date,
): string {
  if (!value) return '';
  const time = dayjs(value);
  if (!time.isValid()) return '';
  const current = now ? dayjs(now) : dayjs();
  if (time.isSame(current, 'day')) return time.format('HH:mm');
  if (time.isSame(current.subtract(1, 'day'), 'day'))
    return yesterdayLabel || '';
  if (time.isSame(current, 'year')) return `${time.month() + 1}/${time.date()}`;
  return time.format('YYYY/M/D');
}

export function formatMessageTime(value?: string): string {
  if (!value) return '';
  const time = dayjs(value);
  return time.isValid() ? time.format('HH:mm') : '';
}

export function findGroupRouterSession(
  rows: unknown,
): Record<string, unknown> | undefined {
  if (!Array.isArray(rows)) return undefined;
  return rows.find(
    (row) =>
      row &&
      typeof row === 'object' &&
      String(
        (row as { sessionType?: unknown }).sessionType || '',
      ).toUpperCase() === SESSION_TYPE.GROUP_ROUTER,
  ) as Record<string, unknown> | undefined;
}

export function workItemStatusLabelKey(status?: string | null): string {
  const normalized = String(status || '').toUpperCase();
  return (
    WORK_ITEM_STATUS_LABEL_KEYS[normalized] ||
    WORK_ITEM_STATUS_FALLBACK_LABEL_KEY
  );
}

export function workItemStatusTone(status?: string | null): TagTone {
  const normalized = String(status || '').toUpperCase();
  return WORK_ITEM_STATUS_TONES[normalized] || 'default';
}

export function formatActivityTime(value?: string | null): string {
  if (!value) return '-';
  const time = dayjs(value);
  return time.isValid() ? time.format('YYYY-MM-DD HH:mm') : value;
}

export function formatFileSize(sizeBytes?: number): string {
  if (
    sizeBytes === undefined ||
    sizeBytes === null ||
    !Number.isFinite(sizeBytes) ||
    sizeBytes < 0
  ) {
    return '';
  }
  let size = sizeBytes;
  let unitIndex = 0;
  while (size >= FILE_SIZE_UNIT && unitIndex < FILE_SIZE_UNITS.length - 1) {
    size /= FILE_SIZE_UNIT;
    unitIndex += 1;
  }
  const rounded =
    unitIndex === 0 ? Math.round(size) : Math.round(size * 10) / 10;
  return `${rounded} ${FILE_SIZE_UNITS[unitIndex]}`;
}
