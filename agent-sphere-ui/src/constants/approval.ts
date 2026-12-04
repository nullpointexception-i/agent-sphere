export const APPROVAL_SOURCE = {
  DESKTOP: 'DESKTOP',
  CLOUD: 'CLOUD',
} as const;

export const APPROVAL_TARGET = {
  SESSION: 'SESSION',
  CONVERSATION: 'CONVERSATION',
} as const;

export const APPROVAL_STATUS = {
  PENDING: 'PENDING',
} as const;

/** Every decision a user may choose, from the narrowest to the widest scope. */
export const APPROVAL_DECISIONS = [
  'DENY',
  'ALLOW_ONCE',
  'ALLOW_RUN',
  'ALLOW_SESSION',
] as const;

export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

/**
 * The backend only accepts a decision up to the tool's configured approval scope.
 * Keep this in sync with `ToolApprovalDecision.allowedFor`.
 */
export function optionsForApprovalScope(
  scope?: string,
): readonly ApprovalDecision[] {
  if (scope === 'SESSION') return APPROVAL_DECISIONS;
  if (scope === 'RUN') return ['DENY', 'ALLOW_ONCE', 'ALLOW_RUN'];
  return ['DENY', 'ALLOW_ONCE'];
}

/** `pending:false` calls are already allowed and must not be submitted for approval. */
export function isPendingApprovalCall(
  call: { pending?: boolean | string } | null | undefined,
): boolean {
  return call?.pending !== false && call?.pending !== 'false';
}
