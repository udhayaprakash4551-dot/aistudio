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
import { firebaseClientConfig, firebaseConfigSource } from '@/src/config/firebase';
import { firebaseAuth, firestoreDb } from './firebaseApp';
import {
  handleFirestoreError,
  isFirestorePermissionError,
  OperationType,
} from './firestoreErrorHandler';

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

/**
 * Waits for Firebase Auth to finish initializing and returns the authenticated user.
 * Guarantees no Firestore query or write executes before authentication is ready.
 */
async function requireAuthenticatedUser(
  expectedUid?: string
): Promise<FirebaseUser> {
  await firebaseAuth.authStateReady();
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error('User is not authenticated');
  }
  if (expectedUid && user.uid !== expectedUid) {
    throw new Error('Authenticated user session mismatch. Please sign in again.');
  }
  return user;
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
  data: Partial<StoredWorkspaceDoc> & { id: string },
  documentCount: number
): Workspace {
  return {
    id: data.id,
    name:
      typeof data.name === 'string' && data.name.trim().length > 0
        ? data.name
        : 'Untitled Workspace',
    description: typeof data.description === 'string' ? data.description : '',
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

function sanitizeWorkspaceName(name: string): string {
  const trimmed = name.trim().slice(0, 80);
  return trimmed.length >= 2 ? trimmed : 'Workspace';
}

const inFlightProfileEnsures = new Map<
  string,
  Promise<{ preferences: UserPreferences; createdAt: string }>
>();

function sanitizePreferences(
  prefs: Partial<UserPreferences> | undefined,
  fallback: UserPreferences
): UserPreferences {
  const theme =
    prefs?.theme === 'light' ||
    prefs?.theme === 'dark' ||
    prefs?.theme === 'system'
      ? prefs.theme
      : fallback.theme === 'light' ||
          fallback.theme === 'dark' ||
          fallback.theme === 'system'
        ? fallback.theme
        : 'light';

  const rawWorkspaceId =
    typeof prefs?.defaultWorkspaceId === 'string'
      ? prefs.defaultWorkspaceId.trim().slice(0, 128)
      : '';
  const defaultWorkspaceId = rawWorkspaceId.length > 0 ? rawWorkspaceId : null;

  return {
    theme,
    defaultWorkspaceId,
    compactDocumentRows: Boolean(
      prefs?.compactDocumentRows ?? fallback.compactDocumentRows
    ),
  };
}

export const firestoreRepository = {
  async ensureUserProfile(
    firebaseUser: FirebaseUser,
    fallbackPreferences: UserPreferences
  ): Promise<{ preferences: UserPreferences; createdAt: string }> {
    const activeUser = await requireAuthenticatedUser(firebaseUser.uid);
    const uid = activeUser.uid;
    const existingPromise = inFlightProfileEnsures.get(uid);
    if (existingPromise) {
      return existingPromise;
    }

    const task = (async () => {
      const path = `users/${uid}`;
      const ref = doc(firestoreDb, 'users', uid);
      const safeFallback = sanitizePreferences(fallbackPreferences, {
        theme: 'light',
        defaultWorkspaceId: null,
        compactDocumentRows: false,
      });

      let snap;
      try {
        snap = await getDoc(ref);
      } catch (error) {
        if (
          firebaseConfigSource === 'env-override' &&
          isFirestorePermissionError(error)
        ) {
          console.warn(
            `[Firestore] Falling back to local preferences because "${path}" is not readable in project "${firebaseClientConfig.projectId}". Publish a /users/{userId} rule in Firebase Console to enable cloud profile sync.`
          );
          return {
            preferences: safeFallback,
            createdAt: new Date().toISOString(),
          };
        }
        handleFirestoreError(error, OperationType.GET, path);
      }

      if (snap.exists()) {
        const data = snap.data() as {
          preferences?: Partial<UserPreferences>;
          createdAt?: Timestamp | string;
        };
        return {
          preferences: sanitizePreferences(data.preferences, safeFallback),
          createdAt: toIsoString(data.createdAt),
        };
      }

      const displayName = (
        activeUser.displayName?.trim() ||
        activeUser.email?.split('@')[0] ||
        'Echo User'
      ).slice(0, 120);

      try {
        await setDoc(ref, {
          uid,
          email: (activeUser.email ?? '').trim(),
          displayName,
          role: 'user',
          preferences: safeFallback,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return {
          preferences: safeFallback,
          createdAt: new Date().toISOString(),
        };
      } catch (error) {
        if (
          firebaseConfigSource === 'env-override' &&
          isFirestorePermissionError(error)
        ) {
          console.warn(
            `[Firestore] Falling back to local preferences because "${path}" is not writable in project "${firebaseClientConfig.projectId}". Publish a /users/{userId} rule in Firebase Console to enable cloud profile sync.`
          );
          return {
            preferences: safeFallback,
            createdAt: new Date().toISOString(),
          };
        }
        // Handle multi-tab first-login race where another tab created the profile first
        try {
          const retrySnap = await getDoc(ref);
          if (retrySnap.exists()) {
            const data = retrySnap.data() as {
              preferences?: Partial<UserPreferences>;
              createdAt?: Timestamp | string;
            };
            return {
              preferences: sanitizePreferences(data.preferences, safeFallback),
              createdAt: toIsoString(data.createdAt),
            };
          }
        } catch {
          // Fall through to report the original create error
        }
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    })();

    inFlightProfileEnsures.set(uid, task);
    try {
      return await task;
    } finally {
      inFlightProfileEnsures.delete(uid);
    }
  },

  async saveUserPreferences(
    uid: string,
    preferences: UserPreferences
  ): Promise<void> {
    const user = await requireAuthenticatedUser(uid);
    const path = `users/${user.uid}`;
    const ref = doc(firestoreDb, 'users', user.uid);
    const safePrefs = sanitizePreferences(preferences, {
      theme: 'light',
      defaultWorkspaceId: null,
      compactDocumentRows: false,
    });
    try {
      await updateDoc(ref, {
        preferences: safePrefs,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (
        firebaseConfigSource === 'env-override' &&
        isFirestorePermissionError(error)
      ) {
        console.warn(
          `[Firestore] Preferences saved locally; "${path}" is not writable in project "${firebaseClientConfig.projectId}".`
        );
        return;
      }
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async listWorkspaces(expectedUid?: string): Promise<Workspace[]> {
    const user = await requireAuthenticatedUser(expectedUid);
    const path = 'workspaces';
    try {
      const workspaceQuery = query(
        collection(firestoreDb, 'workspaces'),
        where('ownerId', '==', user.uid),
        limit(100)
      );
      const snapshot = await getDocs(workspaceQuery);
      const workspaces = snapshot.docs
        .map((docSnap) =>
          mapStoredWorkspace(
            {
              ...(docSnap.data() as Partial<StoredWorkspaceDoc>),
              id: docSnap.id,
            },
            0
          )
        )
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      return workspaces;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async createWorkspace(workspace: Workspace): Promise<void> {
    const user = await requireAuthenticatedUser();
    const path = `workspaces/${workspace.id}`;
    const ref = doc(firestoreDb, 'workspaces', workspace.id);
    const safeCollections = (workspace.collections ?? []).slice(0, 50);

    try {
      await setDoc(ref, {
        id: workspace.id,
        ownerId: user.uid,
        name: sanitizeWorkspaceName(workspace.name),
        description: (workspace.description ?? '').slice(0, 300),
        collections: safeCollections,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateWorkspace(workspace: Workspace): Promise<void> {
    await requireAuthenticatedUser();
    const path = `workspaces/${workspace.id}`;
    const ref = doc(firestoreDb, 'workspaces', workspace.id);
    const safeCollections = (workspace.collections ?? []).slice(0, 50);

    try {
      await updateDoc(ref, {
        name: sanitizeWorkspaceName(workspace.name),
        description: (workspace.description ?? '').slice(0, 300),
        collections: safeCollections,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async saveWorkspace(uid: string, workspace: Workspace): Promise<void> {
    const user = await requireAuthenticatedUser(uid);
    const path = `workspaces/${workspace.id}`;
    const ref = doc(firestoreDb, 'workspaces', workspace.id);

    let existing;
    try {
      existing = await getDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    const safeCollections = (workspace.collections ?? []).slice(0, 50);
    if (existing.exists()) {
      try {
        await updateDoc(ref, {
          name: sanitizeWorkspaceName(workspace.name),
          description: (workspace.description ?? '').slice(0, 300),
          collections: safeCollections,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    } else {
      try {
        await setDoc(ref, {
          id: workspace.id,
          ownerId: user.uid,
          name: sanitizeWorkspaceName(workspace.name),
          description: (workspace.description ?? '').slice(0, 300),
          collections: safeCollections,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }
  },

  async deleteWorkspace(uid: string, workspaceId: string): Promise<void> {
    const user = await requireAuthenticatedUser(uid);
    const path = `workspaces/${workspaceId}`;
    try {
      // Unassign documents referencing this workspace first (skip gracefully if external project has no documents collection rule)
      try {
        const docsQuery = query(
          collection(firestoreDb, 'documents'),
          where('ownerId', '==', user.uid),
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
      } catch (docsError) {
        if (
          !(
            firebaseConfigSource === 'env-override' &&
            isFirestorePermissionError(docsError)
          )
        ) {
          throw docsError;
        }
      }

      await deleteDoc(doc(firestoreDb, 'workspaces', workspaceId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async listDocuments(expectedUid?: string): Promise<Document[]> {
    const user = await requireAuthenticatedUser(expectedUid);
    const path = 'documents';
    try {
      const documentsQuery = query(
        collection(firestoreDb, 'documents'),
        where('ownerId', '==', user.uid),
        limit(100)
      );
      const snapshot = await getDocs(documentsQuery);
      return snapshot.docs
        .map((docSnap) =>
          mapStoredDocument({
            ...(docSnap.data() as StoredDocumentDoc),
            id: docSnap.id,
          })
        )
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    } catch (error) {
      if (
        firebaseConfigSource === 'env-override' &&
        isFirestorePermissionError(error)
      ) {
        console.warn(
          `[Firestore] Collection "documents" is not permitted in project "${firebaseClientConfig.projectId}"; using backend document store instead.`
        );
        return [];
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async getDocument(documentId: string): Promise<Document | null> {
    await requireAuthenticatedUser();
    const path = `documents/${documentId}`;
    try {
      const snap = await getDoc(doc(firestoreDb, 'documents', documentId));
      if (!snap.exists()) {
        return null;
      }
      return mapStoredDocument({
        ...(snap.data() as StoredDocumentDoc),
        id: snap.id,
      });
    } catch (error) {
      if (
        firebaseConfigSource === 'env-override' &&
        isFirestorePermissionError(error)
      ) {
        return null;
      }
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async saveDocument(
    uid: string,
    documentRecord: Document,
    extractedChunkCount?: number
  ): Promise<void> {
    const user = await requireAuthenticatedUser(uid);
    const path = `documents/${documentRecord.id}`;
    const ref = doc(firestoreDb, 'documents', documentRecord.id);

    let existing;
    try {
      existing = await getDoc(ref);
    } catch (error) {
      if (
        firebaseConfigSource === 'env-override' &&
        isFirestorePermissionError(error)
      ) {
        console.warn(
          `[Firestore] Skipping cloud document sync for "${path}" (not permitted in project "${firebaseClientConfig.projectId}"); backend store remains authoritative.`
        );
        return;
      }
      handleFirestoreError(error, OperationType.GET, path);
    }

    const currentChunkCount = existing.exists()
      ? ((existing.data() as Partial<StoredDocumentDoc>).extractedChunkCount ?? 0)
      : 0;
    const chunkCount =
      extractedChunkCount !== undefined
        ? extractedChunkCount
        : currentChunkCount;

    if (existing.exists()) {
      try {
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
      } catch (error) {
        if (
          firebaseConfigSource === 'env-override' &&
          isFirestorePermissionError(error)
        ) {
          return;
        }
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    } else {
      try {
        await setDoc(ref, {
          id: documentRecord.id,
          ownerId: user.uid,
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
      } catch (error) {
        if (
          firebaseConfigSource === 'env-override' &&
          isFirestorePermissionError(error)
        ) {
          return;
        }
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }
  },

  async saveExtractedContent(
    uid: string,
    documentRecord: Document,
    content: ExtractedDocumentContent
  ): Promise<void> {
    const user = await requireAuthenticatedUser(uid);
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
    await this.saveDocument(user.uid, documentRecord, chunks.length);

    const extractedColPath = `documents/${documentRecord.id}/extracted`;
    try {
      // Check existing chunks to clean up stale chunks if reprocessed
      const existingSnap = await getDocs(
        query(
          collection(firestoreDb, 'documents', documentRecord.id, 'extracted'),
          where('ownerId', '==', user.uid),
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
            ownerId: user.uid,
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
      if (
        firebaseConfigSource === 'env-override' &&
        isFirestorePermissionError(error)
      ) {
        return;
      }
      handleFirestoreError(error, OperationType.WRITE, extractedColPath);
    }
  },

  async getExtractedContent(
    uid: string,
    documentId: string
  ): Promise<ExtractedDocumentContent | null> {
    const user = await requireAuthenticatedUser(uid);
    const path = `documents/${documentId}/extracted`;
    try {
      const q = query(
        collection(firestoreDb, 'documents', documentId, 'extracted'),
        where('ownerId', '==', user.uid),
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
      if (
        firebaseConfigSource === 'env-override' &&
        isFirestorePermissionError(error)
      ) {
        return null;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async deleteDocument(uid: string, documentId: string): Promise<void> {
    const user = await requireAuthenticatedUser(uid);
    const path = `documents/${documentId}`;
    try {
      const docRef = doc(firestoreDb, 'documents', documentId);
      const docSnap = await getDoc(docRef);

      let chunkDocs: Awaited<ReturnType<typeof getDocs>>['docs'] = [];
      try {
        const chunksSnap = await getDocs(
          query(
            collection(firestoreDb, 'documents', documentId, 'extracted'),
            where('ownerId', '==', user.uid),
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
      if (
        firebaseConfigSource === 'env-override' &&
        isFirestorePermissionError(error)
      ) {
        return;
      }
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};

