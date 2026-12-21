import fs from 'node:fs/promises';
import path from 'node:path';
import { CostMeter, MockProvider } from '@agentgate/agent-core';
import { DEFAULT_MODEL_CONFIG } from '../apps/contacts-agent/src/config/models.js';

async function main() {
  const provider = new MockProvider('normal');
  const meter = new CostMeter({
    inputPricePerMillion: DEFAULT_MODEL_CONFIG.inputPricePerMillion,
    outputPricePerMillion: DEFAULT_MODEL_CONFIG.outputPricePerMillion,
    dailyCapUsd: 100,
    monthlyCapUsd: 1000
  });

  let totalInput = 0;
  let totalOutput = 0;
  let totalCost = 0;
  const numRequests = 30;

  for (let i = 1; i <= numRequests; i++) {
    const res = await provider.generateStructured({
      systemInstruction: 'You are a synthetic follow-up assistant.',
      prompt: `Follow up with contact c-${String(i).padStart(3, '0')} who has not been contacted in 60 days.`,
      responseSchema: { type: 'object' }
    });
    totalInput += res.usage.inputTokens;
    totalOutput += res.usage.outputTokens + (res.usage.thoughtsTokens ?? 0);
    totalCost += meter.calculateCost(res.usage);
  }

  const avgCostPerReq = totalCost / numRequests;
  const costPer1000 = avgCostPerReq * 1000;
  const est10Daily = avgCostPerReq * 10 * 30;
  const est50Daily = avgCostPerReq * 50 * 30;
  const est200Daily = avgCostPerReq * 200 * 30;

  const md = `# AgentGate Cost Analysis (Synthetic Dry Run)

- **Model**: \`${DEFAULT_MODEL_CONFIG.model}\` (simulated with \`MockProvider\`)
- **Pricing**: \$${DEFAULT_MODEL_CONFIG.inputPricePerMillion}/1M input tokens, \$${DEFAULT_MODEL_CONFIG.outputPricePerMillion}/1M output+thinking tokens
- **Sample Size**: ${numRequests} representative requests

## Formula & Assumptions
\`\`\`
cost = (inputTokens / 1,000,000) * inputPricePerMillion + ((outputTokens + thoughtsTokens) / 1,000,000) * outputPricePerMillion
\`\`\`
- Assumes 100% of requests produce 1 draft proposal.

## Results
| Metric | Value |
| --- | --- |
| Total Input Tokens (30 reqs) | ${totalInput} |
| Total Output+Thinking Tokens (30 reqs) | ${totalOutput} |
| Average Cost per Request | \$${avgCostPerReq.toFixed(6)} |
| Average Cost per Approved Action | \$${avgCostPerReq.toFixed(6)} |
| Cost per 1,000 Requests | \$${costPer1000.toFixed(4)} |
| Monthly Estimate (10 req/day) | \$${est10Daily.toFixed(4)} |
| Monthly Estimate (50 req/day) | \$${est50Daily.toFixed(4)} |
| Monthly Estimate (200 req/day) | \$${est200Daily.toFixed(4)} |
`;

  await fs.mkdir(path.resolve(process.cwd(), 'docs'), { recursive: true });
  await fs.writeFile(path.resolve(process.cwd(), 'docs/cost-analysis.md'), md, 'utf-8');
  console.log('Wrote docs/cost-analysis.md');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

