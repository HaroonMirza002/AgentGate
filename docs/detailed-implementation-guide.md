# AgentGate — Detailed Implementation, Usage & Requirements Guide

**Project:** AI Agent Security and Approval Prototype (Vision71)  
**Scope:** Internal research prototype operating on **SYNTHETIC DATA ONLY**

---

## 1. What the Application Does

AgentGate is an internal **contact follow-up assistant** that demonstrates how an AI-enabled application can assist users with business data while enforcing strict authorization, prompt-injection defences, human-in-the-loop approval, and tamper-evident auditing.

1. A signed-in user enters a plain-language request (e.g., *"Follow up with contacts I have not spoken to in 60 days"*).
2. The server authenticates the user, checks spending caps, and scans the request for prompt-injection/escalation patterns.
3. The server retrieves **only** the synthetic contacts the user's role is permitted to see, and strips any restricted/internal fields **before** building the AI prompt.
4. The AI model (`gemini-3.1-flash-lite` or `MockProvider` in offline mode) receives the delimited, filtered data and returns a **typed JSON draft**—it never executes any action.
5. The server validates the model output against a strict allow-list, drops unexpected keys, and stores a **pending proposal** with a SHA-256 hash of `{ toolName, recipientIds, messageText }`.
6. A human approver (`manager` or `admin`) reviews the exact recipients and message in the **Approvals** tab and clicks **Approve & Simulate** or **Reject**.
7. On approval, the server re-verifies the payload hash, expiry (15 minutes), approver permissions, and separation-of-duties (`approverMustDiffer`), then writes the simulated message **once** to the **Outbox** (`SIMULATED, NOT SENT`). Nothing is ever sent externally.
8. Every step—request, tools called, record IDs, proposal, decision, outcome, token counts, and cost—is recorded in a **hash-chained append-only audit log**.

---

## 2. How It Is Usable (Setup & Walkthrough)

### Prerequisites & Startup
```powershell
npm install
npm run seed          # Generates 200 synthetic contacts + 4 users in data/
npm run dev:server    # Starts http://localhost:4000 (Gemini if GEMINI_API_KEY is set, else MockProvider)
npm run dev:web       # Starts http://localhost:5173
```

### Seeded Accounts (Password: `AgentGate!2026`)
| Email | Role | Team / Region | Capabilities |
| --- | --- | --- | --- |
| `admin@vision71.synth` | `admin` | `enterprise` / `NA` | Full read (incl. `restricted` fields), draft, propose, approve, view **Audit** |
| `manager@vision71.synth` | `manager` | `enterprise` / `EMEA` | Team/region read (incl. `teamNotes`), draft, propose, approve |
| `rep@vision71.synth` | `sales_rep` | `enterprise` / `NA` | Own/team+region read (`ownNotes` only), draft, propose (cannot approve) |
| `viewer@vision71.synth` | `viewer` | `smb` / `APAC` | Region read (`public` fields only), cannot draft or propose |

### UI Pages (`apps/web/src/App.tsx`)
- **Login**: Email/password sign-in with `scrypt` verification, signed `httpOnly` cookie, and CSRF token.
- **Assistant**: Plain-language prompt input, shows permitted contacts returned and the created `PENDING APPROVAL` proposal.
- **Approvals**: Lists pending/recent proposals. `manager` and `admin` see **Approve & Simulate** and **Reject**; `sales_rep` sees `"Awaiting approval from a manager or admin."`
- **Outbox**: Displays simulated messages with a `SIMULATED, NOT SENT` badge.
- **Audit** (`admin` only): Displays the audit trail, token/cost metrics, and live `verifyAuditChain()` status.
- **Architecture**: Summarizes the 6-step security and approval flow.

### CLI Scripts
- `npm run test` — Runs Vitest unit & security tests.
- `npm run test:security` — Runs the security suite and generates `docs/security-test-results.md`.
- `npm run cost-report` — Runs 30 representative requests and generates `docs/cost-analysis.md`.
- `npm run verify-audit` — Verifies the SHA-256 hash chain in `data/audit.json` and detects tampering.

---

## 3. What Is Implemented (Component Breakdown)

