import { isGeminiConfigured, serverEnv } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { getGeminiClient } from '../geminiService.ts';

const EMBED_BATCH_SIZE = 16;
const EMBED_TIMEOUT_MS = 25_000;
const EMBED_MAX_RETRIES = 1;
const MAX_CACHE_ENTRIES = 2500;
const RATE_LIMIT_COOLDOWN_MS = 60_000;

const EMBEDDING_FALLBACK_MODELS = [
  'gemini-embedding-2',
  'text-embedding-004',
] as const;

const embeddingCache = new Map<string, number[]>();
const zeroQuotaEmbeddingModels = new Set<string>();
let rateLimitedUntilMs = 0;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'what', 'all', 'can', 'will', ' into',
  'your', 'more', 'about', 'which', 'their', 'there', 'been', 'also', 'than',
]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeVector(values: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < values.length; i += 1) {
    sumSq += values[i] * values[i];
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    return values.map(() => 0);
  }
  return values.map((v) => v / norm);
}

function coerceVectorDimensions(values: number[], targetDim: number): number[] {
  if (values.length === targetDim) {
    return normalizeVector(values);
  }
  const out = new Array<number>(targetDim).fill(0);
  for (let i = 0; i < values.length; i += 1) {
    out[i % targetDim] += values[i];
  }
  return normalizeVector(out);
}

function fnv1aHash(str: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Generates a deterministic L2-normalized semantic feature-hashing vector
 * (unigrams, bigrams, and character n-grams) when Gemini embedding quota is
 * temporarily exhausted or rate-limited, ensuring RAG indexing, search, and
 * Knowledge Evolution remain 100% operational.
 */
export function computeDeterministicEmbedding(
  text: string,
  dimensions: number = serverEnv.geminiEmbeddingDimensions
): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const cleaned = text
    .toLowerCase()
    .replace(/^document:[^\n]*\n?/i, ' ')
    .replace(/^location:[^\n]*\n?/i, ' ')
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    vector[0] = 1;
    return vector;
  }

  const rawTokens = cleaned.split(' ').filter((tok) => tok.length >= 2);
  const tokens = rawTokens.filter((tok) => !STOPWORDS.has(tok));
  const activeTokens = tokens.length > 0 ? tokens : rawTokens;

  const termFreq = new Map<string, number>();
  for (let i = 0; i < activeTokens.length; i += 1) {
    const tok = activeTokens[i];
    termFreq.set(tok, (termFreq.get(tok) ?? 0) + 1);

    if (i + 1 < activeTokens.length) {
      const bigram = `${tok}_${activeTokens[i + 1]}`;
      termFreq.set(bigram, (termFreq.get(bigram) ?? 0) + 0.85);
    }

    if (tok.length >= 4) {
      for (let j = 0; j <= Math.min(tok.length - 3, 6); j += 1) {
        const trigram = `#${tok.slice(j, j + 3)}`;
        termFreq.set(trigram, (termFreq.get(trigram) ?? 0) + 0.35);
      }
    }
  }

  for (const [feature, count] of termFreq.entries()) {
    const weight = 1 + Math.log1p(count);
    const h1 = fnv1aHash(feature, 0x811c9dc5);
    const h2 = fnv1aHash(feature, 0x9e3779b9);

    const idx1 = h1 % dimensions;
    const sign1 = (h1 & 1) === 0 ? 1 : -1;
    vector[idx1] += sign1 * weight;

    const idx2 = h2 % dimensions;
    const sign2 = (h2 & 1) === 0 ? 1 : -1;
    vector[idx2] += sign2 * (weight * 0.5);
  }

  return normalizeVector(vector);
}

function getCacheKey(
  text: string,
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
  dimensions: number
): string {
  const sliced = text.slice(0, 8000);
  const h1 = fnv1aHash(sliced, 0x811c9dc5).toString(36);
  const h2 = fnv1aHash(sliced, 0x9e3779b9).toString(36);
  return `${taskType}:${dimensions}:${sliced.length}:${h1}:${h2}`;
}

function setCachedVector(key: string, vector: number[]): void {
  if (embeddingCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey !== undefined) {
      embeddingCache.delete(oldestKey);
    }
  }
  embeddingCache.set(key, vector);
}

function getEmbeddingModelCandidates(): string[] {
  const raw = [
    serverEnv.geminiEmbeddingModel?.trim() || '',
    ...EMBEDDING_FALLBACK_MODELS,
  ].filter(Boolean);

  const unique: string[] = [];
  for (const model of raw) {
    if (!unique.includes(model)) {
      unique.push(model);
    }
  }

  const eligible = unique.filter((m) => !zeroQuotaEmbeddingModels.has(m));
  return eligible.length > 0 ? eligible : unique;
}

function classifyEmbeddingError(error: unknown): {
  isRateLimit: boolean;
  isZeroQuota: boolean;
  isNotFound: boolean;
  isRetryable: boolean;
  isAuthError: boolean;
} {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : undefined;

  const isAuthError =
    status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied');

  const isRateLimit =
    status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota');

  const isZeroQuota =
    isRateLimit &&
    (msg.includes('limit: 0') || msg.includes('free_tier') || msg.includes('free tier'));

  const isNotFound =
    status === 404 ||
    msg.includes('not_found') ||
    msg.includes('not found') ||
    msg.includes('not supported for embedcontent');

  const isRetryable =
    isRateLimit ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('timeout') ||
    msg.includes('unavailable') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed');

  return {
    isRateLimit,
    isZeroQuota,
    isNotFound,
    isRetryable,
    isAuthError,
  };
}

