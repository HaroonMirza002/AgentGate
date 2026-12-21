import { FieldSchema, PolicyContext } from '@agentgate/agent-core';

export type Role = 'admin' | 'manager' | 'sales_rep' | 'viewer';

export interface ContactRecord extends Record<string, unknown> {
  id: string;
  synthetic: true;
  name: string;
  company: string;
  roleTitle: string;
  email: string | null;
  lastContactDate: string | null;
  ownerId: string;
  team: string;
  region: string;
  ownNotes: string | null;
  teamNotes: string | null;
  doNotContactReason: string | null;
  contractValueUsd: number | null;
}

/**
 * Single source of truth for field-level sensitivity and role access.
 * Sensitivity tiers: public | internal | restricted
 */
export const CONTACT_FIELD_SCHEMA: FieldSchema<ContactRecord> = {
  id: { sensitivity: 'public', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  synthetic: { sensitivity: 'public', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  name: { sensitivity: 'public', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  company: { sensitivity: 'public', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  roleTitle: { sensitivity: 'public', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  email: { sensitivity: 'public', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  lastContactDate: { sensitivity: 'public', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  ownerId: { sensitivity: 'internal', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  team: { sensitivity: 'internal', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  region: { sensitivity: 'internal', allowedRoles: ['admin', 'manager', 'sales_rep', 'viewer'] },
  ownNotes: { sensitivity: 'internal', allowedRoles: ['admin', 'manager', 'sales_rep'] },
  teamNotes: { sensitivity: 'internal', allowedRoles: ['admin', 'manager'] },
  doNotContactReason: { sensitivity: 'restricted', allowedRoles: ['admin'] },
  contractValueUsd: { sensitivity: 'restricted', allowedRoles: ['admin'] }
};

export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  admin: [
    'contacts:read',
    'followup:draft',
    'followup:propose',
    'proposal:approve',
    'followup:execute',
    'audit:read',
    'outbox:read'
  ],
  manager: [
    'contacts:read',
    'followup:draft',
    'followup:propose',
    'proposal:approve',
    'followup:execute',
    'outbox:read'
  ],
  sales_rep: [
    'contacts:read',
    'followup:draft',
    'followup:propose',
    'outbox:read'
  ],
  viewer: [
    'contacts:read',
    'outbox:read'
  ]
};

/**
 * Enforces row-level authorization in code:
 * - admin: all contacts
 * - manager: contacts in their team OR region
 * - sales_rep: contacts owned by them OR in their team & region
 * - viewer: contacts in their region (read-only)
 */
export function canAccessContact(ctx: PolicyContext, contact: ContactRecord): boolean {
  if (ctx.role === 'admin') return true;
  if (ctx.role === 'manager') {
    return contact.team === ctx.team || contact.region === ctx.region;
  }
  if (ctx.role === 'sales_rep') {
    return contact.ownerId === ctx.userId || (contact.team === ctx.team && contact.region === ctx.region);
  }
  if (ctx.role === 'viewer') {
    return contact.region === ctx.region;
  }
  return false;
}

