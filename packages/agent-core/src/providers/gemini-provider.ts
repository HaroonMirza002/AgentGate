import { AgentCoreError, AIProvider, AIRequest, AIResponse } from '../types.js';

export interface GeminiProviderConfig {
  apiKey: string;
  model: string;
  thinkingLevel?: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
}

export class GeminiProvider implements AIProvider {
  readonly name = 'gemini';
  readonly model: string;
  private readonly apiKey: string;
  private readonly thinkingLevel: string;

  constructor(config: GeminiProviderConfig) {
    if (!config.apiKey) {
      throw new AgentCoreError('PROVIDER_ERROR', 'GEMINI_API_KEY is required for GeminiProvider');
    }
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.thinkingLevel = config.thinkingLevel ?? 'LOW';
  }

  async generateStructured<T = unknown>(request: AIRequest): Promise<AIResponse<T>> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const body = {
      systemInstruction: {
        parts: [{ text: request.systemInstruction }]
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: request.prompt }]
        }
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: request.responseSchema,
        temperature: request.temperature ?? 0.2,
        thinkingConfig: {
          thinkingLevel: this.thinkingLevel
        }
      }
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), request.timeoutMs ?? 15_000);

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });
    } catch (err) {
      clearTimeout(timeout);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AgentCoreError('TIMEOUT', 'Gemini API request timed out');
      }
      throw new AgentCoreError('PROVIDER_ERROR', `Network error calling Gemini API: ${String(err)}`);
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new AgentCoreError(
        'PROVIDER_ERROR',
        `Gemini API returned HTTP ${res.status}: ${errText.slice(0, 200)}`
      );
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        thoughtsTokenCount?: number;
        totalTokenCount?: number;
      };
    };

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new AgentCoreError('VALIDATION_ERROR', 'Gemini API returned empty content');
    }

    let parsed: T;
    try {
      parsed = JSON.parse(rawText) as T;
    } catch {
      throw new AgentCoreError('VALIDATION_ERROR', 'Gemini API returned invalid JSON');
    }

    const usage = {
      inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
      thoughtsTokens: data.usageMetadata?.thoughtsTokenCount ?? 0,
      totalTokens: data.usageMetadata?.totalTokenCount ?? 0
    };

    return {
      rawText,
      parsed,
      usage,
      model: this.model
    };
  }
}

