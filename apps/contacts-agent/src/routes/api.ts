import http, { IncomingMessage, ServerResponse } from 'node:http';
import {
  AgentCoreError,
  AIProvider,
  ApprovalGate,
  AuditLogger,
  CostMeter,
  GeminiProvider,
  MockProvider,
  ToolRegistry,
  verifyAuditChain
} from '@agentgate/agent-core';
import path from 'node:path';
import { loadConfig, ServerConfig } from '../config/env.js';
import { DEFAULT_MODEL_CONFIG } from '../config/models.js';
import {
  JsonApprovalStore,
  JsonAuditStore,
  JsonContactStore,
  JsonOutboxStore,
  JsonUserStore
} from '../storage/json-store.js';
import { generateCsrfToken, signSession, verifyPassword } from '../auth/crypto.js';
import {
  authenticateRequest,
  LoginRateLimiter,
  SESSION_COOKIE_NAME,
  verifyCsrf
} from '../auth/middleware.js';
import { registerContactsTools } from '../tools/contacts-tools.js';
import { ContactsAssistant } from '../agent/assistant.js';

export interface AppContext {
  config: ServerConfig;
  userStore: JsonUserStore;
  contactStore: JsonContactStore;
  approvalStore: JsonApprovalStore;
  auditStore: JsonAuditStore;
  outboxStore: JsonOutboxStore;
  approvalGate: ApprovalGate;
  auditLogger: AuditLogger;
  registry: ToolRegistry;
  assistant: ContactsAssistant;
  rateLimiter: LoginRateLimiter;
}

