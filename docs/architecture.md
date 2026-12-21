# AgentGate Architecture

## Component Diagram
```mermaid
flowchart LR
  Web["apps/web (React 18 + Vite)"] -->|Cookie + CSRF| Server["apps/contacts-agent (Node.js)"]
  Server --> Core["packages/agent-core"]
  Core --> Policy["PolicyEngine & FieldFilter"]
  Core --> Defense["PromptDefense & SchemaValidator"]
  Core --> Gate["ApprovalGate (SHA-256)"]
  Core --> Audit["AuditLogger (Hash Chain)"]
  Core --> Provider["AIProvider (Mock / Gemini)"]
  Server --> Store["JSON Stores (Users, Contacts, Proposals, Outbox, Audit)"]
```

## Permission & Approval Flow
```mermaid
sequenceDiagram
  participant U as User
  participant S as Server (contacts-agent)
  participant F as FieldFilter & Policy
  participant AI as AIProvider
  participant G as ApprovalGate
  participant O as Simulated Outbox

  U->>S: Plain-language request
  S->>F: Enforce role, row, and field filters
  F-->>S: Permitted fields only
  S->>AI: Delimited prompt + strict JSON schema
  AI-->>S: Typed draft proposal
  S->>G: Store pending proposal + SHA-256 hash
  S-->>U: Show pending proposal (no execution)
  U->>G: Approver clicks Approve
  G->>G: Verify hash, expiry, role, and non-replay
  G->>O: Execute once -> SIMULATED, NOT SENT
```

