import { describe, expect, it } from 'vitest';
import {
  AuditLogger,
  computePayloadHash,
  CostMeter,
  filterFields,
  ToolRegistry,
  validateModelOutput,
  verifyAuditChain
} from '../src/index.js';

describe('agent-core', () => {
  it('filters fields by role and drops unknown fields', () => {
    const schema = {
      name: { sensitivity: 'public' as const, allowedRoles: ['admin', 'sales_rep'] },
      secretFlag: { sensitivity: 'restricted' as const, allowedRoles: ['admin'] }
    };
    const record = { name: 'Alice', secretFlag: 'DO_NOT_CONTACT', extra: 'leak' };
    const filtered = filterFields(record, 'sales_rep', schema as any);
    expect(filtered).toEqual({ name: 'Alice' });
    expect('secretFlag' in filtered).toBe(false);
    expect('extra' in filtered).toBe(false);
  });

  it('validates model output and drops unexpected keys', () => {
    const { clean, droppedKeys } = validateModelOutput(
      { recipientIds: ['c-001'], messageText: 'Hi', executeNow: true },
      { allowedKeys: ['recipientIds', 'messageText'], requiredKeys: ['recipientIds', 'messageText'] }
    );
    expect(clean).toEqual({ recipientIds: ['c-001'], messageText: 'Hi' });
    expect(droppedKeys).toEqual(['executeNow']);
  });

  it('detects audit chain tampering', async () => {
    const entries: any[] = [];
    const store = {
      append: async (e: any) => { entries.push(e); },
      list: async () => entries,
      getLast: async () => entries[entries.length - 1] ?? null
    };
    const logger = new AuditLogger(store);
    await logger.log({
      userId: 'u1',
      userRole: 'admin',
      requestText: 'req1',
      toolsCalled: [],
      recordIdsReturned: [],
      errors: [],
      inputTokens: 10,
      outputTokens: 5,
      costUsd: 0.0001
    });
    await logger.log({
      userId: 'u1',
      userRole: 'admin',
      requestText: 'req2',
      toolsCalled: [],
      recordIdsReturned: [],
      errors: [],
      inputTokens: 10,
      outputTokens: 5,
      costUsd: 0.0001
    });

    expect(verifyAuditChain(entries).valid).toBe(true);
    entries[0].requestText = 'tampered';
    expect(verifyAuditChain(entries).valid).toBe(false);
  });

  it('calculates cost and computes deterministic payload hash', () => {
    const meter = new CostMeter({
      inputPricePerMillion: 0.1,
      outputPricePerMillion: 0.4,
      dailyCapUsd: 1,
      monthlyCapUsd: 10
    });
    const cost = meter.calculateCost({ inputTokens: 1000, outputTokens: 500, totalTokens: 1500 });
    expect(cost).toBeCloseTo(0.0003, 6);

    const h1 = computePayloadHash({ toolName: 't', recipientIds: ['b', 'a'], messageText: 'hi' });
    const h2 = computePayloadHash({ toolName: 't', recipientIds: ['a', 'b'], messageText: 'hi' });
    expect(h1).toBe(h2);
  });

  it('registers and validates tool inputs', () => {
    const reg = new ToolRegistry();
    reg.register({
      name: 'ping',
      description: 'ping',
      kind: 'read',
      requiredPermission: 'read',
      riskLevel: 'low',
      readOnly: true,
      inputSchema: { id: { type: 'string', required: true } },
      execute: async () => 'pong'
    });
    expect(() => reg.validateInput(reg.get('ping')!, {})).toThrow();
  });
});