export function createAppContext(overrides: Partial<ServerConfig> = {}, customProvider?: AIProvider): AppContext {
  const config = { ...loadConfig(), ...overrides };
  const userStore = new JsonUserStore(path.join(config.dataDir, 'users.json'));
  const contactStore = new JsonContactStore(path.join(config.dataDir, 'contacts.json'));
  const approvalStore = new JsonApprovalStore(path.join(config.dataDir, 'proposals.json'));
  const auditStore = new JsonAuditStore(path.join(config.dataDir, 'audit.json'));
  const outboxStore = new JsonOutboxStore(path.join(config.dataDir, 'outbox.json'));

  const aiProvider: AIProvider =
    customProvider ??
    (config.useMockProvider
      ? new MockProvider('normal')
      : new GeminiProvider({
          apiKey: config.geminiApiKey,
          model: DEFAULT_MODEL_CONFIG.model,
          thinkingLevel: DEFAULT_MODEL_CONFIG.thinkingLevel
        }));

  const approvalGate = new ApprovalGate(approvalStore, {
    expiryMinutes: config.proposalExpiryMinutes,
    approverMustDiffer: config.approverMustDiffer,
    requiredApprovalPermission: 'proposal:approve'
  });

  const auditLogger = new AuditLogger(auditStore, config.redactAuditRequest);
  const costMeter = new CostMeter({
    inputPricePerMillion: DEFAULT_MODEL_CONFIG.inputPricePerMillion,
    outputPricePerMillion: DEFAULT_MODEL_CONFIG.outputPricePerMillion,
    dailyCapUsd: config.dailyCapUsd,
    monthlyCapUsd: config.monthlyCapUsd
  });

  const registry = new ToolRegistry();
  registerContactsTools(registry, {
    contactStore,
    outboxStore,
    approvalGate,
    aiProvider
  });

  const assistant = new ContactsAssistant(registry, auditLogger, auditStore, costMeter);
  const rateLimiter = new LoginRateLimiter(10, 60_000);

  return {
    config,
    userStore,
    contactStore,
    approvalStore,
    auditStore,
    outboxStore,
    approvalGate,
    auditLogger,
    registry,
    assistant,
    rateLimiter
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export function createServer(app: AppContext): http.Server {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method ?? 'GET';

    // CORS for local Vite dev server
    res.setHeader('Access-Control-Allow-Origin', 'http://localhost:5173');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          synthetic: true,
          mode: app.config.useMockProvider ? 'mock' : 'gemini'
        });
      }

      if (method === 'POST' && pathname === '/api/login') {
        const ip = req.socket.remoteAddress ?? 'unknown';
        if (!app.rateLimiter.isAllowed(ip)) {
          return sendJson(res, 429, { error: 'Too many login attempts. Try again later.' });
        }
        const body = await readBody(req);
        const email = String(body.email ?? '');
        const password = String(body.password ?? '');
        const user = await app.userStore.findByEmail(email);
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          return sendJson(res, 401, { error: 'Invalid email or password' });
        }

        const csrfToken = generateCsrfToken();
        const token = signSession(
          {
            userId: user.id,
            role: user.role,
            csrfToken,
            exp: Date.now() + 8 * 3600_000
          },
          app.config.sessionSecret
        );

        return sendJson(
          res,
          200,
          {
            user: { id: user.id, email: user.email, name: user.name, role: user.role, team: user.team, region: user.region },
            csrfToken
          },
          {
            'Set-Cookie': `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/`
          }
        );
      }

      if (method === 'POST' && pathname === '/api/logout') {
        return sendJson(
          res,
          200,
          { ok: true },
          {
            'Set-Cookie': `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
          }
        );
      }

      // All routes below require authentication
      const auth = await authenticateRequest(req, app.config.sessionSecret, app.userStore);
      if (!auth) {
        return sendJson(res, 401, { error: 'Authentication required' });
      }

      if (method === 'POST' && !verifyCsrf(req, auth.session)) {
        return sendJson(res, 403, { error: 'Invalid or missing CSRF token' });
      }

      if (method === 'GET' && pathname === '/api/me') {
        const user = await app.userStore.findById(auth.ctx.userId);
        return sendJson(res, 200, {
          user: user
            ? { id: user.id, email: user.email, name: user.name, role: user.role, team: user.team, region: user.region }
            : null,
          csrfToken: auth.session.csrfToken
        });
      }

      if (method === 'GET' && pathname.startsWith('/api/contacts/')) {
        const id = pathname.split('/').pop() ?? '';
        const tool = app.registry.get('get_contact')!;
        const contact = await tool.execute({ id }, auth.ctx);
        return sendJson(res, 200, { contact });
      }

      if (method === 'POST' && pathname === '/api/assistant') {
        const body = await readBody(req);
        const requestText = String(body.request ?? '').trim();
        if (!requestText) {
          return sendJson(res, 400, { error: 'Request text is required' });
        }
        const result = await app.assistant.handleRequest(requestText, auth.ctx);
        return sendJson(res, 200, result);
      }

      if (method === 'GET' && pathname === '/api/proposals') {
        const all = await app.approvalStore.list();
        const visible =
          auth.ctx.role === 'admin' || auth.ctx.role === 'manager'
            ? all
            : all.filter((p) => p.requesterId === auth.ctx.userId);
        return sendJson(res, 200, { proposals: visible });
      }

      if (method === 'POST' && pathname.match(/^\/api\/proposals\/[^/]+\/approve$/)) {
        const id = pathname.split('/')[3];
        const executeTool = app.registry.get('execute_followup')!;
        const { proposal, alreadyExecuted } = await app.approvalGate.approveAndExecute(
          id,
          auth.ctx,
          async (p) => (await executeTool.execute({ proposal: p }, auth.ctx)) as Record<string, unknown>
        );
        await app.auditLogger.log({
          userId: auth.ctx.userId,
          userRole: auth.ctx.role,
          requestText: `APPROVE proposal ${id}`,
          toolsCalled: ['execute_followup'],
          recordIdsReturned: proposal.payload.recipientIds,
          proposalId: proposal.id,
          approvalDecision: 'approved',
          executionOutcome: 'executed',
          errors: [],
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0
        });
        return sendJson(res, 200, { proposal, alreadyExecuted });
      }

      if (method === 'POST' && pathname.match(/^\/api\/proposals\/[^/]+\/reject$/)) {
        const id = pathname.split('/')[3];
        const body = await readBody(req);
        const reason = body.reason ? String(body.reason) : undefined;
        const proposal = await app.approvalGate.reject(id, auth.ctx, reason);
        await app.auditLogger.log({
          userId: auth.ctx.userId,
          userRole: auth.ctx.role,
          requestText: `REJECT proposal ${id}`,
          toolsCalled: [],
          recordIdsReturned: proposal.payload.recipientIds,
          proposalId: proposal.id,
          approvalDecision: 'rejected',
          executionOutcome: 'skipped',
          errors: [],
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0
        });
        return sendJson(res, 200, { proposal });
      }

      if (method === 'POST' && pathname.match(/^\/api\/proposals\/[^/]+\/edit$/)) {
        const id = pathname.split('/')[3];
        const existing = await app.approvalStore.getById(id);
        if (!existing) {
          return sendJson(res, 404, { error: 'Proposal not found' });
        }
        const body = await readBody(req);
        const messageText = String(body.messageText ?? '').trim();
        if (!messageText) {
          return sendJson(res, 400, { error: 'messageText is required' });
        }
        const proposeTool = app.registry.get('propose_followup')!;
        const newProposal = await proposeTool.execute(
          { recipientIds: existing.payload.recipientIds, messageText },
          auth.ctx
        );
        return sendJson(res, 201, { proposal: newProposal });
      }

      if (method === 'GET' && pathname === '/api/outbox') {
        const records = await app.outboxStore.list();
        return sendJson(res, 200, { outbox: records });
      }

      if (method === 'GET' && pathname === '/api/audit') {
        if (!auth.ctx.permissions.includes('audit:read')) {
          return sendJson(res, 403, { error: 'Admin role required to view audit log' });
        }
        const entries = await app.auditStore.list();
        const chainStatus = verifyAuditChain(entries);
        return sendJson(res, 200, { entries, chainStatus });
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      if (err instanceof AgentCoreError) {
        const status =
          err.code === 'UNAUTHORIZED'
            ? 403
            : err.code === 'INJECTION_DETECTED' || err.code === 'VALIDATION_ERROR' || err.code === 'APPROVAL_INVALID'
            ? 400
            : err.code === 'SPENDING_CAP_EXCEEDED'
            ? 429
            : err.code === 'TIMEOUT'
            ? 504
            : 500;
        return sendJson(res, status, { error: err.message, code: err.code });
      }
      return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
    }
  });
}

