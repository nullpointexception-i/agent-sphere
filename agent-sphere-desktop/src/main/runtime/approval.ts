import { randomUUID } from 'node:crypto';
import type {
  ApprovalCategory,
  ApprovalDecision,
  ApprovalView,
} from '../../shared/types';
import type { SettingsStore } from '../config/settings';
import { logger } from '../logging/logger';

interface PendingApproval {
  request: ApprovalView;
  resolve: (decision: ApprovalDecision) => void;
  timer: NodeJS.Timeout;
  approvalId?: string;
  poll?: NodeJS.Timeout;
  decided?: ApprovalDecision;
}

/** Mirrors desktop-local approvals into the unified backend approval table. */
export interface ApprovalSync {
  create(request: ApprovalView): Promise<string | null>;
  decide(approvalId: string, decisionsJson: string, status: string): Promise<void>;
  status(approvalId: string): Promise<{ status: string; decisionsJson?: string } | null>;
}

export class ApprovalBroker {
  private readonly pending = new Map<string, PendingApproval>();
  /** Fallback only: decisions are pushed through the device SSE stream. */
  private static readonly POLL_MS = 15000;

  constructor(
    private readonly settings: SettingsStore,
    private readonly emit: (request: ApprovalView) => void,
    private readonly sync?: ApprovalSync,
  ) {}

  list(): ApprovalView[] {
    return [...this.pending.values()].map((item) => item.request);
  }

  async request(input: Omit<ApprovalView, 'id' | 'createdAt'>): Promise<ApprovalDecision> {
    if (this.isAutoApproved(input.category)) {
      return 'accept';
    }

    const request: ApprovalView = {
      ...input,
      id: randomUUID(),
      createdAt: Date.now(),
    };
    this.emit(request);

    return new Promise<ApprovalDecision>((resolve) => {
      const timeoutSec = Math.max(10, this.settings.get().approvalTimeoutSec);
      const timer = setTimeout(() => {
        logger.warn(`approval timeout: ${request.id} ${request.kind}`);
        this.resolve(request.id, 'decline');
      }, timeoutSec * 1000);

      const pending: PendingApproval = { request, resolve, timer };
      this.pending.set(request.id, pending);
      void this.attachRemote(pending);
    });
  }

  respond(id: string, decision: ApprovalDecision): void {
    this.resolve(id, decision);
  }

  /**
   * SSE hint from the backend: the approval reached a final status elsewhere (web console).
   * Resolve immediately instead of waiting for the next fallback poll.
   */
  notifyRemote(approvalId: string): void {
    if (!approvalId) return;
    for (const pending of this.pending.values()) {
      if (pending.approvalId === approvalId) {
        void this.pollRemote(pending);
        return;
      }
    }
  }

  private async attachRemote(pending: PendingApproval): Promise<void> {
    if (!this.sync) return;
    try {
      const approvalId = await this.sync.create(pending.request);
      if (!approvalId) return;
      pending.approvalId = approvalId;
      if (pending.decided) {
        const status = pending.decided === 'cancel'
          ? 'CANCELLED'
          : pending.decided === 'decline' ? 'DENIED' : 'APPROVED';
        await this.sync.decide(approvalId,
          decisionsJson(pending.request.id, pending.decided), status);
        return;
      }
      pending.poll = setInterval(() => {
        void this.pollRemote(pending);
      }, ApprovalBroker.POLL_MS);
    } catch (error) {
      logger.warn(`approval persistence failed: ${String(error)}`);
    }
  }

  private async pollRemote(pending: PendingApproval): Promise<void> {
    if (!this.sync || !pending.approvalId || !this.pending.has(pending.request.id)) return;
    try {
      const record = await this.sync.status(pending.approvalId);
      if (!record || record.status === 'PENDING') return;
      if (record.status === 'APPROVED') {
        this.resolve(pending.request.id, decisionFromJson(record.decisionsJson), true);
      } else if (record.status === 'CANCELLED') {
        this.resolve(pending.request.id, 'cancel', true);
      } else {
        this.resolve(pending.request.id, 'decline', true);
      }
    } catch {
      // Keep polling; a transient network failure must not decide for the user.
    }
  }

  private resolve(id: string, decision: ApprovalDecision, remote = false): void {
    const pending = this.pending.get(id);
    if (!pending) return;
    pending.decided = decision;
    clearTimeout(pending.timer);
    if (pending.poll) clearInterval(pending.poll);
    this.pending.delete(id);
    pending.resolve(decision);
    if (!remote && this.sync && pending.approvalId) {
      const status = decision === 'cancel'
        ? 'CANCELLED'
        : decision === 'decline' ? 'DENIED' : 'APPROVED';
      void this.sync
        .decide(pending.approvalId, decisionsJson(pending.request.id, decision), status)
        .catch((error) => logger.warn(`approval decision sync failed: ${String(error)}`));
    }
  }

  private isAutoApproved(category: ApprovalCategory): boolean {
    const policy = this.settings.get().autoApprove;
    switch (category) {
      case 'read':
        return policy.readOnly;
      case 'write':
        return policy.fileWrite;
      case 'shell':
        return policy.shell;
      case 'network':
        return policy.network;
      case 'input':
      default:
        return false;
    }
  }
}

function decisionsJson(callId: string, decision: ApprovalDecision): string {
  const code = decision === 'accept'
    ? 'ALLOW_ONCE'
    : decision === 'acceptForSession'
      ? 'ALLOW_SESSION'
      : decision === 'acceptAlways'
        ? 'ALLOW_ALWAYS'
        : 'DENY';
  return JSON.stringify([{ callId, decision: code }]);
}

function decisionFromJson(value?: string): ApprovalDecision {
  try {
    const parsed = JSON.parse(value ?? '[]') as
      | Array<{ decision?: string }>
      | { decision?: string };
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    const code = String(rows[0]?.decision ?? '').toUpperCase();
    if (code === 'ALLOW_ALWAYS') return 'acceptAlways';
    if (code === 'ALLOW_SESSION') return 'acceptForSession';
    if (code === 'ALLOW_ONCE' || code === 'ALLOW_RUN') return 'accept';
  } catch {
    // fall through
  }
  return 'decline';
}
