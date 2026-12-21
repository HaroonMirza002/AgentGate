import { AgentCoreError, ToolKind } from './types.js';

export interface ResilienceOptions {
  timeoutMs: number;
  maxRetries: number;
  kind: ToolKind;
}

/**
 * Wraps an async operation with a timeout and optional retries.
 * Retries are ONLY permitted for 'read' and 'draft' operations, NEVER for 'propose' or 'execute'.
 */
export async function withTimeoutAndRetry<T>(
  fn: () => Promise<T>,
  options: ResilienceOptions
): Promise<T> {
  const allowedRetries = options.kind === 'read' || options.kind === 'draft' ? options.maxRetries : 0;
  let lastError: unknown;

  for (let attempt = 0; attempt <= allowedRetries; attempt++) {
    try {
      return await runWithTimeout(fn, options.timeoutMs);
    } catch (err) {
      lastError = err;
      if (attempt === allowedRetries) {
        break;
      }
    }
  }

  if (lastError instanceof AgentCoreError) {
    throw lastError;
  }
  throw new AgentCoreError(
    'PROVIDER_ERROR',
    lastError instanceof Error ? lastError.message : 'Unknown error'
  );
}

function runWithTimeout<T>(fn: () => Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new AgentCoreError('TIMEOUT', `Operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    fn()
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

