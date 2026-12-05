import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import type {
  Document,
  DocumentCollection,
  ExtractedDocumentContent,
  UserPreferences,
  Workspace,
} from '@/src/types';
import { firestoreDb } from './firebaseApp';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler';

const MAX_CHUNK_CHARS = 450_000;
const MAX_CHUNKS_PER_DOCUMENT = 40;

interface StoredWorkspaceDoc {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  collections: DocumentCollection[];
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

interface StoredDocumentDoc {
  id: string;
  ownerId: string;
  name: string;
  originalFileName: string;
  storedFileName: string;
  mimeType: string;
  extension: string;
  category: Document['category'];
  sizeBytes: number;
  checksumSha256: string;
  status: Document['status'];
  processingProgress: number;
  processingStage: string | null;
  workspaceId: string | null;
  collectionId: string | null;
  description: string;
  tags: string[];
  uploadedAt: string;
  processedAt: string | null;
  errorMessage: string | null;
  extractionNotes: string;
  wordCount: number | null;
  sectionCount: number | null;
  blockCount: number | null;
  ocrUsed: boolean;
  warnings: string[];
  extractedChunkCount: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

interface StoredExtractedChunkDoc {
  chunkId: string;
  documentId: string;
  ownerId: string;
  chunkIndex: number;
  totalChunks: number;
  payloadJson: string;
  extractedAt: string;
}

function toIsoString(value: Timestamp | string | null | undefined): string {
  if (!value) {
    return new Date().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return value.toDate().toISOString();
}

function mapStoredWorkspace(
  data: StoredWorkspaceDoc,
  documentCount: number
): Workspace {
  return {
    id: data.id,
    name: data.name,
    description: data.description,
    collections: Array.isArray(data.collections) ? data.collections : [],
    documentCount,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapStoredDocument(data: StoredDocumentDoc): Document {
  return {
    id: data.id,
    name: data.name,
    originalFileName: data.originalFileName,
    storedFileName: data.storedFileName,
    mimeType: data.mimeType,
    extension: data.extension,
    category: data.category,
    sizeBytes: data.sizeBytes,
    checksumSha256: data.checksumSha256,
    status: data.status,
    processingProgress: data.processingProgress,
    processingStage: data.processingStage ?? null,
    workspaceId: data.workspaceId ?? null,
    collectionId: data.collectionId ?? null,
    description: data.description ?? '',
    tags: Array.isArray(data.tags) ? data.tags : [],
    uploadedAt: data.uploadedAt,
    updatedAt: toIsoString(data.updatedAt),
    processedAt: data.processedAt ?? null,
    errorMessage: data.errorMessage ?? null,
    extractionNotes: data.extractionNotes ?? '',
    wordCount: data.wordCount ?? null,
    sectionCount: data.sectionCount ?? null,
    blockCount: data.blockCount ?? null,
    ocrUsed: Boolean(data.ocrUsed),
    warnings: Array.isArray(data.warnings) ? data.warnings : [],
  };
}

function sanitizeTags(tags: string[]): string[] {
  return tags
    .filter((tag) => typeof tag === 'string' && tag.trim().length > 0)
    .map((tag) => tag.trim().slice(0, 48))
    .slice(0, 12);
}

function sanitizeWarnings(warnings: string[]): string[] {
  return warnings
    .filter((item) => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 400))
    .slice(0, 50);
}

export const firestoreRepository = {
  async ensureUserProfile(
    firebaseUser: FirebaseUser,
    fallbackPreferences: UserPreferences
  ): Promise<{ preferences: UserPreferences; createdAt: string }> {
    const path = `users/${firebaseUser.uid}`;
    const ref = doc(firestoreDb, 'users', firebaseUser.uid);

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as {
          preferences?: Partial<UserPreferences>;
          createdAt?: Timestamp | string;
        };
        const prefs: UserPreferences = {
          theme:
            data.preferences?.theme === 'light' ||
            data.preferences?.theme === 'dark' ||
            data.preferences?.theme === 'system'
              ? data.preferences.theme
              : fallbackPreferences.theme,
          defaultWorkspaceId:
            typeof data.preferences?.defaultWorkspaceId === 'string'
              ? data.preferences.defaultWorkspaceId
              : null,
          compactDocumentRows: Boolean(
            data.preferences?.compactDocumentRows ??
              fallbackPreferences.compactDocumentRows
          ),
        };
        return {
          preferences: prefs,
          createdAt: toIsoString(data.createdAt),
        };
      }

      const displayName = (
        firebaseUser.displayName?.trim() ||
        firebaseUser.email?.split('@')[0] ||
        'Knowly User'
      ).slice(0, 120);

      await setDoc(ref, {
        uid: firebaseUser.uid,
        email: firebaseUser.email ?? '',
        displayName,
        role: 'user',
        preferences: {
          theme: fallbackPreferences.theme,
          defaultWorkspaceId: fallbackPreferences.defaultWorkspaceId ?? null,
          compactDocumentRows: Boolean(fallbackPreferences.compactDocumentRows),
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        preferences: fallbackPreferences,
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async saveUserPreferences(
    uid: string,
    preferences: UserPreferences
  ): Promise<void> {
    const path = `users/${uid}`;
    const ref = doc(firestoreDb, 'users', uid);
    try {
      await updateDoc(ref, {
        preferences: {
          theme: preferences.theme,
          defaultWorkspaceId: preferences.defaultWorkspaceId ?? null,
          compactDocumentRows: Boolean(preferences.compactDocumentRows),
        },
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async listWorkspaces(uid: string): Promise<Workspace[]> {
    const path = 'workspaces';
    try {
      const q = query(
        collection(firestoreDb, 'workspaces'),
        where('ownerId', '==', uid),
        limit(100)
      );
      const snap = await getDocs(q);
      const workspaces = snap.docs
        .map((docSnap) =>
          mapStoredWorkspace(docSnap.data() as StoredWorkspaceDoc, 0)
        )
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      return workspaces;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveWorkspace(uid: string, workspace: Workspace): Promise<void> {
    const path = `workspaces/${workspace.id}`;
    const ref = doc(firestoreDb, 'workspaces', workspace.id);
    try {
      const existing = await getDoc(ref);
      const safeCollections = (workspace.collections ?? []).slice(0, 50);
      if (existing.exists()) {
        await updateDoc(ref, {
          name: workspace.name.slice(0, 80),
          description: (workspace.description ?? '').slice(0, 300),
          collections: safeCollections,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: workspace.id,
          ownerId: uid,
          name: workspace.name.slice(0, 80),
          description: (workspace.description ?? '').slice(0, 300),
          collections: safeCollections,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteWorkspace(uid: string, workspaceId: string): Promise<void> {
    const path = `workspaces/${workspaceId}`;
    try {
      // Unassign documents referencing this workspace first
      const docsQuery = query(
        collection(firestoreDb, 'documents'),
        where('ownerId', '==', uid),
        where('workspaceId', '==', workspaceId),
        limit(100)
      );
      const docsSnap = await getDocs(docsQuery);
      if (!docsSnap.empty) {
        const batch = writeBatch(firestoreDb);
        for (const docSnap of docsSnap.docs) {
          batch.update(docSnap.ref, {
            workspaceId: null,
            collectionId: null,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }

      await deleteDoc(doc(firestoreDb, 'workspaces', workspaceId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async listDocuments(uid: string): Promise<Document[]> {
    const path = 'documents';
    try {
      const q = query(
        collection(firestoreDb, 'documents'),
        where('ownerId', '==', uid),
        limit(100)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((docSnap) => mapStoredDocument(docSnap.data() as StoredDocumentDoc))
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async getDocument(documentId: string): Promise<Document | null> {
    const path = `documents/${documentId}`;
    try {
      const snap = await getDoc(doc(firestoreDb, 'documents', documentId));
      if (!snap.exists()) {
        return null;
      }
      return mapStoredDocument(snap.data() as StoredDocumentDoc);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async saveDocument(
    uid: string,
    documentRecord: Document,
    extractedChunkCount?: number
  ): Promise<void> {
    const path = `documents/${documentRecord.id}`;
    const ref = doc(firestoreDb, 'documents', documentRecord.id);

    try {
      const existing = await getDoc(ref);
      const currentChunkCount = existing.exists()
        ? ((existing.data() as Partial<StoredDocumentDoc>).extractedChunkCount ?? 0)
        : 0;
      const chunkCount =
        extractedChunkCount !== undefined
          ? extractedChunkCount
          : currentChunkCount;

      if (existing.exists()) {
        await updateDoc(ref, {
          name: documentRecord.name.slice(0, 180),
          description: (documentRecord.description ?? '').slice(0, 500),
          tags: sanitizeTags(documentRecord.tags ?? []),
          workspaceId: documentRecord.workspaceId ?? null,
          collectionId: documentRecord.collectionId ?? null,
          status: documentRecord.status,
          processingProgress: Math.max(
            0,
            Math.min(100, Math.round(documentRecord.processingProgress))
          ),
          processingStage: documentRecord.processingStage
            ? documentRecord.processingStage.slice(0, 200)
            : null,
          processedAt: documentRecord.processedAt ?? null,
          errorMessage: documentRecord.errorMessage
            ? documentRecord.errorMessage.slice(0, 1000)
            : null,
          extractionNotes: (documentRecord.extractionNotes ?? '').slice(0, 1000),
          wordCount: documentRecord.wordCount ?? null,
          sectionCount: documentRecord.sectionCount ?? null,
          blockCount: documentRecord.blockCount ?? null,
          ocrUsed: Boolean(documentRecord.ocrUsed),
          warnings: sanitizeWarnings(documentRecord.warnings ?? []),
          extractedChunkCount: chunkCount,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: documentRecord.id,
          ownerId: uid,
          name: documentRecord.name.slice(0, 180),
          originalFileName: documentRecord.originalFileName.slice(0, 180),
          storedFileName: documentRecord.storedFileName.slice(0, 200),
          mimeType: documentRecord.mimeType.slice(0, 128),
          extension: documentRecord.extension.slice(0, 12),
          category: documentRecord.category,
          sizeBytes: Math.max(1, Math.round(documentRecord.sizeBytes)),
          checksumSha256: documentRecord.checksumSha256,
          status: documentRecord.status,
          processingProgress: Math.max(
            0,
            Math.min(100, Math.round(documentRecord.processingProgress))
          ),
          processingStage: documentRecord.processingStage
            ? documentRecord.processingStage.slice(0, 200)
            : null,
          workspaceId: documentRecord.workspaceId ?? null,
          collectionId: documentRecord.collectionId ?? null,
          description: (documentRecord.description ?? '').slice(0, 500),
          tags: sanitizeTags(documentRecord.tags ?? []),
          uploadedAt: documentRecord.uploadedAt,
          processedAt: documentRecord.processedAt ?? null,
          errorMessage: documentRecord.errorMessage
            ? documentRecord.errorMessage.slice(0, 1000)
            : null,
          extractionNotes: (documentRecord.extractionNotes ?? '').slice(0, 1000),
          wordCount: documentRecord.wordCount ?? null,
          sectionCount: documentRecord.sectionCount ?? null,
          blockCount: documentRecord.blockCount ?? null,
          ocrUsed: Boolean(documentRecord.ocrUsed),
          warnings: sanitizeWarnings(documentRecord.warnings ?? []),
          extractedChunkCount: chunkCount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async saveExtractedContent(
    uid: string,
    documentRecord: Document,
    content: ExtractedDocumentContent
  ): Promise<void> {
    const serialized = JSON.stringify(content);
    const chunks: string[] = [];
    for (let offset = 0; offset < serialized.length; offset += MAX_CHUNK_CHARS) {
      if (chunks.length >= MAX_CHUNKS_PER_DOCUMENT) {
        break;
      }
      chunks.push(serialized.slice(offset, offset + MAX_CHUNK_CHARS));
    }

    if (chunks.length === 0) {
      return;
    }

    // Ensure parent document exists first (required by subcollection create rule)
    await this.saveDocument(uid, documentRecord, chunks.length);

    const extractedColPath = `documents/${documentRecord.id}/extracted`;
    try {
      // Check existing chunks to clean up stale chunks if reprocessed
      const existingSnap = await getDocs(
        query(
          collection(firestoreDb, 'documents', documentRecord.id, 'extracted'),
          where('ownerId', '==', uid),
          limit(50)
        )
      );
      const existingIds = new Set(existingSnap.docs.map((d) => d.id));

      const batch = writeBatch(firestoreDb);

      for (let i = 0; i < chunks.length; i += 1) {
        const chunkId = `chunk-${i}`;
        const chunkRef = doc(
          firestoreDb,
          'documents',
          documentRecord.id,
          'extracted',
          chunkId
        );

        if (existingIds.has(chunkId)) {
          batch.update(chunkRef, {
            totalChunks: chunks.length,
            payloadJson: chunks[i],
            extractedAt: content.extractedAt,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(chunkRef, {
            chunkId,
            documentId: documentRecord.id,
            ownerId: uid,
            chunkIndex: i,
            totalChunks: chunks.length,
            payloadJson: chunks[i],
            extractedAt: content.extractedAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Remove obsolete chunks from prior extraction if count shrank
      for (const existingDoc of existingSnap.docs) {
        const idx = Number.parseInt(existingDoc.id.replace('chunk-', ''), 10);
        if (Number.isFinite(idx) && idx >= chunks.length) {
          batch.delete(existingDoc.ref);
        }
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, extractedColPath);
    }
  },

  async getExtractedContent(
    uid: string,
    documentId: string
  ): Promise<ExtractedDocumentContent | null> {
    const path = `documents/${documentId}/extracted`;
    try {
      const q = query(
        collection(firestoreDb, 'documents', documentId, 'extracted'),
        where('ownerId', '==', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        return null;
      }

      const chunks = snap.docs
        .map((d) => d.data() as StoredExtractedChunkDoc)
        .sort((a, b) => a.chunkIndex - b.chunkIndex);

      const expectedTotal = chunks[0]?.totalChunks ?? chunks.length;
      if (chunks.length < expectedTotal) {
        return null;
      }

      const combinedJson = chunks.map((chunk) => chunk.payloadJson).join('');
      return JSON.parse(combinedJson) as ExtractedDocumentContent;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async deleteDocument(uid: string, documentId: string): Promise<void> {
    const path = `documents/${documentId}`;
    try {
      const docRef = doc(firestoreDb, 'documents', documentId);
      const docSnap = await getDoc(docRef);

      let chunkDocs: Awaited<ReturnType<typeof getDocs>>['docs'] = [];
      try {
        const chunksSnap = await getDocs(
          query(
            collection(firestoreDb, 'documents', documentId, 'extracted'),
            where('ownerId', '==', uid),
            limit(50)
          )
        );
        chunkDocs = chunksSnap.docs;
      } catch {
        chunkDocs = [];
      }

      if (!docSnap.exists() && chunkDocs.length === 0) {
        return;
      }

      const batch = writeBatch(firestoreDb);
      for (const chunkDoc of chunkDocs) {
        batch.delete(chunkDoc.ref);
      }
      if (docSnap.exists()) {
        batch.delete(docRef);
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};
