import { createHash, randomUUID } from 'node:crypto';
import { AuditEntry, AuditStore } from './types.js';

const GENESIS_HASH = '0'.repeat(64);

export function computeAuditEntryHash(entry: Omit<AuditEntry, 'hash'>): string {
  const canonical = JSON.stringify({
    id: entry.id,
    timestamp: entry.timestamp,
    userId: entry.userId,
    userRole: entry.userRole,
    requestText: entry.requestText,
    toolsCalled: entry.toolsCalled,
    recordIdsReturned: entry.recordIdsReturned,
    proposalId: entry.proposalId ?? null,
    approvalDecision: entry.approvalDecision ?? null,
    executionOutcome: entry.executionOutcome ?? null,
    errors: entry.errors,
    inputTokens: entry.inputTokens,
    outputTokens: entry.outputTokens,
    costUsd: entry.costUsd,
    prevHash: entry.prevHash
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function verifyAuditChain(entries: AuditEntry[]): {
  valid: boolean;
  brokenAtIndex?: number;
  reason?: string;
} {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        brokenAtIndex: i,
        reason: `prevHash mismatch at index ${i} (entry ${entry.id})`
      };
    }
    const { hash, ...rest } = entry;
    const recomputed = computeAuditEntryHash(rest);
    if (hash !== recomputed) {
      return {
        valid: false,
        brokenAtIndex: i,
        reason: `Entry hash mismatch (tampered content) at index ${i} (entry ${entry.id})`
      };
    }
    expectedPrev = hash;
  }
  return { valid: true };
}

export class AuditLogger {
  constructor(
    private readonly store: AuditStore,
    private readonly redactRequest = false
  ) {}

  async log(
    data: Omit<AuditEntry, 'id' | 'timestamp' | 'prevHash' | 'hash'>
  ): Promise<AuditEntry> {
    const last = await this.store.getLast();
    const prevHash = last ? last.hash : GENESIS_HASH;
    const base: Omit<AuditEntry, 'hash'> = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      ...data,
      requestText: this.redactRequest ? '[REDACTED]' : data.requestText,
      prevHash
    };
    const entry: AuditEntry = {
      ...base,
      hash: computeAuditEntryHash(base)
    };
    await this.store.append(entry);
    return entry;
  }
}

