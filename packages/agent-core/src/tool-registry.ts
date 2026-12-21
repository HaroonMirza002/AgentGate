import { AgentCoreError, ToolDefinition } from './types.js';

export class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition<any, any>>();

  register<TInput, TOutput>(tool: ToolDefinition<TInput, TOutput>): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool already registered: ${tool.name}`);
    }
    this.tools.set(tool.name, tool);
  }

  get(name: string): ToolDefinition<any, any> | undefined {
    return this.tools.get(name);
  }

  list(): ToolDefinition<any, any>[] {
    return Array.from(this.tools.values());
  }

  validateInput(tool: ToolDefinition<any, any>, input: Record<string, unknown>): void {
    for (const [key, spec] of Object.entries(tool.inputSchema)) {
      const val = input[key];
      if (spec.required && (val === undefined || val === null || val === '')) {
        throw new AgentCoreError('VALIDATION_ERROR', `Missing required field "${key}" for tool "${tool.name}"`);
      }
      if (val !== undefined && val !== null) {
        if (spec.type === 'array' && !Array.isArray(val)) {
          throw new AgentCoreError('VALIDATION_ERROR', `Field "${key}" must be an array`);
        } else if (spec.type !== 'array' && typeof val !== spec.type) {
          throw new AgentCoreError('VALIDATION_ERROR', `Field "${key}" must be of type ${spec.type}`);
        }
      }
    }
  }
}

