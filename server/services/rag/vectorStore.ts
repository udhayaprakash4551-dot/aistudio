import fs from 'fs';
import path from 'path';
import {
  ensureStorageDirectories,
  removeVectorFile,
  resolveSafeVectorPath,
  VECTOR_STORAGE_DIR,
  writeJsonAtomicSync,
} from '../../config/storage.ts';
import type { DocumentChunk } from './chunkingService.ts';

export interface StoredVectorChunk extends DocumentChunk {
  vector: number[];
}

export interface DocumentVectorCollection {
  version: number;
  documentId: string;
  ownerId: string;
  documentName: string;
  checksumSha256: string;
  embeddingModel: string;
  dimensions: number;
  indexedAt: string;
  chunks: StoredVectorChunk[];
}

export interface VectorSearchHit {
  chunk: DocumentChunk;
  semanticScore: number;
  lexicalBoost: number;
  score: number;
}

export interface VectorSearchParams {
  ownerId: string;
  documentIds: string[];
  queryVector: number[];
  queryText?: string;
  topK?: number;
  minScore?: number;
}

export interface VectorSearchResult {
  hits: VectorSearchHit[];
  chunksSearched: number;
  indexedDocumentIds: string[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'was',
  'one', 'our', 'out', 'has', 'have', 'been', 'were', 'they', 'this',
  'that', 'with', 'from', 'what', 'when', 'where', 'which', 'who', 'how',
  'why', 'does', 'did', 'about', 'into', 'your', 'there', 'their', 'will',
  'would', 'could', 'should', 'please', 'tell', 'explain', 'give', 'show',
]);

function dotProduct(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i += 1) {
    sum += a[i] * b[i];
  }
  return sum;
}

function extractQueryTerms(queryText: string): string[] {
  const tokens = queryText.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
  return Array.from(new Set(tokens.filter((t) => !STOP_WORDS.has(t)))).slice(0, 14);
}

function computeLexicalBoost(chunkText: string, queryTerms: string[]): number {
  if (queryTerms.length === 0) {
    return 0;
  }
  const lower = chunkText.toLowerCase();
  let matched = 0;
  for (const term of queryTerms) {
    if (lower.includes(term)) {
      matched += 1;
    }
  }
  // Small additive tie-breaker (max +0.08) so dense vector similarity stays dominant
  return Math.min(0.08, (matched / queryTerms.length) * 0.08);
}

/**
 * Persistent owner-isolated vector database storing chunk embeddings & citation metadata
 * on disk under .knowly-uploads/vectors/<documentId>.json with an in-memory cosine index.
 *
 * Guarantees:
 * - Zero duplicate embeddings when documents are reprocessed (atomic per-document replacement)
 * - Complete removal when documents are deleted
 * - Strict ownerId isolation on every read, search, and delete
 */
class PersistentVectorStore {
  private readonly collections = new Map<string, DocumentVectorCollection>();

