# AgentGate (Vision71 Internal Research Prototype)

> **SYNTHETIC DATA ONLY**: This prototype operates exclusively on synthetic data. No real contacts exist and no emails, SMS, or webhooks are ever sent.

## Structure
- `packages/agent-core`: Framework-agnostic security, policy, field-filtering, approval gate, audit chain, cost meter, and AI provider abstractions.
- `apps/contacts-agent`: Node.js server implementing the synthetic contact follow-up assistant on top of `agent-core`.
- `apps/web`: React 18 + Vite UI.
- `scripts/`: `seed.ts`, `verify-audit.ts`, `cost-report.ts`, `run-security-tests.ts`.
- `docs/`: Architecture, permissions, limitations, demo script, and generated reports.

## How to Run
```bash
npm install
npm run seed
npm run dev:server   # MockProvider mode if GEMINI_API_KEY is unset, or Gemini mode if set
npm run dev:web      # http://localhost:5173
```

## Tests & Reports
```bash
npx tsc --noEmit
npx vitest run
npm run test:security
npm run cost-report
npm run verify-audit
```

## Reusing agent-core in another project
```ts
import {
  ToolRegistry, PolicyEngine, filterFields, ApprovalGate,
  AuditLogger, MockProvider, validateModelOutput
} from '@agentgate/agent-core';

const registry = new ToolRegistry();
const policy = new PolicyEngine();
const gate = new ApprovalGate(myApprovalStore, { approverMustDiffer: true });
const audit = new AuditLogger(myAuditStore);
const ai = new MockProvider('normal');

const safeData = filterFields(rawRecord, userCtx.role, myFieldSchema);
const aiRes = await ai.generateStructured({ systemInstruction: '...', prompt: JSON.stringify(safeData), responseSchema: {} });
const { clean } = validateModelOutput(aiRes.parsed, { allowedKeys: ['recipientIds', 'messageText'], requiredKeys: ['recipientIds', 'messageText'] });
const proposal = await gate.createProposal(userCtx, { toolName: 'my_action', recipientIds: clean.recipientIds as string[], messageText: String(clean.messageText) });
await audit.log({ userId: userCtx.userId, userRole: userCtx.role, requestText: '...', toolsCalled: ['my_action'], recordIdsReturned: [], proposalId: proposal.id, errors: [], inputTokens: aiRes.usage.inputTokens, outputTokens: aiRes.usage.outputTokens, costUsd: 0 });
```

