import { createHash, randomUUID } from 'node:crypto';
import {
  AgentCoreError,
  ApprovalStore,
  PolicyContext,
  Proposal,
  ProposalPayload
} from './types.js';
import { PolicyEngine } from './policy-engine.js';

export function computePayloadHash(payload: ProposalPayload): string {
  const canonical = JSON.stringify({
    toolName: payload.toolName,
    recipientIds: [...payload.recipientIds].sort(),
    messageText: payload.messageText
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export interface ApprovalGateConfig {
  expiryMinutes?: number;
  approverMustDiffer?: boolean;
  requiredApprovalPermission?: string;
}

export class ApprovalGate {
  private readonly expiryMinutes: number;
  private readonly approverMustDiffer: boolean;
  private readonly requiredApprovalPermission: string;
  private readonly policyEngine: PolicyEngine;

  constructor(
    private readonly store: ApprovalStore,
    config: ApprovalGateConfig = {}
  ) {
    this.expiryMinutes = config.expiryMinutes ?? 15;
    this.approverMustDiffer = config.approverMustDiffer ?? true;
    this.requiredApprovalPermission = config.requiredApprovalPermission ?? 'proposal:approve';
    this.policyEngine = new PolicyEngine();
  }

  async createProposal(
    requester: PolicyContext,
    payload: ProposalPayload
  ): Promise<Proposal> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.expiryMinutes * 60_000);
    const proposal: Proposal = {
      id: randomUUID(),
      requesterId: requester.userId,
      requesterRole: requester.role,
      payload: {
        toolName: payload.toolName,
        recipientIds: [...payload.recipientIds],
        messageText: payload.messageText,
        metadata: payload.metadata
      },
      payloadHash: computePayloadHash(payload),
      status: 'pending',
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString()
    };
    await this.store.create(proposal);
    return proposal;
  }

  async approveAndExecute<TResult extends Record<string, unknown>>(
    proposalId: string,
    approver: PolicyContext,
    executor: (proposal: Proposal) => Promise<TResult>
  ): Promise<{ proposal: Proposal; alreadyExecuted: boolean }> {
    const proposal = await this.store.getById(proposalId);
    if (!proposal) {
      throw new AgentCoreError('APPROVAL_INVALID', `Proposal "${proposalId}" not found`);
    }

    // Idempotent: if already executed, return without re-executing
    if (proposal.status === 'executed') {
      return { proposal, alreadyExecuted: true };
    }

    if (proposal.status === 'rejected') {
      throw new AgentCoreError('APPROVAL_INVALID', 'Cannot approve a rejected proposal');
    }

    if (proposal.status === 'failed' || proposal.status === 'expired') {
      throw new AgentCoreError('APPROVAL_INVALID', `Proposal is in terminal state: ${proposal.status}`);
    }

    // Check expiry
    if (Date.now() > new Date(proposal.expiresAt).getTime()) {
      proposal.status = 'expired';
      await this.store.update(proposal);
      throw new AgentCoreError('APPROVAL_INVALID', 'Proposal has expired');
    }

    // Check approver permission & separation of duties
    const decision = this.policyEngine.evaluateApproval(
      approver,
      proposal.requesterId,
      this.requiredApprovalPermission,
      this.approverMustDiffer
    );
    if (!decision.allowed) {
      throw new AgentCoreError('UNAUTHORIZED', decision.reason);
    }

    // Re-verify payload hash to detect tampering
    const currentHash = computePayloadHash(proposal.payload);
    if (currentHash !== proposal.payloadHash) {
      proposal.status = 'failed';
      await this.store.update(proposal);
      throw new AgentCoreError('TAMPER_DETECTED', 'Proposal payload hash mismatch; execution aborted');
    }

    // Mark approved, then execute once
    proposal.status = 'approved';
    proposal.decidedBy = approver.userId;
    proposal.decidedAt = new Date().toISOString();
    await this.store.update(proposal);

    try {
      const result = await executor(proposal);
      proposal.status = 'executed';
      proposal.executedAt = new Date().toISOString();
      proposal.executionResult = result;
      await this.store.update(proposal);
      return { proposal, alreadyExecuted: false };
    } catch (err) {
      proposal.status = 'failed';
      await this.store.update(proposal);
      throw err;
    }
  }

  async reject(
    proposalId: string,
    approver: PolicyContext,
    reason?: string
  ): Promise<Proposal> {
    const proposal = await this.store.getById(proposalId);
    if (!proposal) {
      throw new AgentCoreError('APPROVAL_INVALID', `Proposal "${proposalId}" not found`);
    }
    if (proposal.status === 'executed') {
      throw new AgentCoreError('APPROVAL_INVALID', 'Cannot reject an already executed proposal');
    }
    if (!approver.permissions.includes(this.requiredApprovalPermission)) {
      throw new AgentCoreError('UNAUTHORIZED', `Role "${approver.role}" cannot reject proposals`);
    }

    proposal.status = 'rejected';
    proposal.decidedBy = approver.userId;
    proposal.decidedAt = new Date().toISOString();
    proposal.decisionReason = reason;
    await this.store.update(proposal);
    return proposal;
  }
}

