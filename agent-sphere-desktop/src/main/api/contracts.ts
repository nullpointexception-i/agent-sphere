import type { ToolAuthorization } from '../../shared/types';

export interface LocalTaskMessage {
  seq: number;
  speaker: string;
  speakerType: string;
  text: string;
  at?: string;
}

export interface LocalTaskPayload {
  taskId: number;
  agentId: number;
  agentName: string;
  thread: {
    id: number;
    title?: string;
    summary?: string;
  };
  persona?: {
    position?: string;
    description?: string;
    instructions?: string;
  };
  trigger?: {
    deliveryIds?: number[];
    eventIds?: number[];
    reason?: string;
    seqFrom?: number;
    seqTo?: number;
  };
  messages: LocalTaskMessage[];
  reply?: {
    maxChars?: number;
    format?: string;
  };
  sessionRef?: string;
  deadlineAt?: string;
}

export interface TaskAckResponse {
  task: LocalTaskPayload;
  leaseToken: string;
}

export interface ApprovalToolCall {
  callId: string;
  toolRef?: string;
  toolName?: string;
  displayName?: string;
  displayNameEn?: string;
  securityLevel?: string;
  action?: string;
  arguments?: string;
  approvalScope?: string;
  pending?: boolean;
}

export interface CreateApprovalRequest {
  runId: number;
  toolCalls: ApprovalToolCall[];
  scope?: string;
  expiresInSec?: number;
}

export interface ApprovalDecisionEntry {
  callId: string;
  decision: string;
}

export interface ApprovalRecord {
  approvalId: string;
  status: string;
  decisions?: ApprovalDecisionEntry[];
  source?: string;
  executor?: string;
  connectionId?: number;
}

export interface HeartbeatRequest {
  appVersion: string;
  os: string;
  arch: string;
  runningTaskIds: number[];
  /** Device display name; blank keeps the stored name. */
  name?: string;
  driverState?: string;
  driverVersion?: string;
  driverMessage?: string;
}

export interface DeviceHeartbeatRequest {
  appVersion: string;
  os: string;
  arch: string;
  name?: string;
}

export interface DeviceConnectionInfo {
  id: number;
  deviceId?: number;
  deviceName?: string;
  name: string;
  connectionKind?: string;
  status: string;
  online?: boolean;
  runtimeVersion?: string;
  driverState?: string;
  driverVersion?: string;
  driverMessage?: string;
  lastSeenAt?: string;
}

export interface DeviceInfo {
  id: number;
  name: string;
  os?: string;
  arch?: string;
  status: string;
  online: boolean;
  toolAuthorization?: ToolAuthorization;
  lastSeenAt?: string;
  connections: DeviceConnectionInfo[];
}

export interface StreamEvent {
  type?: string;
  taskId?: number;
  payload?: unknown;
  [key: string]: unknown;
}

export interface BrowserHistoryUploadEntry {
  clientEntryId: string;
  url: string;
  title?: string;
  faviconUrl?: string;
  visitedAt: number;
  visitedBy?: 'USER' | 'AGENT';
}

export interface BrowserHistoryUploadResult {
  accepted: number;
  skipped: string[];
}

export interface BrowserHistoryEntry {
  id?: number;
  clientEntryId: string;
  url: string;
  title?: string;
  faviconUrl?: string;
  visitedAt: number;
  deviceId?: number;
  source?: string;
  visitedBy?: 'USER' | 'AGENT';
}

export interface BrowserBookmark {
  id?: number;
  clientBookmarkId: string;
  url: string;
  title?: string;
  faviconUrl?: string;
  folder?: string;
  sortOrder?: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface LocalTaskSummary {
  taskId: number;
  agentId?: number;
  threadId?: number;
  status: string;
  errorCode?: string;
  errorMessage?: string;
}
