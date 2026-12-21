import { IncomingMessage } from 'node:http';
import { PolicyContext, UserStore } from '@agentgate/agent-core';
import { ROLE_PERMISSIONS, Role } from '../domain/schema.js';
import { SessionPayload, verifySession } from './crypto.js';

export const SESSION_COOKIE_NAME = 'ag_session';

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie ?? '';
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      result[k] = decodeURIComponent(v);
    }
  }
  return result;
}

export async function authenticateRequest(
  req: IncomingMessage,
  secret: string,
  userStore: UserStore
): Promise<{ session: SessionPayload; ctx: PolicyContext } | null> {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  const session = verifySession(token, secret);
  if (!session) return null;

  const user = await userStore.findById(session.userId);
  if (!user) return null;

  const role = user.role as Role;
  const ctx: PolicyContext = {
    userId: user.id,
    role: user.role,
    team: user.team,
    region: user.region,
    permissions: ROLE_PERMISSIONS[role] ?? []
  };

  return { session, ctx };
}

export function verifyCsrf(req: IncomingMessage, session: SessionPayload): boolean {
  const header = req.headers['x-csrf-token'];
  return typeof header === 'string' && header === session.csrfToken;
}

export class LoginRateLimiter {
  private readonly attempts = new Map<string, number[]>();

  constructor(
    private readonly maxAttempts = 5,
    private readonly windowMs = 60_000
  ) {}

  isAllowed(key: string): boolean {
    const now = Date.now();
    const list = (this.attempts.get(key) ?? []).filter((ts) => now - ts < this.windowMs);
    if (list.length >= this.maxAttempts) {
      this.attempts.set(key, list);
      return false;
    }
    list.push(now);
    this.attempts.set(key, list);
    return true;
  }
}

