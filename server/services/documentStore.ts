import crypto from 'crypto';
import fs from 'fs';
import {
  ensureStorageDirectories,
  removeExtractedContentFile,
  removeStoredFile,
  resolveSafeDbPath,
  resolveSafeExtractedPath,
  writeJsonAtomicSync,
} from '../config/storage.ts';
import type { ExtractedDocumentContent } from '../types/extraction.ts';
import type { ServerFileCategory } from '../utils/fileValidation.ts';
import { knowledgeStore } from './knowledge/knowledgeStore.ts';
import { proactiveStore } from './proactive/proactiveStore.ts';
import { vectorStore } from './rag/vectorStore.ts';

export type ServerDocumentStatus =
  | 'selected'
  | 'uploading'
  | 'uploaded'
  | 'processing'
  | 'processed'
  | 'failed';

export type RagIndexStatus = 'pending' | 'indexing' | 'indexed' | 'failed';

export interface ServerDocumentRecord {
  id: string;
  ownerId: string;
  name: string;
  originalFileName: string;
  storedFileName: string;
  mimeType: string;
  extension: string;
  category: ServerFileCategory;
  sizeBytes: number;
  checksumSha256: string;
  status: ServerDocumentStatus;
  processingProgress: number;
  processingStage: string | null;
  workspaceId: string | null;
  collectionId: string | null;
  description: string;
  tags: string[];
  uploadedAt: string;
  updatedAt: string;
  processedAt: string | null;
  errorMessage: string | null;
  extractionNotes: string;
  wordCount: number | null;
  sectionCount: number | null;
  blockCount: number | null;
  ocrUsed: boolean;
  warnings: string[];
  ragStatus?: RagIndexStatus;
  ragChunkCount?: number | null;
  ragIndexedAt?: string | null;
  ragEmbeddingModel?: string | null;
}

export interface ServerCollectionRecord {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface ServerWorkspaceRecord {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  collections: ServerCollectionRecord[];
}

export interface CreateDocumentInput {
  ownerId: string;
  name: string;
  originalFileName: string;
  storedFileName: string;
  mimeType: string;
  extension: string;
  category: ServerFileCategory;
  sizeBytes: number;
  checksumSha256: string;
  workspaceId: string | null;
  collectionId?: string | null;
  description?: string;
  tags?: string[];
}

export interface UpdateDocumentInput {
  name?: string;
  description?: string;
  tags?: string[];
  workspaceId?: string | null;
  collectionId?: string | null;
}

export interface ProcessingStatePatch {
  status: ServerDocumentStatus;
  processingProgress: number;
  processingStage: string | null;
  errorMessage?: string | null;
  extractionNotes?: string;
}

export interface RagMetadataPatch {
  ragStatus: RagIndexStatus;
  ragChunkCount?: number | null;
  ragIndexedAt?: string | null;
  ragEmbeddingModel?: string | null;
}

interface PersistedStateFile {
  version: number;
  updatedAt: string;
  documents: ServerDocumentRecord[];
  workspaces: ServerWorkspaceRecord[];
}

export interface KnowledgeRepository {
  listDocuments(ownerId: string, workspaceId?: string): ServerDocumentRecord[];
  getDocumentById(id: string, ownerId?: string): ServerDocumentRecord | undefined;
  findDuplicateByChecksum(
    ownerId: string,
    checksumSha256: string,
    workspaceId: string | null
  ): ServerDocumentRecord | undefined;
  createDocument(input: CreateDocumentInput): ServerDocumentRecord;
  updateDocument(
    id: string,
    ownerId: string,
    input: UpdateDocumentInput
  ): ServerDocumentRecord | undefined;
  updateProcessingState(
    id: string,
    patch: ProcessingStatePatch
  ): ServerDocumentRecord | undefined;
  saveExtractedContent(
    id: string,
    content: ExtractedDocumentContent
  ): ServerDocumentRecord | undefined;
  updateRagMetadata(
    id: string,
    patch: RagMetadataPatch
  ): ServerDocumentRecord | undefined;
  getExtractedContent(
    id: string,
    ownerId?: string
  ): ExtractedDocumentContent | undefined;
  deleteDocument(id: string, ownerId: string): Promise<boolean>;