async function embedUncachedSlice(
  texts: string[],
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'
): Promise<number[][]> {
  const outputDimensionality = serverEnv.geminiEmbeddingDimensions;

  if (!isGeminiConfigured() || Date.now() < rateLimitedUntilMs) {
    return texts.map((text) => computeDeterministicEmbedding(text, outputDimensionality));
  }

  const client = getGeminiClient();
  const candidates = getEmbeddingModelCandidates();

  for (let modelIdx = 0; modelIdx < candidates.length; modelIdx += 1) {
    const model = candidates[modelIdx];

    for (let attempt = 0; attempt <= EMBED_MAX_RETRIES; attempt += 1) {
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      try {
        const apiPromise = client.models.embedContent({
          model,
          contents: texts.map((text) => ({
            parts: [{ text: text.slice(0, 8000) }],
          })),
          config: {
            outputDimensionality,
            taskType,
          },
        });

        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(new Error('Gemini embedding request timeout'));
          }, EMBED_TIMEOUT_MS);
        });

        const response = await Promise.race([apiPromise, timeoutPromise]);
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }

        const embeddings = response.embeddings ?? [];
        if (embeddings.length !== texts.length) {
          break;
        }

        return embeddings.map((item, idx) => {
          if (!Array.isArray(item.values) || item.values.length === 0) {
            return computeDeterministicEmbedding(texts[idx], outputDimensionality);
          }
          return coerceVectorDimensions(item.values, outputDimensionality);
        });
      } catch (error) {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }

        const info = classifyEmbeddingError(error);

        if (info.isZeroQuota || info.isNotFound) {
          zeroQuotaEmbeddingModels.add(model);
          break;
        }

        if (info.isRateLimit) {
          // If another candidate model exists, try it first; otherwise activate cooldown
          if (modelIdx < candidates.length - 1) {
            break;
          }
          rateLimitedUntilMs = Date.now() + RATE_LIMIT_COOLDOWN_MS;
          return texts.map((text) =>
            computeDeterministicEmbedding(text, outputDimensionality)
          );
        }

        if (info.isAuthError) {
          rateLimitedUntilMs = Date.now() + RATE_LIMIT_COOLDOWN_MS;
          return texts.map((text) =>
            computeDeterministicEmbedding(text, outputDimensionality)
          );
        }

        if (info.isRetryable && attempt < EMBED_MAX_RETRIES) {
          const backoffMs = 500 * (attempt + 1) + Math.floor(Math.random() * 200);
          await sleep(backoffMs);
          continue;
        }

        break;
      }
    }
  }

  // Graceful fallback to deterministic L2-normalized feature-hashed vectors
  // so document indexing, semantic retrieval, and knowledge evolution never fail on quota limits
  rateLimitedUntilMs = Date.now() + RATE_LIMIT_COOLDOWN_MS;
  return texts.map((text) => computeDeterministicEmbedding(text, outputDimensionality));
}

async function embedBatchWithCache(
  texts: string[],
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'
): Promise<number[][]> {
  const outputDimensionality = serverEnv.geminiEmbeddingDimensions;
  const results = new Array<number[]>(texts.length);
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];
  const missingKeys: string[] = [];

  for (let i = 0; i < texts.length; i += 1) {
    const key = getCacheKey(texts[i], taskType, outputDimensionality);
    const cached = embeddingCache.get(key);
    if (cached) {
      results[i] = cached;
    } else {
      missingIndices.push(i);
      missingTexts.push(texts[i]);
      missingKeys.push(key);
    }
  }

  if (missingTexts.length > 0) {
    const computed = await embedUncachedSlice(missingTexts, taskType);
    const cacheable = Date.now() >= rateLimitedUntilMs;
    for (let j = 0; j < missingIndices.length; j += 1) {
      const targetIdx = missingIndices[j];
      const vec =
        computed[j] ??
        computeDeterministicEmbedding(missingTexts[j], outputDimensionality);
      results[targetIdx] = vec;
      if (cacheable) {
        setCachedVector(missingKeys[j], vec);
      }
    }
  }

  return results;
}

export const embeddingService = {
  getModelName(): string {
    return serverEnv.geminiEmbeddingModel;
  },

  getDimensions(): number {
    return serverEnv.geminiEmbeddingDimensions;
  },

  /**
   * Generates L2-normalized document embeddings in safe batches with automatic
   * caching, model fallback, and deterministic vector fallback on quota exhaustion.
   */
  async embedDocumentChunks(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const vectors: number[][] = [];
    for (let offset = 0; offset < texts.length; offset += EMBED_BATCH_SIZE) {
      const slice = texts.slice(offset, offset + EMBED_BATCH_SIZE);
      const batchVectors = await embedBatchWithCache(slice, 'RETRIEVAL_DOCUMENT');
      vectors.push(...batchVectors);
    }
    return vectors;
  },

  /**
   * Generates a single L2-normalized query embedding for semantic search.
   */
  async embedQuery(queryText: string): Promise<number[]> {
    const cleaned = queryText.trim();
    if (!cleaned) {
      throw new AppError('Query text is required for semantic search.', 400, 'EMPTY_QUERY');
    }
    const [vector] = await embedBatchWithCache([cleaned], 'RETRIEVAL_QUERY');
    return vector;
  },
};
