export interface ModelPricing {
  model: string;
  inputPricePerMillion: number;
  outputPricePerMillion: number;
  thinkingLevel: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
}

/**
 * Single config file for model name and per-million token prices.
 * Default: gemini-3.1-flash-lite
 */
export const DEFAULT_MODEL_CONFIG: ModelPricing = {
  model: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  inputPricePerMillion: 0.1,
  outputPricePerMillion: 0.4,
  thinkingLevel: 'LOW'
};