  listWorkspaces(ownerId: string): ServerWorkspaceRecord[];
  getWorkspaceById(id: string, ownerId?: string): ServerWorkspaceRecord | undefined;
  createWorkspace(
    ownerId: string,
    name: string,
    description: string,
    explicitId?: string
  ): ServerWorkspaceRecord;
  updateWorkspace(
    id: string,
    ownerId: string,
    updates: { name?: string; description?: string }
  ): ServerWorkspaceRecord | undefined;
  deleteWorkspace(id: string, ownerId: string): boolean;
  createCollection(
    workspaceId: string,
    ownerId: string,
    name: string,
    description: string
  ): ServerCollectionRecord | undefined;
  deleteCollection(
    workspaceId: string,
    ownerId: string,
    collectionId: string
  ): boolean;
}

const STATE_FILE_NAME = 'state.json';

/**
 * Durable disk-backed repository separating:
 * - Metadata & workspaces index (.knowly-uploads/db/state.json)
 * - Extracted content JSON artifacts (.knowly-uploads/extracted/<docId>.json)
 * - Original uploaded files (.knowly-uploads/originals/<uuid><ext>)
 *
 * Works alongside client-side Firebase Firestore cloud persistence so both
 * REST APIs and file storage remain durable across restarts.
 */
class PersistentKnowledgeRepository implements KnowledgeRepository {
  private readonly documents = new Map<string, ServerDocumentRecord>();
  private readonly workspaces = new Map<string, ServerWorkspaceRecord>();
  private readonly statePath: string;

  constructor() {
    ensureStorageDirectories();
    this.statePath = resolveSafeDbPath(STATE_FILE_NAME);
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!fs.existsSync(this.statePath)) {
      return;
    }

    try {
      const raw = fs.readFileSync(this.statePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedStateFile>;
      let recoveredInterrupted = false;

      if (Array.isArray(parsed.workspaces)) {
        for (const ws of parsed.workspaces) {
          if (ws && typeof ws.id === 'string' && typeof ws.ownerId === 'string') {
            this.workspaces.set(ws.id, ws);
          }
        }
      }

      if (Array.isArray(parsed.documents)) {
        for (const doc of parsed.documents) {
          if (doc && typeof doc.id === 'string' && typeof doc.ownerId === 'string') {
            if (doc.status === 'processing') {
              recoveredInterrupted = true;
              this.documents.set(doc.id, {
                ...doc,
                status: 'failed',
                processingProgress: 0,
                processingStage: 'Interrupted by server restart',
                errorMessage:
                  'Processing was interrupted when the server restarted. Click Retry extraction to run again.',
                updatedAt: new Date().toISOString(),
              });
            } else {
              this.documents.set(doc.id, doc);
            }
          }
        }
      }

      if (recoveredInterrupted) {
        this.persistState();
      }
    } catch (error) {
      console.error(
        '[Knowly Storage] Failed to read persisted metadata index:',
        error
      );
    }
  }

  private persistState(): void {
    const payload: PersistedStateFile = {
      version: 1,
      updatedAt: new Date().toISOString(),
      documents: Array.from(this.documents.values()),
      workspaces: Array.from(this.workspaces.values()),
    };
    writeJsonAtomicSync(this.statePath, payload);
  }

