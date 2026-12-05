import fs from 'fs';
import path from 'path';
import { serverEnv } from './env.ts';

export const STORAGE_ROOT_DIR = path.resolve(process.cwd(), serverEnv.storageDir);
export const UPLOAD_STORAGE_DIR = path.join(STORAGE_ROOT_DIR, 'originals');
export const EXTRACTED_STORAGE_DIR = path.join(STORAGE_ROOT_DIR, 'extracted');
export const VECTOR_STORAGE_DIR = path.join(STORAGE_ROOT_DIR, 'vectors');
export const KNOWLEDGE_STORAGE_DIR = path.join(STORAGE_ROOT_DIR, 'knowledge');
export const METADATA_DB_DIR = path.join(STORAGE_ROOT_DIR, 'db');

export function ensureStorageDirectories(): {
  root: string;
  originals: string;
  extracted: string;
  vectors: string;
  knowledge: string;
  db: string;
} {
  for (const dir of [
    STORAGE_ROOT_DIR,
    UPLOAD_STORAGE_DIR,
    EXTRACTED_STORAGE_DIR,
    VECTOR_STORAGE_DIR,
    KNOWLEDGE_STORAGE_DIR,
    METADATA_DB_DIR,
  ]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  return {
    root: STORAGE_ROOT_DIR,
    originals: UPLOAD_STORAGE_DIR,
    extracted: EXTRACTED_STORAGE_DIR,
    vectors: VECTOR_STORAGE_DIR,
    knowledge: KNOWLEDGE_STORAGE_DIR,
    db: METADATA_DB_DIR,
  };
}

export function ensureUploadDirectory(): string {
  ensureStorageDirectories();
  return UPLOAD_STORAGE_DIR;
}

function confineToDirectory(baseDir: string, fileName: string): string {
  const baseName = path.basename(fileName);
  if (!baseName || baseName === '.' || baseName === '..') {
    throw new Error('Invalid storage file path');
  }
  const resolvedPath = path.resolve(baseDir, baseName);
  if (!resolvedPath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage file path');
  }
  return resolvedPath;
}

/**
 * Resolves a stored original filename safely inside ORIGINALS_STORAGE_DIR,
 * blocking path traversal and preserving backward compatibility with legacy root files.
 */
export function resolveSafeUploadPath(storedFileName: string): string {
  ensureStorageDirectories();
  const primaryPath = confineToDirectory(UPLOAD_STORAGE_DIR, storedFileName);
  if (fs.existsSync(primaryPath)) {
    return primaryPath;
  }
  const legacyPath = confineToDirectory(STORAGE_ROOT_DIR, storedFileName);
  if (fs.existsSync(legacyPath)) {
    return legacyPath;
  }
  return primaryPath;
}

/**
 * Resolves an extracted content JSON artifact path inside EXTRACTED_STORAGE_DIR.
 */
export function resolveSafeExtractedPath(documentId: string): string {
  ensureStorageDirectories();
  const safeId = documentId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) {
    throw new Error('Invalid document ID for extracted content storage');
  }
  return confineToDirectory(EXTRACTED_STORAGE_DIR, `${safeId}.json`);
}

/**
 * Resolves a vector embedding collection JSON file path inside VECTOR_STORAGE_DIR.
 */
export function resolveSafeVectorPath(documentId: string): string {
  ensureStorageDirectories();
  const safeId = documentId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) {
    throw new Error('Invalid document ID for vector storage');
  }
  return confineToDirectory(VECTOR_STORAGE_DIR, `${safeId}.json`);
}

/**
 * Resolves a Knowledge Memory & Graph JSON file path inside KNOWLEDGE_STORAGE_DIR.
 */
export function resolveSafeKnowledgePath(fileName: string): string {
  ensureStorageDirectories();
  return confineToDirectory(KNOWLEDGE_STORAGE_DIR, fileName);
}

/**
 * Resolves a database state file inside METADATA_DB_DIR.
 */
export function resolveSafeDbPath(fileName: string): string {
  ensureStorageDirectories();
  return confineToDirectory(METADATA_DB_DIR, fileName);
}

/**
 * Atomically writes JSON content via temp file + rename to prevent partial writes.
 */
export function writeJsonAtomicSync(targetPath: string, data: unknown): void {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, targetPath);
}

export async function removeStoredFile(storedFileName: string): Promise<void> {
  const targetPath = resolveSafeUploadPath(storedFileName);
  try {
    await fs.promises.unlink(targetPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function removeExtractedContentFile(documentId: string): Promise<void> {
  const targetPath = resolveSafeExtractedPath(documentId);
  try {
    await fs.promises.unlink(targetPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function removeVectorFile(documentId: string): Promise<void> {
  const targetPath = resolveSafeVectorPath(documentId);
  try {
    await fs.promises.unlink(targetPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      throw error;
    }
  }
}
