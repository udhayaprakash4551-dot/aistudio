import type {
  GenerateContentConfig,
  GenerateContentResponse,
  GoogleGenAI,
} from '@google/genai';
import { serverEnv } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';

export const FREE_TIER_FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

const PAID_ONLY_MODELS = new Set<string>([
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
]);

// Tracks models that explicitly returned Free Tier limit: 0 for the active API key
// so subsequent calls immediately route to an eligible model without failing first.
const zeroQuotaModels = new Set<string>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractGeminiErrorDetails(error: unknown): {
  status?: number;
  message: string;
  isRateLimit: boolean;
  isFreeTierZeroLimit: boolean;
  isTransient: boolean;
  isAuthError: boolean;
  isNotFound: boolean;
  isTimeout: boolean;
} {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : undefined;

  const isTimeout = lower.includes('timeout') || lower.includes('aborted');
  const isAuthError =
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied');
  const isRateLimit =
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota');
  const isFreeTierZeroLimit =
    isRateLimit &&
    (lower.includes('limit: 0') ||
      lower.includes('free_tier') ||
      lower.includes('free tier'));
  const isNotFound = status === 404 || lower.includes('not_found');
  const isTransient =
    status === 500 ||
    status === 502 ||
    status === 503 ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset');

  return {
    status,
    message,
    isRateLimit,
    isFreeTierZeroLimit,
    isTransient,
    isAuthError,
    isNotFound,
    isTimeout,
  };
}

export function getGeminiModelCandidates(preferredModel?: string): string[] {
  const raw = [
    preferredModel?.trim() || '',
    serverEnv.geminiDefaultModel?.trim() || '',
    ...FREE_TIER_FALLBACK_MODELS,
  ].filter(Boolean);

  const unique: string[] = [];
  for (const model of raw) {
    if (!unique.includes(model)) {
      unique.push(model);
    }
  }

  const eligible = unique.filter((model) => !zeroQuotaModels.has(model));
  if (eligible.length > 0) {
    return eligible;
  }

  return [...FREE_TIER_FALLBACK_MODELS];
}

export function getEffectiveGeminiDefaultModel(): string {
  return getGeminiModelCandidates(serverEnv.geminiDefaultModel)[0] || 'gemini-4-hydrogen';
}

export function toCleanGeminiAppError(
  error: unknown,
  attemptedModel: string
): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const info = extractGeminiErrorDetails(error);

  if (info.isTimeout) {
    return new AppError(
      'The Gemini AI request timed out while analyzing your documents. Try selecting fewer documents or retrying.',
      504,
      'GEMINI_TIMEOUT'
    );
  }

  if (info.isAuthError) {
    return new AppError(
      'Gemini API authentication failed. Please check your API key in Settings > Secrets.',
      403,
      'GEMINI_AUTH_ERROR'
    );
  }

  if (info.isRateLimit) {
    const paidHint =
      PAID_ONLY_MODELS.has(attemptedModel) || info.isFreeTierZeroLimit
        ? ` The configured model "${attemptedModel}" requires a billing-enabled API key or has no remaining free-tier quota.`
        : '';
    return new AppError(
      `Gemini API quota limit reached.${paidHint} Upgrading to a paid tier increases quota—you can select a billing-enabled API key in Settings > Secrets or retry shortly.`,
      429,
      'GEMINI_RATE_LIMITED'
    );
  }

  if (info.isNotFound) {
    return new AppError(
      `Configured Gemini model "${attemptedModel}" was not found. Verify GEMINI_DEFAULT_MODEL.`,
      400,
      'GEMINI_MODEL_NOT_FOUND'
    );
  }

  if (info.isTransient) {
    return new AppError(
      'Gemini AI service is temporarily experiencing high demand. Please retry in a few seconds.',
      503,
      'GEMINI_TEMPORARY_ERROR'
    );
  }

  return new AppError(
    `Gemini AI request failed: ${info.message.slice(0, 220)}`,
    502,
    'GEMINI_API_ERROR'
  );
}

export async function generateContentWithFallback(
  client: GoogleGenAI,
  params: {
    contents: string;
    config?: GenerateContentConfig;
    preferredModel?: string;
    timeoutMs?: number;
    maxTransientRetries?: number;
  }
): Promise<{ response: GenerateContentResponse; model: string }> {
  const candidates = getGeminiModelCandidates(params.preferredModel);
  const timeoutMs = params.timeoutMs ?? 60_000;
  const maxTransientRetries = params.maxTransientRetries ?? 1;

  let lastError: unknown = null;
  let lastModel = candidates[0] || 'gemini-4-hydrogen';

  for (let idx = 0; idx < candidates.length; idx += 1) {
    const model = candidates[idx];
    lastModel = model;

    for (let attempt = 0; attempt <= maxTransientRetries; attempt += 1) {
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      try {
        const apiPromise = client.models.generateContent({
          model,
          contents: params.contents,
          config: params.config,
        });

        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(new Error('Gemini API request timeout'));
          }, timeoutMs);
        });

        const response = await Promise.race([apiPromise, timeoutPromise]);
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }

        return { response, model };
      } catch (error) {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }
        lastError = error;

        const info = extractGeminiErrorDetails(error);

        // Auth errors apply to all models; stop immediately
        if (info.isAuthError) {
          throw toCleanGeminiAppError(error, model);
        }

        // Remember paid-only / zero-quota free-tier models and immediately try next fallback
        if (info.isFreeTierZeroLimit) {
          zeroQuotaModels.add(model);
          if (idx < candidates.length - 1) {
            console.warn(
              `[Gemini] Model "${model}" has no free-tier quota; falling back to "${candidates[idx + 1]}".`
            );
            break;
          }
        }

        // On rate limit or model-not-found, immediately try next candidate model if available
        if ((info.isRateLimit || info.isNotFound) && idx < candidates.length - 1) {
          console.warn(
            `[Gemini] Model "${model}" returned ${info.status ?? 'quota/not-found'}; falling back to "${candidates[idx + 1]}".`
          );
          break;
        }

        // Retry transient/timeout errors once with brief backoff before moving to next model
        if ((info.isTransient || info.isTimeout) && attempt < maxTransientRetries) {
          const backoffMs = 700 * (attempt + 1) + Math.floor(Math.random() * 200);
          await sleep(backoffMs);
          continue;
        }

        if (info.isTransient && idx < candidates.length - 1) {
          console.warn(
            `[Gemini] Model "${model}" is temporarily unavailable; falling back to "${candidates[idx + 1]}".`
          );
          break;
        }

        break;
      }
    }
  }

  throw toCleanGeminiAppError(lastError, lastModel);
}
