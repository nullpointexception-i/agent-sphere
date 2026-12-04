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

export interface HeartbeatRequest {  version: string;
  os: string;
  arch: string;
  runningTaskIds: number[];
  /** Device display name; blank keeps the stored name (old clients omit it). */
  name?: string;
}

export interface DeviceConnectionInfo {
  id: number;
  name: string;
  status: string;
  lastSeenAt?: string;
}

export interface StreamEvent {
  type?: string;
  taskId?: number;
  payload?: unknown;
  [key: string]: unknown;
}

export interface LocalTaskSummary {
  taskId: number;
  agentId?: number;
  threadId?: number;
  status: string;
  errorCode?: string;
  errorMessage?: string;
}
