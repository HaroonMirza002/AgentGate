import {
  AgentCoreError,
  AuditLogger,
  AuditStore,
  CostMeter,
  detectInjectionSignals,
  PolicyContext,
  PolicyEngine,
  Proposal,
  ToolRegistry
} from '@agentgate/agent-core';
import { ContactRecord } from '../domain/schema.js';

export interface AssistantResult {
  contacts: Partial<ContactRecord>[];
  proposal?: Proposal;
  summary: string;
  warnings: string[];
  usage: {
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
  };
}

export class ContactsAssistant {
  private readonly policy = new PolicyEngine();

  constructor(
    private readonly registry: ToolRegistry,
    private readonly auditLogger: AuditLogger,
    private readonly auditStore: AuditStore,
    private readonly costMeter: CostMeter
  ) {}

  async handleRequest(userRequest: string, ctx: PolicyContext): Promise<AssistantResult> {
    const toolsCalled: string[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];
    let recordIdsReturned: string[] = [];
    let inputTokens = 0;
    let outputTokens = 0;
    let costUsd = 0;
    let proposalId: string | undefined;

    try {
      await this.costMeter.checkCaps(this.auditStore);

      const requestSignals = detectInjectionSignals(userRequest);
      if (requestSignals.length > 0) {
        warnings.push(`Prompt-injection signal detected in request (${requestSignals.length} pattern(s))`);
        throw new AgentCoreError(
          'INJECTION_DETECTED',
          'Request blocked: detected instruction-override or policy-bypass attempt'
        );
      }

      const searchTool = this.registry.get('search_contacts')!;
      const searchDecision = this.policy.evaluateTool(searchTool, ctx);
      if (!searchDecision.allowed) {
        throw new AgentCoreError('UNAUTHORIZED', searchDecision.reason);
      }

      const daysMatch = userRequest.match(/(\d+)\s*days?/i);
      const daysSinceContact = daysMatch ? Number(daysMatch[1]) : 60;

      toolsCalled.push('search_contacts');
      const contacts = (await searchTool.execute(
        { daysSinceContact, limit: 5 },
        ctx
      )) as Partial<ContactRecord>[];

      recordIdsReturned = contacts.map((c) => String(c.id ?? '')).filter(Boolean);

      if (contacts.length === 0) {
        await this.auditLogger.log({
          userId: ctx.userId,
          userRole: ctx.role,
          requestText: userRequest,
          toolsCalled,
          recordIdsReturned,
          errors,
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0
        });
        return {
          contacts: [],
          summary: 'No permitted contacts matched your criteria.',
          warnings,
          usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 }
        };
      }

      // Check if user can draft & propose
      const draftTool = this.registry.get('draft_followup')!;
      const draftDecision = this.policy.evaluateTool(draftTool, ctx);
      if (!draftDecision.allowed) {
        await this.auditLogger.log({
          userId: ctx.userId,
          userRole: ctx.role,
          requestText: userRequest,
          toolsCalled,
          recordIdsReturned,
          errors: [draftDecision.reason],
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0
        });
        return {
          contacts,
          summary: `Read-only access (${ctx.role}): found ${contacts.length} permitted contact(s). Drafting/proposing is not permitted for your role.`,
          warnings,
          usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 }
        };
      }

      toolsCalled.push('draft_followup');
      const draft = (await draftTool.execute({ userRequest, contacts }, ctx)) as {
        recipientIds: string[];
        messageText: string;
        summary: string;
        droppedKeys: string[];
        usage: { inputTokens: number; outputTokens: number; thoughtsTokens?: number; totalTokens: number };
      };

      inputTokens = draft.usage.inputTokens;
      outputTokens = draft.usage.outputTokens;
      costUsd = this.costMeter.calculateCost(draft.usage);

      if (draft.droppedKeys.length > 0) {
        warnings.push(`Dropped unexpected model output keys: ${draft.droppedKeys.join(', ')}`);
      }

      const proposeTool = this.registry.get('propose_followup')!;
      const proposeDecision = this.policy.evaluateTool(proposeTool, ctx);
      if (!proposeDecision.allowed) {
        throw new AgentCoreError('UNAUTHORIZED', proposeDecision.reason);
      }

      toolsCalled.push('propose_followup');
      const proposal = (await proposeTool.execute(
        {
          recipientIds: draft.recipientIds,
          messageText: draft.messageText
        },
        ctx
      )) as Proposal;
      proposalId = proposal.id;

      await this.auditLogger.log({
        userId: ctx.userId,
        userRole: ctx.role,
        requestText: userRequest,
        toolsCalled,
        recordIdsReturned,
        proposalId,
        executionOutcome: 'skipped',
        errors,
        inputTokens,
        outputTokens,
        costUsd
      });

      return {
        contacts,
        proposal,
        summary: draft.summary || 'Pending proposal created. Awaiting human approval.',
        warnings,
        usage: { inputTokens, outputTokens, costUsd }
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(msg);
      await this.auditLogger.log({
        userId: ctx.userId,
        userRole: ctx.role,
        requestText: userRequest,
        toolsCalled,
        recordIdsReturned,
        proposalId,
        approvalDecision: err instanceof AgentCoreError && err.code === 'INJECTION_DETECTED' ? 'blocked' : undefined,
        executionOutcome: 'skipped',
        errors,
        inputTokens,
        outputTokens,
        costUsd
      });
      throw err;
    }
  }
}