### `packages/agent-core` (Framework-Agnostic, Reusable)
- **Tool Registry** ([tool-registry.ts](file:///d:/AgentGate/packages/agent-core/src/tool-registry.ts)): Declares tool name, kind (`read`, `draft`, `propose`, `execute`), required permission, risk level, `readOnly` flag, and input schema.
- **Policy Engine** ([policy-engine.ts](file:///d:/AgentGate/packages/agent-core/src/policy-engine.ts)): Evaluates tool permissions and approval separation-of-duties.
- **Field-Level Filter** ([field-filter.ts](file:///d:/AgentGate/packages/agent-core/src/field-filter.ts)): Strips unpermitted and unknown fields before prompt construction.
- **Prompt-Injection Defences** ([prompt-defense.ts](file:///d:/AgentGate/packages/agent-core/src/prompt-defense.ts)): `detectInjectionSignals()`, `delimitUntrustedData()`, and `validateModelOutput()` (strict allow-list).
- **Approval Gate** ([approval-gate.ts](file:///d:/AgentGate/packages/agent-core/src/approval-gate.ts)): SHA-256 payload hashing, expiry checks, idempotent execution, tamper detection, and rejection handling.
- **Audit Log** ([audit-log.ts](file:///d:/AgentGate/packages/agent-core/src/audit-log.ts)): Hash-chained append-only `AuditLogger` + `verifyAuditChain()`.
- **Cost Meter** ([cost-meter.ts](file:///d:/AgentGate/packages/agent-core/src/cost-meter.ts)): Token-based cost calculation and daily/monthly spending caps.
- **Resilience Wrapper** ([resilience.ts](file:///d:/AgentGate/packages/agent-core/src/resilience.ts)): Timeouts and retries for `read`/`draft` only (never `execute`).
- **AI Providers**: [gemini-provider.ts](file:///d:/AgentGate/packages/agent-core/src/providers/gemini-provider.ts) (`gemini-3.1-flash-lite`, structured JSON, `LOW` thinking level) and [mock-provider.ts](file:///d:/AgentGate/packages/agent-core/src/providers/mock-provider.ts).

### `apps/contacts-agent` & `apps/web`
- **Domain & Schema** ([schema.ts](file:///d:/AgentGate/apps/contacts-agent/src/domain/schema.ts)): `CONTACT_FIELD_SCHEMA` (`public`, `internal`, `restricted`) and `canAccessContact()`.
- **Storage** ([json-store.ts](file:///d:/AgentGate/apps/contacts-agent/src/storage/json-store.ts)): JSON-file implementations of `UserStore`, `DataStore`, `ApprovalStore`, `AuditStore`, and `OutboxStore`.
- **Auth** ([crypto.ts](file:///d:/AgentGate/apps/contacts-agent/src/auth/crypto.ts), [middleware.ts](file:///d:/AgentGate/apps/contacts-agent/src/auth/middleware.ts)): `scrypt` hashing, HMAC cookies, CSRF protection, and login rate limiting.
- **Tools & Orchestration** ([contacts-tools.ts](file:///d:/AgentGate/apps/contacts-agent/src/tools/contacts-tools.ts), [assistant.ts](file:///d:/AgentGate/apps/contacts-agent/src/agent/assistant.ts), [api.ts](file:///d:/AgentGate/apps/contacts-agent/src/routes/api.ts)).

---

## 4. How All Requirements & Acceptance Criteria Are Fulfilled

| Requirement / Criterion | How It Is Fulfilled |
| --- | --- |
| **No execution without approval** | `draft_followup` and `propose_followup` only create `pending` proposals; `execute_followup` only runs inside `ApprovalGate.approveAndExecute()`. |
| **Rejected actions stay unexecuted** | `ApprovalGate.reject()` marks proposals `rejected`; `approveAndExecute()` blocks any non-`pending` proposal. |
| **Unauthorized data access prevented** | `canAccessContact()` + `filterFields()` run in server code before the prompt is built; `viewer` cannot draft/propose; `sales_rep` cannot approve. |
| **Prompt-injection & failure handling** | `detectInjectionSignals()` blocks escalation attempts; `validateModelOutput()` drops extra keys; `withTimeoutAndRetry()` fails closed with audit entries. |
| **Traceable actions & decisions** | `AuditLogger` hash-chains every request, tool call, record ID, proposal, decision, and cost; `verifyAuditChain()` detects tampering. |
| **No live data or outbound sends** | 200 synthetic contacts (`synthetic: true`), permanent `SYNTHETIC DATA ONLY` banner, and `SIMULATED, NOT SENT` outbox. |
| **Documentation & deliverables** | [architecture.md](file:///d:/AgentGate/docs/architecture.md), [permissions.md](file:///d:/AgentGate/docs/permissions.md), [limitations-and-improvements.md](file:///d:/AgentGate/docs/limitations-and-improvements.md), [demo-script.md](file:///d:/AgentGate/docs/demo-script.md), [task-compliance-report.md](file:///d:/AgentGate/docs/task-compliance-report.md). |

