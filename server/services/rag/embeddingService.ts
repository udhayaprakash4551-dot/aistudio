import { serverEnv } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { getGeminiClient } from '../geminiService.ts';

const EMBED_BATCH_SIZE = 16;
const EMBED_TIMEOUT_MS = 45_000;
const EMBED_MAX_RETRIES = 2;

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

function isRetryableEmbeddingError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : undefined;
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('timeout') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('unavailable') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed')
  );
}

async function embedBatch(
  texts: string[],
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'
): Promise<number[][]> {
  const client = getGeminiClient();
  const model = serverEnv.geminiEmbeddingModel;
  const outputDimensionality = serverEnv.geminiEmbeddingDimensions;

  let lastError: unknown = null;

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
        throw new AppError(
          `Embedding service returned ${embeddings.length} vector(s) for ${texts.length} input chunk(s).`,
          502,
          'EMBEDDING_COUNT_MISMATCH'
        );
      }

      return embeddings.map((item, idx) => {
        if (!Array.isArray(item.values) || item.values.length === 0) {
          throw new AppError(
            `Empty embedding vector returned at batch index ${idx}.`,
            502,
            'EMPTY_EMBEDDING_VECTOR'
          );
        }
        return normalizeVector(item.values);
      });
    } catch (error) {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
      lastError = error;

      if (error instanceof AppError) {
        throw error;
      }

      if (!isRetryableEmbeddingError(error) || attempt === EMBED_MAX_RETRIES) {
        const message = error instanceof Error ? error.message : String(error);
        const lower = message.toLowerCase();
        if (lower.includes('timeout')) {
          throw new AppError(
            'Gemini embedding request timed out. Please retry.',
            504,
            'EMBEDDING_TIMEOUT'
          );
        }
        if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
          throw new AppError(
            'Gemini embedding rate limit or quota reached. Please retry shortly.',
            429,
            'EMBEDDING_RATE_LIMITED'
          );
        }
        throw new AppError(
          `Failed to generate Gemini embeddings (${model}): ${message.slice(0, 220)}`,
          502,
          'EMBEDDING_API_ERROR'
        );
      }

      const backoffMs = 600 * (attempt + 1) + Math.floor(Math.random() * 250);
      await sleep(backoffMs);
    }
  }

  throw new AppError(
    `Embedding generation failed: ${lastError instanceof Error ? lastError.message : 'Unknown error'}`,
    502,
    'EMBEDDING_API_ERROR'
  );
}

export const embeddingService = {
  getModelName(): string {
    return serverEnv.geminiEmbeddingModel;
  },

  getDimensions(): number {
    return serverEnv.geminiEmbeddingDimensions;
  },

  /**
   * Generates L2-normalized Gemini document embeddings in safe batches.
   */
  async embedDocumentChunks(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const vectors: number[][] = [];
    for (let offset = 0; offset < texts.length; offset += EMBED_BATCH_SIZE) {
      const slice = texts.slice(offset, offset + EMBED_BATCH_SIZE);
      const batchVectors = await embedBatch(slice, 'RETRIEVAL_DOCUMENT');
      vectors.push(...batchVectors);
    }
    return vectors;
  },

  /**
   * Generates a single L2-normalized Gemini query embedding for semantic search.
   */
  async embedQuery(queryText: string): Promise<number[]> {
    const cleaned = queryText.trim();
    if (!cleaned) {
      throw new AppError('Query text is required for semantic search.', 400, 'EMPTY_QUERY');
    }
    const [vector] = await embedBatch([cleaned], 'RETRIEVAL_QUERY');
    return vector;
  },
};
