import { AgentCoreError, AIUsage, AuditStore, CostConfig } from './types.js';

export class CostMeter {
  constructor(private readonly config: CostConfig) {}

  calculateCost(usage: AIUsage): number {
    const inputCost = (usage.inputTokens / 1_000_000) * this.config.inputPricePerMillion;
    const outputTokensTotal = usage.outputTokens + (usage.thoughtsTokens ?? 0);
    const outputCost = (outputTokensTotal / 1_000_000) * this.config.outputPricePerMillion;
    return Number((inputCost + outputCost).toFixed(8));
  }

  async checkCaps(auditStore: AuditStore): Promise<void> {
    const entries = await auditStore.list();
    const now = new Date();
    const todayPrefix = now.toISOString().slice(0, 10);
    const monthPrefix = now.toISOString().slice(0, 7);

    let dailySpend = 0;
    let monthlySpend = 0;

    for (const e of entries) {
      if (e.timestamp.startsWith(monthPrefix)) {
        monthlySpend += e.costUsd;
        if (e.timestamp.startsWith(todayPrefix)) {
          dailySpend += e.costUsd;
        }
      }
    }

    if (dailySpend >= this.config.dailyCapUsd) {
      throw new AgentCoreError(
        'SPENDING_CAP_EXCEEDED',
        `Daily AI spending cap ($${this.config.dailyCapUsd}) reached`
      );
    }
    if (monthlySpend >= this.config.monthlyCapUsd) {
      throw new AgentCoreError(
        'SPENDING_CAP_EXCEEDED',
        `Monthly AI spending cap ($${this.config.monthlyCapUsd}) reached`
      );
    }
  }
}

