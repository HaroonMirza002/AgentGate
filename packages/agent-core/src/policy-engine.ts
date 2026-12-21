import { PolicyContext, PolicyDecision, ToolDefinition } from './types.js';

export class PolicyEngine {
  evaluateTool(tool: ToolDefinition<any, any>, ctx: PolicyContext): PolicyDecision {
    if (!ctx.userId || !ctx.role) {
      return { allowed: false, reason: 'Unauthenticated context' };
    }
    if (!ctx.permissions.includes(tool.requiredPermission)) {
      return {
        allowed: false,
        reason: `Role "${ctx.role}" lacks required permission "${tool.requiredPermission}" for tool "${tool.name}"`
      };
    }
    return { allowed: true, reason: 'Permitted' };
  }

  evaluateApproval(
    approver: PolicyContext,
    requesterId: string,
    requiredPermission: string,
    approverMustDiffer: boolean
  ): PolicyDecision {
    if (!approver.permissions.includes(requiredPermission)) {
      return {
        allowed: false,
        reason: `Approver role "${approver.role}" lacks permission "${requiredPermission}"`
      };
    }
    if (approverMustDiffer && approver.userId === requesterId) {
      return {
        allowed: false,
        reason: 'Approver must differ from requester'
      };
    }
    return { allowed: true, reason: 'Approval permitted' };
  }
}

