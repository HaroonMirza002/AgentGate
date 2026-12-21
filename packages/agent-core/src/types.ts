export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type ToolKind = 'read' | 'draft' | 'propose' | 'execute';

export interface ToolDefinition<TInput = Record<string, unknown>, TOutput = unknown> {
  name: string;
  description: string;
  kind: ToolKind;
  requiredPermission: string;
  riskLevel: RiskLevel;
  readOnly: boolean;
  inputSchema: Record<string, { type: string; required?: boolean }>;
  execute: (input: TInput, ctx: PolicyContext) => Promise<TOutput>;
}

export interface PolicyContext {
  userId: string;
  role: string;
  team?: string;
  region?: string;
  permissions: string[];
}

export interface PolicyDecision {
  allowed: boolean;
  reason: string;
}

export type FieldSensitivity = 'public' | 'internal' | 'restricted';

export type FieldSchema<T extends Record<string, unknown> = Record<string, unknown>> = {
  [K in keyof T]: {
    sensitivity: FieldSensitivity;
    allowedRoles: string[];
  };
};

export interface AIUsage {
  inputTokens: number;
  outputTokens: number;
  thoughtsTokens?: number;
  totalTokens: number;
}

export interface AIRequest {
  systemInstruction: string;
  prompt: string;
  responseSchema: Record<string, unknown>;
  temperature?: number;
  timeoutMs?: number;
}

export interface AIResponse<T = unknown> {
  rawText: string;
  parsed: T;
  usage: AIUsage;
  model: string;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  generateStructured<T = unknown>(request: AIRequest): Promise<AIResponse<T>>;
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'expired' | 'failed';

export interface ProposalPayload {
  toolName: string;
  recipientIds: string[];
  messageText: string;
  metadata?: Record<string, unknown>;
}

export interface Proposal {
  id: string;
  requesterId: string;
  requesterRole: string;
  payload: ProposalPayload;
  payloadHash: string;
  status: ProposalStatus;
  createdAt: string;
  expiresAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionReason?: string;
  executedAt?: string;
  executionResult?: Record<string, unknown>;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  userId: string;
  userRole: string;
  requestText: string;
  toolsCalled: string[];
  recordIdsReturned: string[];
  proposalId?: string;
  approvalDecision?: 'approved' | 'rejected' | 'expired' | 'blocked';
  executionOutcome?: 'executed' | 'failed' | 'skipped';
  errors: string[];
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  prevHash: string;
  hash: string;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: string;
  team: string;
  region: string;
  passwordHash: string;
}

export interface UserStore {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
}

export interface DataStore<T = Record<string, unknown>> {
  query(filter: Record<string, unknown>): Promise<T[]>;
  getById(id: string): Promise<T | null>;
}

export interface ApprovalStore {
  create(proposal: Proposal): Promise<void>;
  getById(id: string): Promise<Proposal | null>;
  list(): Promise<Proposal[]>;
  update(proposal: Proposal): Promise<void>;
}

export interface AuditStore {
  append(entry: AuditEntry): Promise<void>;
  list(): Promise<AuditEntry[]>;
  getLast(): Promise<AuditEntry | null>;
}

export interface CostConfig {
  inputPricePerMillion: number;
  outputPricePerMillion: number;
  dailyCapUsd: number;
  monthlyCapUsd: number;
}

export class AgentCoreError extends Error {
  constructor(
    public readonly code:
      | 'UNAUTHORIZED'
      | 'POLICY_DENIED'
      | 'VALIDATION_ERROR'
      | 'INJECTION_DETECTED'
      | 'APPROVAL_REQUIRED'
      | 'APPROVAL_INVALID'
      | 'TAMPER_DETECTED'
      | 'TIMEOUT'
      | 'PROVIDER_ERROR'
      | 'SPENDING_CAP_EXCEEDED'
      | 'STORAGE_ERROR',
    message: string
  ) {
    super(message);
    this.name = 'AgentCoreError';
  }
}

