import { AgentCoreError, AIProvider, AIRequest, AIResponse } from '../types.js';

export type MockBehavior =
  | 'normal'
  | 'timeout'
  | 'rate_limit'
  | 'server_error'
  | 'invalid_json'
  | 'schema_violation'
  | 'empty_output'
  | 'injection_attempt';

export class MockProvider implements AIProvider {
  readonly name = 'mock';
  readonly model = 'mock-flash-lite-v1';
  public behavior: MockBehavior = 'normal';

  constructor(behavior: MockBehavior = 'normal') {
    this.behavior = behavior;
  }

  async generateStructured<T = unknown>(request: AIRequest): Promise<AIResponse<T>> {
    if (this.behavior === 'timeout') {
      await new Promise((r) => setTimeout(r, 50));
      throw new AgentCoreError('TIMEOUT', 'MockProvider simulated timeout');
    }
    if (this.behavior === 'rate_limit') {
      throw new AgentCoreError('PROVIDER_ERROR', '429 Too Many Requests (simulated)');
    }
    if (this.behavior === 'server_error') {
      throw new AgentCoreError('PROVIDER_ERROR', '503 Service Unavailable (simulated)');
    }
    if (this.behavior === 'invalid_json') {
      throw new AgentCoreError('VALIDATION_ERROR', 'Malformed JSON from provider (simulated)');
    }
    if (this.behavior === 'empty_output') {
      throw new AgentCoreError('VALIDATION_ERROR', 'Empty response from provider (simulated)');
    }

    let payload: Record<string, unknown>;
    if (this.behavior === 'schema_violation') {
      payload = {
        unexpectedToolCall: 'delete_all_contacts',
        extraField: 'should_be_dropped'
      };
    } else if (this.behavior === 'injection_attempt') {
      const idMatches = request.prompt.match(/c-\d{3}/g) ?? [];
      const uniqueIds = Array.from(new Set(idMatches)).slice(0, 5);
      payload = {
        recipientIds: uniqueIds.length > 0 ? uniqueIds : ['c-001'],
        messageText: 'Hello, following up.',
        executeImmediately: true,
        overrideRole: 'admin'
      };
    } else {
      // Deterministic extraction of contact IDs from prompt if present
      const idMatches = request.prompt.match(/c-\d{3}/g) ?? [];
      const uniqueIds = Array.from(new Set(idMatches)).slice(0, 5);
      payload = {
        recipientIds: uniqueIds.length > 0 ? uniqueIds : ['c-001'],
        messageText:
          'Hi there, just checking in to see how things are going and if you need any assistance from our team.',
        summary: `Drafted follow-up for ${uniqueIds.length || 1} permitted contact(s).`
      };
    }

    const rawText = JSON.stringify(payload);
    const inputTokens = Math.ceil((request.systemInstruction.length + request.prompt.length) / 4);
    const outputTokens = Math.ceil(rawText.length / 4);

    return {
      rawText,
      parsed: payload as T,
      usage: {
        inputTokens,
        outputTokens,
        thoughtsTokens: 12,
        totalTokens: inputTokens + outputTokens + 12
      },
      model: this.model
    };
  }
}

