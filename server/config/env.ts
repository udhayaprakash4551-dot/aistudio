import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const parsedPort = Number.parseInt(process.env.PORT ?? '3000', 10);
const parsedMaxMb = Number.parseInt(process.env.MAX_FILE_SIZE_MB ?? '25', 10);

function readFirebaseProjectIdFromConfig(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      return '';
    }
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const configFirebaseProjectId = readFirebaseProjectIdFromConfig();
const envFirebaseProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || '';
const hasCompleteClientEnvOverride = Boolean(
  process.env.VITE_FIREBASE_API_KEY?.trim() &&
    process.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() &&
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() &&
    process.env.VITE_FIREBASE_APP_ID?.trim()
);
const viteEnvProjectId = process.env.VITE_FIREBASE_PROJECT_ID?.trim() || '';

// Match frontend (src/config/firebase.ts) precedence: honor an atomic VITE_FIREBASE_*
// override when all 4 core client vars are configured, otherwise use
// firebase-applet-config.json as the single canonical source of truth.
const resolvedFirebaseProjectId = hasCompleteClientEnvOverride
  ? envFirebaseProjectId || viteEnvProjectId
  : configFirebaseProjectId || envFirebaseProjectId;
const firebaseProjectIdSource:
  | 'env-override'
  | 'firebase-applet-config.json'
  | 'FIREBASE_PROJECT_ID'
  | 'none' = hasCompleteClientEnvOverride
  ? 'env-override'
  : configFirebaseProjectId
    ? 'firebase-applet-config.json'
    : envFirebaseProjectId
      ? 'FIREBASE_PROJECT_ID'
      : 'none';
const firebaseProjectIdConflict =
  !hasCompleteClientEnvOverride &&
  Boolean(configFirebaseProjectId && envFirebaseProjectId) &&
  configFirebaseProjectId !== envFirebaseProjectId
    ? {
        configProjectId: configFirebaseProjectId,
        envProjectId: envFirebaseProjectId,
      }
    : null;

export const serverEnv = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000,
  appUrl: process.env.APP_URL ?? 'http://localhost:3000',
  storageDir: process.env.STORAGE_DIR?.trim() || '.knowly-uploads',
  firebaseProjectId: resolvedFirebaseProjectId,
  firebaseProjectIdSource,
  firebaseProjectIdConflict,
  maxFileSizeMb: Number.isFinite(parsedMaxMb) && parsedMaxMb > 0 ? parsedMaxMb : 25,
  maxFileSizeBytes:
    (Number.isFinite(parsedMaxMb) && parsedMaxMb > 0 ? parsedMaxMb : 25) * 1024 * 1024,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiDefaultModel: process.env.GEMINI_DEFAULT_MODEL?.trim() || 'gemini-4-hydrogen',
  geminiReasoningModel: process.env.GEMINI_REASONING_MODEL?.trim() || 'gemini-4-hydrogen',
  geminiEmbeddingModel:
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-2',
  geminiEmbeddingDimensions: 768,
} as const;

export function isGeminiConfigured(): boolean {
  return Boolean(
    serverEnv.geminiApiKey && serverEnv.geminiApiKey !== 'MY_GEMINI_API_KEY'
  );
}