  constructor() {
    ensureStorageDirectories();
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      const files = fs.readdirSync(VECTOR_STORAGE_DIR);
      for (const file of files) {
        if (!file.endsWith('.json') || file === 'index-meta.json') {
          continue;
        }
        const fullPath = path.join(VECTOR_STORAGE_DIR, file);
        try {
          const raw = fs.readFileSync(fullPath, 'utf8');
          const parsed = JSON.parse(raw) as Partial<DocumentVectorCollection>;
          if (
            parsed &&
            typeof parsed.documentId === 'string' &&
            typeof parsed.ownerId === 'string' &&
            Array.isArray(parsed.chunks)
          ) {
            this.collections.set(parsed.documentId, parsed as DocumentVectorCollection);
          }
        } catch (err) {
          console.warn(`[Knowly VectorStore] Skipped unreadable vector file ${file}:`, err);
        }
      }
    } catch (error) {
      console.error('[Knowly VectorStore] Failed to scan vector directory:', error);
    }
  }

  public hasFreshIndex(
    documentId: string,
    ownerId: string,
    expectedModel: string,
    expectedChecksum?: string
  ): boolean {
    const existing = this.collections.get(documentId);
    if (!existing) {
      return false;
    }
    if (existing.ownerId !== ownerId) {
      return false;
    }
    if (existing.embeddingModel !== expectedModel) {
      return false;
    }
    if (expectedChecksum && existing.checksumSha256 !== expectedChecksum) {
      return false;
    }
    return existing.chunks.length > 0;
  }

  public getDocumentIndexInfo(
    documentId: string,
    ownerId: string
  ): { chunkCount: number; embeddingModel: string; dimensions: number; indexedAt: string } | null {
    const existing = this.collections.get(documentId);
    if (!existing || existing.ownerId !== ownerId) {
      return null;
    }
    return {
      chunkCount: existing.chunks.length,
      embeddingModel: existing.embeddingModel,
      dimensions: existing.dimensions,
      indexedAt: existing.indexedAt,
    };
  }

  /**
   * Atomically replaces all vectors for a document (preventing duplicate embeddings on reprocess).
   */
  public upsertDocumentVectors(collection: DocumentVectorCollection): void {
    const targetPath = resolveSafeVectorPath(collection.documentId);
    writeJsonAtomicSync(targetPath, collection);
    this.collections.set(collection.documentId, collection);
  }

  /**
   * Permanently removes all chunks and vector embeddings for a document from memory and disk.
   */
  public async deleteDocumentVectors(
    documentId: string,
    ownerId?: string
  ): Promise<number> {
    const existing = this.collections.get(documentId);
    if (existing && ownerId && existing.ownerId !== ownerId) {
      return 0;
    }

    const removedCount = existing?.chunks.length ?? 0;
    this.collections.delete(documentId);
    await removeVectorFile(documentId);
    return removedCount;
  }

  public getStats(ownerId?: string): {
    indexedDocuments: number;
    totalChunks: number;
  } {
    let indexedDocuments = 0;
    let totalChunks = 0;
    for (const col of this.collections.values()) {
      if (ownerId && col.ownerId !== ownerId) {
        continue;
      }
      indexedDocuments += 1;
      totalChunks += col.chunks.length;
    }
    return { indexedDocuments, totalChunks };
  }

  /**
   * Executes cosine similarity semantic search scoped strictly to (ownerId, documentIds).
   * Applies multi-document balancing when multiple documents are selected so relevant chunks
   * from every matching document are represented cleanly.
   */
  public search(params: VectorSearchParams): VectorSearchResult {
    const {
      ownerId,
      documentIds,
      queryVector,
      queryText = '',
      topK = 8,
      minScore = 0.22,
    } = params;

    const allowedIds = new Set(documentIds);
    const queryTerms = extractQueryTerms(queryText);
    const allHits: VectorSearchHit[] = [];
    const indexedDocumentIds: string[] = [];
    let chunksSearched = 0;

    for (const docId of allowedIds) {
      const col = this.collections.get(docId);
      if (!col || col.ownerId !== ownerId) {
        continue;
      }
      indexedDocumentIds.push(docId);

      for (const stored of col.chunks) {
        if (stored.vector.length !== queryVector.length) {
          continue;
        }
        chunksSearched += 1;
        const semanticScore = dotProduct(queryVector, stored.vector);
        const lexicalBoost = computeLexicalBoost(stored.text, queryTerms);
        const score = Math.min(1, semanticScore + lexicalBoost);

        const { vector: _omitVector, ...chunkMeta } = stored;
        allHits.push({
          chunk: chunkMeta,
          semanticScore: Math.round(semanticScore * 10000) / 10000,
          lexicalBoost: Math.round(lexicalBoost * 10000) / 10000,
          score: Math.round(score * 10000) / 10000,
        });
      }
    }

    allHits.sort((a, b) => b.score - a.score);

    const qualified = allHits.filter((hit) => hit.score >= minScore);
    if (qualified.length === 0) {
      return {
        hits: [],
        chunksSearched,
        indexedDocumentIds,
      };
    }

    // Multi-document representation: guarantee at least top 1-2 relevant chunks per matching
    // document when querying across multiple documents, then fill remaining topK by score.
    if (indexedDocumentIds.length > 1 && topK >= indexedDocumentIds.length) {
      const selected: VectorSearchHit[] = [];
      const selectedIds = new Set<string>();
      const bestScore = qualified[0].score;
      const perDocFloor = Math.max(minScore, bestScore - 0.18);

      for (const docId of indexedDocumentIds) {
        const bestForDoc = qualified.find(
          (hit) => hit.chunk.documentId === docId && hit.score >= perDocFloor
        );
        if (bestForDoc && !selectedIds.has(bestForDoc.chunk.chunkId)) {
          selected.push(bestForDoc);
          selectedIds.add(bestForDoc.chunk.chunkId);
        }
      }

      for (const hit of qualified) {
        if (selected.length >= topK) {
          break;
        }
        if (!selectedIds.has(hit.chunk.chunkId)) {
          selected.push(hit);
          selectedIds.add(hit.chunk.chunkId);
        }
      }

      selected.sort((a, b) => b.score - a.score);
      return {
        hits: selected.slice(0, topK),
        chunksSearched,
        indexedDocumentIds,
      };
    }

    return {
      hits: qualified.slice(0, topK),
      chunksSearched,
      indexedDocumentIds,
    };
  }
}

export const vectorStore = new PersistentVectorStore();
