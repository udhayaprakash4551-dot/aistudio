import { GoogleGenAI, type Schema } from '@google/genai';
import { isGeminiConfigured, serverEnv } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';

let sharedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new AppError(
      'Gemini API key is not configured on the server.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }
  if (!sharedClient) {
    sharedClient = new GoogleGenAI({
      apiKey: serverEnv.geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedClient;
}

export function escapeXmlAttr(value: string): string {
  return value.replace(/["<>]/g, (ch) =>
    ch === '"' ? "'" : ch === '<' ? '(' : ')'
  );
}

export function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export function normalizeFingerprint(parts: string[]): string {
  return parts
    .map((p) =>
      p
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .slice(0, 120)
    )
    .join('|');
}

export function tokenizeText(text: string): Set<string> {
  const STOP_WORDS = new Set([
    'the',
    'and',
    'for',
    'that',
    'with',
    'this',
    'from',
    'have',
    'were',
    'will',
    'would',
    'could',
    'should',
    'about',
    'into',
    'their',
    'there',
    'which',
    'when',
    'what',
    'where',
    'been',
    'being',
    'also',
    'than',
    'then',
    'they',
    'them',
    'your',
    'ours',
    'does',
    'did',
    'not',
    'are',
    'was',
    'can',
  ]);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

export function jaccardOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function cosineSimilarity(a?: number[], b?: number[]): number {
  if (!a || !b || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

export async function generateStructuredProactiveJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  schema: Schema;
}): Promise<{ data: T; model: string }> {
  const client = getClient();
  const primaryModel = serverEnv.geminiDefaultModel || 'gemini-4-hydrogen';

  let response;
  try {
    response = await client.models.generateContent({
      model: primaryModel,
      contents: params.prompt,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: params.schema,
      },
    });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const msg = err instanceof Error ? err.message : String(err);

    if (status === 429 || /RESOURCE_EXHAUSTED|429/i.test(msg)) {
      throw new AppError(
        'Gemini API quota limit reached. Please wait briefly or select a billing-enabled API key in Settings > Secrets.',
        429,
        'AI_RATE_LIMITED'
      );
    }
    if (status === 503 || /UNAVAILABLE|503/i.test(msg)) {
      throw new AppError(
        'Gemini model is temporarily experiencing high demand. Please retry shortly.',
        503,
        'AI_UNAVAILABLE'
      );
    }
    if (
      status === 401 ||
      status === 403 ||
      /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)
    ) {
      throw new AppError(
        'Gemini API key authentication failed. Please verify the configured API key.',
        502,
        'AI_AUTH_ERROR'
      );
    }
    throw new AppError(
      `Gemini analysis request failed: ${msg.slice(0, 220)}`,
      502,
      'AI_UPSTREAM_ERROR'
    );
  }

  const rawText = stripJsonFences(response.text ?? '');
  if (!rawText) {
    throw new AppError(
      'Gemini returned an empty structured response.',
      502,
      'AI_EMPTY_RESPONSE'
    );
  }

  try {
    return {
      data: JSON.parse(rawText) as T,
      model: primaryModel,
    };
  } catch {
    throw new AppError(
      'Gemini returned invalid JSON for proactive analysis.',
      502,
      'AI_INVALID_JSON'
    );
  }
}
