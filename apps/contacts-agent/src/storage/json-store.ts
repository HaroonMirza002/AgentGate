import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ApprovalStore,
  AuditEntry,
  AuditStore,
  DataStore,
  Proposal,
  UserRecord,
  UserStore
} from '@agentgate/agent-core';
import { ContactRecord } from '../domain/schema.js';

export interface OutboxRecord {
  id: string;
  synthetic: true;
  label: 'SIMULATED, NOT SENT';
  proposalId: string;
  requesterId: string;
  approvedBy: string;
  recipientIds: string[];
  messageText: string;
  createdAt: string;
}

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch (err: any) {
    if (err?.code === 'ENOENT') return fallback;
    throw err;
  }
}

async function writeJson<T>(filePath: string, data: T): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export class JsonUserStore implements UserStore {
  constructor(private readonly filePath: string) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const users = await readJson<UserRecord[]>(this.filePath, []);
    return users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const users = await readJson<UserRecord[]>(this.filePath, []);
    return users.find((u) => u.id === id) ?? null;
  }

  async saveAll(users: UserRecord[]): Promise<void> {
    await writeJson(this.filePath, users);
  }
}

export class JsonContactStore implements DataStore<ContactRecord> {
  constructor(private readonly filePath: string) {}

  async query(_filter: Record<string, unknown>): Promise<ContactRecord[]> {
    return readJson<ContactRecord[]>(this.filePath, []);
  }

  async getById(id: string): Promise<ContactRecord | null> {
    const all = await this.query({});
    return all.find((c) => c.id === id) ?? null;
  }

  async saveAll(contacts: ContactRecord[]): Promise<void> {
    await writeJson(this.filePath, contacts);
  }
}

export class JsonApprovalStore implements ApprovalStore {
  constructor(private readonly filePath: string) {}

  async create(proposal: Proposal): Promise<void> {
    const all = await this.list();
    all.push(proposal);
    await writeJson(this.filePath, all);
  }

  async getById(id: string): Promise<Proposal | null> {
    const all = await this.list();
    return all.find((p) => p.id === id) ?? null;
  }

  async list(): Promise<Proposal[]> {
    return readJson<Proposal[]>(this.filePath, []);
  }

  async update(proposal: Proposal): Promise<void> {
    const all = await this.list();
    const idx = all.findIndex((p) => p.id === proposal.id);
    if (idx === -1) {
      throw new Error(`Proposal not found: ${proposal.id}`);
    }
    all[idx] = proposal;
    await writeJson(this.filePath, all);
  }
}

export class JsonAuditStore implements AuditStore {
  constructor(private readonly filePath: string) {}

  async append(entry: AuditEntry): Promise<void> {
    const all = await this.list();
    all.push(entry);
    await writeJson(this.filePath, all);
  }

  async list(): Promise<AuditEntry[]> {
    return readJson<AuditEntry[]>(this.filePath, []);
  }

  async getLast(): Promise<AuditEntry | null> {
    const all = await this.list();
    return all.length > 0 ? all[all.length - 1] : null;
  }
}

export class JsonOutboxStore {
  constructor(private readonly filePath: string) {}

  async append(record: OutboxRecord): Promise<void> {
    const all = await this.list();
    all.push(record);
    await writeJson(this.filePath, all);
  }

  async list(): Promise<OutboxRecord[]> {
    return readJson<OutboxRecord[]>(this.filePath, []);
  }
}