  public listDocuments(
    ownerId: string,
    workspaceId?: string
  ): ServerDocumentRecord[] {
    const items = Array.from(this.documents.values()).filter(
      (doc) => doc.ownerId === ownerId
    );
    const filtered = workspaceId
      ? items.filter((doc) => doc.workspaceId === workspaceId)
      : items;
    return filtered.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  public getDocumentById(
    id: string,
    ownerId?: string
  ): ServerDocumentRecord | undefined {
    const doc = this.documents.get(id);
    if (!doc) {
      return undefined;
    }
    if (ownerId !== undefined && doc.ownerId !== ownerId) {
      return undefined;
    }
    return doc;
  }

  public findDuplicateByChecksum(
    ownerId: string,
    checksumSha256: string,
    workspaceId: string | null
  ): ServerDocumentRecord | undefined {
    for (const doc of this.documents.values()) {
      if (
        doc.ownerId === ownerId &&
        doc.checksumSha256 === checksumSha256 &&
        doc.workspaceId === workspaceId
      ) {
        return doc;
      }
    }
    return undefined;
  }

  public createDocument(input: CreateDocumentInput): ServerDocumentRecord {
    const now = new Date().toISOString();
    const record: ServerDocumentRecord = {
      id: `doc-${crypto.randomUUID()}`,
      ownerId: input.ownerId,
      name: input.name,
      originalFileName: input.originalFileName,
      storedFileName: input.storedFileName,
      mimeType: input.mimeType,
      extension: input.extension,
      category: input.category,
      sizeBytes: input.sizeBytes,
      checksumSha256: input.checksumSha256,
      status: 'processing',
      processingProgress: 5,
      processingStage: 'Queued for document extraction',
      workspaceId: input.workspaceId,
      collectionId: input.collectionId ?? null,
      description: input.description ?? '',
      tags: input.tags ?? [],
      uploadedAt: now,
      updatedAt: now,
      processedAt: null,
      errorMessage: null,
      extractionNotes: 'Queued for structured content extraction.',
      wordCount: null,
      sectionCount: null,
      blockCount: null,
      ocrUsed: false,
      warnings: [],
      ragStatus: 'pending',
      ragChunkCount: null,
      ragIndexedAt: null,
      ragEmbeddingModel: null,
    };

    this.documents.set(record.id, record);
    this.persistState();
    return record;
  }

  public updateDocument(
    id: string,
    ownerId: string,
    input: UpdateDocumentInput
  ): ServerDocumentRecord | undefined {
    const existing = this.getDocumentById(id, ownerId);
    if (!existing) {
      return undefined;
    }

    const updated: ServerDocumentRecord = {
      ...existing,
      name: input.name !== undefined ? input.name : existing.name,
      description:
        input.description !== undefined ? input.description : existing.description,
      tags: input.tags !== undefined ? input.tags : existing.tags,
      workspaceId:
        input.workspaceId !== undefined ? input.workspaceId : existing.workspaceId,
      collectionId:
        input.collectionId !== undefined
          ? input.collectionId
          : existing.collectionId,
      updatedAt: new Date().toISOString(),
    };

    this.documents.set(id, updated);
    this.persistState();
    return updated;
  }

  public updateProcessingState(
    id: string,
    patch: ProcessingStatePatch
  ): ServerDocumentRecord | undefined {
    const existing = this.documents.get(id);
    if (!existing) {
      return undefined;
    }

    const updated: ServerDocumentRecord = {
      ...existing,
      status: patch.status,
      processingProgress: patch.processingProgress,
      processingStage: patch.processingStage,
      errorMessage:
        patch.errorMessage !== undefined
          ? patch.errorMessage
          : existing.errorMessage,
      extractionNotes:
        patch.extractionNotes !== undefined
          ? patch.extractionNotes
          : existing.extractionNotes,
      updatedAt: new Date().toISOString(),
    };

    this.documents.set(id, updated);
    this.persistState();
    return updated;
  }

  public saveExtractedContent(
    id: string,
    content: ExtractedDocumentContent
  ): ServerDocumentRecord | undefined {
    const existing = this.documents.get(id);
    if (!existing) {
      return undefined;
    }

    const extractedPath = resolveSafeExtractedPath(id);
    writeJsonAtomicSync(extractedPath, content);

    const now = new Date().toISOString();
    const updated: ServerDocumentRecord = {
      ...existing,
      status: 'processed',
      processingProgress: 100,
      processingStage: 'Extraction complete',
      processedAt: now,
      updatedAt: now,
      errorMessage: null,
      wordCount: content.metadata.wordCount,
      sectionCount: content.sections.length,
      blockCount: content.blocks.length,
      ocrUsed: content.ocrUsed,
      warnings: content.warnings,
      extractionNotes: `Extracted ${content.blocks.length} structured block(s) across ${content.sections.length} section(s) using ${content.extractorName}.`,
    };

    this.documents.set(id, updated);
    this.persistState();
    return updated;
  }

  public updateRagMetadata(
    id: string,
    patch: RagMetadataPatch
  ): ServerDocumentRecord | undefined {
    const existing = this.documents.get(id);
    if (!existing) {
      return undefined;
    }

    const updated: ServerDocumentRecord = {
      ...existing,
      ragStatus: patch.ragStatus,
      ragChunkCount:
        patch.ragChunkCount !== undefined
          ? patch.ragChunkCount
          : (existing.ragChunkCount ?? null),
      ragIndexedAt:
        patch.ragIndexedAt !== undefined
          ? patch.ragIndexedAt
          : (existing.ragIndexedAt ?? null),
      ragEmbeddingModel:
        patch.ragEmbeddingModel !== undefined
          ? patch.ragEmbeddingModel
          : (existing.ragEmbeddingModel ?? null),
      updatedAt: new Date().toISOString(),
    };

    this.documents.set(id, updated);
    this.persistState();
    return updated;
  }

  public getExtractedContent(
    id: string,
    ownerId?: string
  ): ExtractedDocumentContent | undefined {
    const doc = this.getDocumentById(id, ownerId);
    if (!doc) {
      return undefined;
    }

    const extractedPath = resolveSafeExtractedPath(id);
    if (!fs.existsSync(extractedPath)) {
      return undefined;
    }

    try {
      const raw = fs.readFileSync(extractedPath, 'utf8');
      return JSON.parse(raw) as ExtractedDocumentContent;
    } catch (error) {
      console.error(
        `[Knowly Storage] Failed to read extracted content for ${id}:`,
        error
      );
      return undefined;
    }
  }

  public async deleteDocument(id: string, ownerId: string): Promise<boolean> {
    const existing = this.getDocumentById(id, ownerId);
    if (!existing) {
      return false;
    }

    await Promise.all([
      removeStoredFile(existing.storedFileName),
      removeExtractedContentFile(id),
      vectorStore.deleteDocumentVectors(id, ownerId),
    ]);
    const cleanup = knowledgeStore.deleteByDocumentId(id, ownerId);
    const proactiveCleanup = proactiveStore.deleteByDocumentId(id, ownerId);
    this.documents.delete(id);
    this.persistState();
    console.info('[Echo Storage] Document deleted with full cascade cleanup', {
      documentId: id,
      ...cleanup,
      ...proactiveCleanup,
    });
    return true;
  }

  public listWorkspaces(ownerId: string): ServerWorkspaceRecord[] {
    return Array.from(this.workspaces.values())
      .filter((ws) => ws.ownerId === ownerId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  public getWorkspaceById(
    id: string,
    ownerId?: string
  ): ServerWorkspaceRecord | undefined {
    const ws = this.workspaces.get(id);
    if (!ws) {
      return undefined;
    }
    if (ownerId !== undefined && ws.ownerId !== ownerId) {
      return undefined;
    }
    return ws;
  }

  public createWorkspace(
    ownerId: string,
    name: string,
    description: string,
    explicitId?: string
  ): ServerWorkspaceRecord {
    const now = new Date().toISOString();
    const id =
      explicitId && /^[a-zA-Z0-9_-]{2,128}$/.test(explicitId)
        ? explicitId
        : `ws-${crypto.randomUUID().slice(0, 12)}`;

    const record: ServerWorkspaceRecord = {
      id,
      ownerId,
      name,
      description,
      createdAt: now,
      updatedAt: now,
      collections: [],
    };
    this.workspaces.set(record.id, record);
    this.persistState();
    return record;
  }

  public updateWorkspace(
    id: string,
    ownerId: string,
    updates: { name?: string; description?: string }
  ): ServerWorkspaceRecord | undefined {
    const existing = this.getWorkspaceById(id, ownerId);
    if (!existing) {
      return undefined;
    }

    const updated: ServerWorkspaceRecord = {
      ...existing,
      name: updates.name !== undefined ? updates.name : existing.name,
      description:
        updates.description !== undefined
          ? updates.description
          : existing.description,
      updatedAt: new Date().toISOString(),
    };

    this.workspaces.set(id, updated);
    this.persistState();
    return updated;
  }

  public deleteWorkspace(id: string, ownerId: string): boolean {
    const existing = this.getWorkspaceById(id, ownerId);
    if (!existing) {
      return false;
    }

    for (const [docId, doc] of this.documents.entries()) {
      if (doc.ownerId === ownerId && doc.workspaceId === id) {
        this.documents.set(docId, {
          ...doc,
          workspaceId: null,
          collectionId: null,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    const deleted = this.workspaces.delete(id);
    this.persistState();
    return deleted;
  }

  public createCollection(
    workspaceId: string,
    ownerId: string,
    name: string,
    description: string
  ): ServerCollectionRecord | undefined {
    const workspace = this.getWorkspaceById(workspaceId, ownerId);
    if (!workspace) {
      return undefined;
    }

    const collection: ServerCollectionRecord = {
      id: `col-${crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      name,
      description,
      createdAt: new Date().toISOString(),
    };

    workspace.collections.push(collection);
    workspace.updatedAt = new Date().toISOString();
    this.persistState();
    return collection;
  }

  public deleteCollection(
    workspaceId: string,
    ownerId: string,
    collectionId: string
  ): boolean {
    const workspace = this.getWorkspaceById(workspaceId, ownerId);
    if (!workspace) {
      return false;
    }

    const initialLength = workspace.collections.length;
    workspace.collections = workspace.collections.filter(
      (col) => col.id !== collectionId
    );
    if (workspace.collections.length === initialLength) {
      return false;
    }

    for (const [docId, doc] of this.documents.entries()) {
      if (doc.ownerId === ownerId && doc.collectionId === collectionId) {
        this.documents.set(docId, {
          ...doc,
          collectionId: null,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    workspace.updatedAt = new Date().toISOString();
    this.persistState();
    return true;
  }
}

export const knowledgeRepository: KnowledgeRepository =
  new PersistentKnowledgeRepository();
