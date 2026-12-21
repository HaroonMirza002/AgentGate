import path from 'node:path';

export interface ServerConfig {
  port: number;
  dataDir: string;
  sessionSecret: string;
  geminiApiKey: string;
  useMockProvider: boolean;
  approverMustDiffer: boolean;
  proposalExpiryMinutes: number;
  dailyCapUsd: number;
  monthlyCapUsd: number;
  redactAuditRequest: boolean;
}

export function loadConfig(): ServerConfig {
  try {
    process.loadEnvFile?.(path.resolve(process.cwd(), '.env'));
  } catch {
    // .env is optional
  }
  return {
    port: Number(process.env.PORT ?? 4000),
    dataDir: process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data'),
    sessionSecret: process.env.SESSION_SECRET ?? 'dev-only-synthetic-secret-change-me',
    geminiApiKey: process.env.GEMINI_API_KEY ?? '',
    useMockProvider: process.env.USE_MOCK_PROVIDER === 'true' || !process.env.GEMINI_API_KEY,
    approverMustDiffer: process.env.APPROVER_MUST_DIFFER !== 'false',
    proposalExpiryMinutes: Number(process.env.PROPOSAL_EXPIRY_MINUTES ?? 15),
    dailyCapUsd: Number(process.env.DAILY_CAP_USD ?? 1.0),
    monthlyCapUsd: Number(process.env.MONTHLY_CAP_USD ?? 10.0),
    redactAuditRequest: process.env.REDACT_AUDIT_REQUEST === 'true'
  };
}

