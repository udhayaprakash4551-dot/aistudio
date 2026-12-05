import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { ApiClientError } from '@/src/services/api/httpClient';
import { documentService } from '@/src/services/document/documentService';
import { workspaceService } from '@/src/services/document/workspaceService';
import {
  authService,
  formatFirebaseAuthError,
  type AuthSignInErrorDetails,
} from '@/src/services/firebase/authService';
import { firebaseAuth } from '@/src/services/firebase/firebaseApp';
import { formatFirestoreErrorForUi } from '@/src/services/firebase/firestoreErrorHandler';
import { firestoreRepository } from '@/src/services/firebase/firestoreRepository';
import { userProfileAdapter } from '@/src/services/storage/storageAdapter';
import type {
  CreateWorkspaceInput,
  Document,
  DocumentCollection,
  UpdateDocumentMetadataInput,
  UpdateWorkspaceInput,
  UploadQueueItem,
  User,
  UserPreferences,
  Workspace,
} from '@/src/types';
import { validateFileForUpload } from '@/src/utils/fileValidation';
import { createClientId } from '@/src/utils/formatters';

export interface ToastNotice {
  id: string;
  tone: 'info' | 'success' | 'error';
  message: string;
}

interface AppContextValue {
  authReady: boolean;
  isAuthenticated: boolean;
  authError: string | null;
  authErrorDetails: AuthSignInErrorDetails | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;

  user: User;
  updatePreferences: (patch: Partial<UserPreferences>) => void;

  workspaces: Workspace[];
  documents: Document[];
  activeWorkspaceId: string | null;
  activeWorkspace: Workspace | null;
  setActiveWorkspaceId: (workspaceId: string | null) => void;

  isInitialLoading: boolean;
  loadError: string | null;
  refreshAll: () => Promise<void>;

  uploadQueue: UploadQueueItem[];
  stageFiles: (
    files: FileList | File[],
    workspaceId: string | null,
    collectionId?: string | null
  ) => void;
  uploadQueuedItem: (
    clientId: string,
    options?: { allowDuplicate?: boolean }
  ) => Promise<void>;
  uploadAllSelected: () => Promise<void>;
  removeQueuedItem: (clientId: string) => void;
  clearCompletedQueue: () => void;

  reprocessDocument: (documentId: string) => Promise<Document>;
  updateDocumentMetadata: (
    documentId: string,
    updates: UpdateDocumentMetadataInput
  ) => Promise<Document>;
  deleteDocument: (documentId: string) => Promise<void>;

  createWorkspace: (input: CreateWorkspaceInput) => Promise<Workspace>;
  updateWorkspace: (
    workspaceId: string,
    input: UpdateWorkspaceInput
  ) => Promise<Workspace>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;
  createCollection: (
    workspaceId: string,
    name: string,
    description: string
  ) => Promise<DocumentCollection>;
  deleteCollection: (workspaceId: string, collectionId: string) => Promise<void>;

  notices: ToastNotice[];
  notify: (message: string, tone?: ToastNotice['tone']) => void;
  dismissNotice: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function applyThemeToDocument(theme: UserPreferences['theme']): void {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const useDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', useDark);
}

function withWorkspaceCounts(
  workspaces: Workspace[],
  documents: Document[]
): Workspace[] {
  const counts = new Map<string, number>();
  for (const doc of documents) {
    if (doc.workspaceId) {
      counts.set(doc.workspaceId, (counts.get(doc.workspaceId) ?? 0) + 1);
    }
  }
  return workspaces.map((ws) => ({
    ...ws,
    documentCount: counts.get(ws.id) ?? 0,
  }));
}

function buildStarterWorkspaces(uid: string): Workspace[] {
  const now = new Date().toISOString();
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'user';
  const researchId = `ws-${suffix}-research`;
  const opsId = `ws-${suffix}-ops`;

  return [
    {
      id: researchId,
      name: 'Product Research',
      description:
        'Organize customer interviews, competitive reports, and feature specifications for synthesis.',
      createdAt: now,
      updatedAt: now,
      documentCount: 0,
      collections: [
        {
          id: `col-${suffix}-interviews`,
          workspaceId: researchId,
          name: 'User Interviews',
          description: 'Transcripts, notes, and discovery summaries.',
          createdAt: now,
        },
        {
          id: `col-${suffix}-briefs`,
          workspaceId: researchId,
          name: 'Market Briefs',
          description: 'Industry whitepapers and competitor decks.',
          createdAt: now,
        },
      ],
    },
    {
      id: opsId,
      name: 'Operations & Policy',
      description:
        'Central workspace for internal handbooks, SOP spreadsheets, and scanned onboarding forms.',
      createdAt: now,
      updatedAt: now,
      documentCount: 0,
      collections: [
        {
          id: `col-${suffix}-sops`,
          workspaceId: opsId,
          name: 'Standard Procedures',
          description: 'Operational checklists and policy documents.',
          createdAt: now,
        },
      ],
    },
  ];
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorDetails, setAuthErrorDetails] =
    useState<AuthSignInErrorDetails | null>(null);

  const [user, setUser] = useState<User>(() =>
    userProfileAdapter.getCurrentUser()
  );
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(
    () => userProfileAdapter.loadPreferences().defaultWorkspaceId
  );
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [notices, setNotices] = useState<ToastNotice[]>([]);

  const notifiedFinishedIds = useRef<Set<string>>(new Set());
  const syncingExtractedIds = useRef<Set<string>>(new Set());
  const deletedDocumentIdsRef = useRef<Set<string>>(new Set());
  const uploadQueueRef = useRef<UploadQueueItem[]>([]);
  const inFlightRefreshRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);

  useEffect(() => {
    uploadQueueRef.current = uploadQueue;
  }, [uploadQueue]);

  const dismissNotice = useCallback((id: string) => {
    setNotices((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'info') => {
      const id = createClientId('notice');
      setNotices((prev) => [...prev, { id, tone, message }]);
      window.setTimeout(() => {
        setNotices((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    []
  );

  useEffect(() => {
    applyThemeToDocument(user.preferences.theme);
    if (user.preferences.theme !== 'system') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDocument('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [user.preferences.theme]);

  // Subscribe to Firebase Authentication session
  useEffect(() => {
    const unsubscribe = authService.subscribeToAuthState((nextUser) => {
      setFirebaseUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setAuthError(null);
        setAuthErrorDetails(null);
        setUser((prev) => ({
          ...prev,
          id: nextUser.uid,
          displayName:
            nextUser.displayName ||
            nextUser.email?.split('@')[0] ||
            'Echo User',
          email: nextUser.email ?? '',
          authProvider: 'firebase',
        }));
      } else {
        setWorkspaces([]);
        setDocuments([]);
        setUploadQueue([]);
        setIsInitialLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthErrorDetails(null);
    try {
      await authService.signInWithGoogle();
    } catch (error) {
      const details = formatFirebaseAuthError(error);
      setAuthError(details.message);
      setAuthErrorDetails(details);
    }
  }, []);

  const signOut = useCallback(async () => {
    await authService.signOut();
    notifiedFinishedIds.current.clear();
    syncingExtractedIds.current.clear();
    deletedDocumentIdsRef.current.clear();
    setWorkspaces([]);
    setDocuments([]);
    setUploadQueue([]);
    setActiveWorkspaceId(null);
  }, []);

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setUser((prev) => {
        const nextPreferences: UserPreferences = {
          ...prev.preferences,
          ...patch,
        };
        userProfileAdapter.savePreferences(nextPreferences);
        applyThemeToDocument(nextPreferences.theme);
        if (firebaseUser) {
          void firestoreRepository
            .saveUserPreferences(firebaseUser.uid, nextPreferences)
            .catch(() => undefined);
        }
        return {
          ...prev,
          preferences: nextPreferences,
        };
      });
    },
    [firebaseUser]
  );

  const syncProcessedDocumentToCloud = useCallback(
    async (uid: string, documentId: string) => {
      if (
        syncingExtractedIds.current.has(documentId) ||
        deletedDocumentIdsRef.current.has(documentId)
      ) {
        return;
      }
      syncingExtractedIds.current.add(documentId);
      try {
        const payload = await documentService.getDocumentContent(documentId);
        if (deletedDocumentIdsRef.current.has(documentId)) {
          return;
        }
        if (payload.document.status === 'processed' && payload.content) {
          await firestoreRepository.saveExtractedContent(
            uid,
            payload.document,
            payload.content
          );
        } else {
          await firestoreRepository.saveDocument(uid, payload.document);
        }
      } catch (error) {
        console.warn('[Echo Sync] Non-fatal cloud sync warning:', error);
      } finally {
        syncingExtractedIds.current.delete(documentId);
      }
    },
    []
  );

  const refreshAll = useCallback(async () => {
    if (!authReady || !firebaseUser) {
      setIsInitialLoading(false);
      return;
    }

    const uid = firebaseUser.uid;
    if (inFlightRefreshRef.current?.uid === uid) {
      return inFlightRefreshRef.current.promise;
    }

    const runRefresh = (async () => {
      setLoadError(null);
      setIsInitialLoading(true);
      let currentStep = 'authStateReady';

      try {
        await firebaseAuth.authStateReady();
        const activeUser = firebaseAuth.currentUser;
        if (!activeUser || activeUser.uid !== uid) {
          return;
        }

        currentStep = 'ensureUserProfile';
        const localPrefs = userProfileAdapter.loadPreferences();
        const profile = await firestoreRepository.ensureUserProfile(
          activeUser,
          localPrefs
        );
        userProfileAdapter.savePreferences(profile.preferences);
        setUser({
          id: uid,
          displayName:
            activeUser.displayName ||
            activeUser.email?.split('@')[0] ||
            'Echo User',
          email: activeUser.email ?? '',
          role: 'owner',
          authProvider: 'firebase',
          createdAt: profile.createdAt,
          preferences: profile.preferences,
        });

        currentStep = 'listWorkspaces & listDocuments';
        let [wsList, cloudDocs] = await Promise.all([
          firestoreRepository.listWorkspaces(uid),
          firestoreRepository.listDocuments(uid),
        ]);

        // Seed starter workspaces once in Firestore for new accounts using direct create (no pre-getDoc)
        if (wsList.length === 0) {
          currentStep = 'seedStarterWorkspaces';
          const starters = buildStarterWorkspaces(uid);
          await Promise.all(
            starters.map((ws) => firestoreRepository.createWorkspace(ws))
          );
          wsList = starters;
        }

        // Reconcile with backend persistent store for any documents updated while away
        currentStep = 'reconcileBackendDocuments';
        let mergedDocs = cloudDocs;
        try {
          const serverDocs = await documentService.listDocuments();
          if (serverDocs.length > 0) {
            const docMap = new Map<string, Document>(
              cloudDocs.map((doc) => [doc.id, doc])
            );

            for (const serverDoc of serverDocs) {
              const existing = docMap.get(serverDoc.id);
              if (!existing) {
                docMap.set(serverDoc.id, serverDoc);
                if (serverDoc.status === 'processed') {
                  void syncProcessedDocumentToCloud(uid, serverDoc.id);
                } else {
                  void firestoreRepository
                    .saveDocument(uid, serverDoc)
                    .catch(() => undefined);
                }
              } else if (
                existing.status === 'processing' &&
                serverDoc.status !== 'processing'
              ) {
                docMap.set(serverDoc.id, serverDoc);
                if (serverDoc.status === 'processed') {
                  void syncProcessedDocumentToCloud(uid, serverDoc.id);
                } else {
                  void firestoreRepository
                    .saveDocument(uid, serverDoc)
                    .catch(() => undefined);
                }
              }
            }

            mergedDocs = Array.from(docMap.values()).sort((a, b) =>
              b.uploadedAt.localeCompare(a.uploadedAt)
            );
          }
        } catch {
          // Cloud Firestore data remains authoritative even if backend check is transiently unavailable
        }

        const countedWorkspaces = withWorkspaceCounts(wsList, mergedDocs);
        setWorkspaces(countedWorkspaces);
        setDocuments(mergedDocs);
        setActiveWorkspaceId((current) => {
          if (current && countedWorkspaces.some((ws) => ws.id === current)) {
            return current;
          }
          const preferred = profile.preferences.defaultWorkspaceId;
          if (preferred && countedWorkspaces.some((ws) => ws.id === preferred)) {
            return preferred;
          }
          return countedWorkspaces[0]?.id ?? null;
        });
      } catch (error) {
        console.error(
          `[AppContext.refreshAll] Failed during step "${currentStep}" for uid=${uid}:`,
          error
        );
        const message =
          error instanceof ApiClientError
            ? error.message
            : formatFirestoreErrorForUi(error);
        setLoadError(message);
      } finally {
        setIsInitialLoading(false);
      }
    })();

    inFlightRefreshRef.current = { uid, promise: runRefresh };
    try {
      await runRefresh;
    } finally {
      if (inFlightRefreshRef.current?.promise === runRefresh) {
        inFlightRefreshRef.current = null;
      }
    }
  }, [authReady, firebaseUser, syncProcessedDocumentToCloud]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      void refreshAll();
    }
  }, [authReady, firebaseUser, refreshAll]);

  // Poll lightweight /api/documents/:id/status ONLY while documents are actively processing
  const processingDocIds = useMemo(() => {
    const ids = new Set<string>();
    for (const doc of documents) {
      if (doc.status === 'processing') {
        ids.add(doc.id);
      }
    }
    for (const item of uploadQueue) {
      if (item.status === 'processing' && item.uploadedDocumentId) {
        ids.add(item.uploadedDocumentId);
      }
    }
    return Array.from(ids);
  }, [documents, uploadQueue]);

  useEffect(() => {
    if (!firebaseUser || processingDocIds.length === 0) {
      return;
    }

    const uid = firebaseUser.uid;
    let cancelled = false;

    const pollStatuses = async () => {
      await Promise.all(
        processingDocIds.map(async (docId) => {
          if (cancelled || deletedDocumentIdsRef.current.has(docId)) {
            return;
          }
          try {
            const statusSnap = await documentService.getDocumentStatus(docId);
            if (cancelled || deletedDocumentIdsRef.current.has(docId)) {
              return;
            }

            setDocuments((prev) =>
              prev.map((doc) =>
                doc.id === docId
                  ? {
                      ...doc,
                      status: statusSnap.status,
                      processingProgress: statusSnap.processingProgress,
                      processingStage: statusSnap.processingStage,
                      wordCount: statusSnap.wordCount,
                      sectionCount: statusSnap.sectionCount,
                      blockCount: statusSnap.blockCount,
                      ocrUsed: statusSnap.ocrUsed,
                      warnings: statusSnap.warnings,
                      errorMessage: statusSnap.errorMessage,
                      extractionNotes: statusSnap.extractionNotes,
                      updatedAt: statusSnap.updatedAt,
                      processedAt: statusSnap.processedAt,
                      ragStatus: statusSnap.ragStatus,
                      ragChunkCount: statusSnap.ragChunkCount,
                      ragIndexedAt: statusSnap.ragIndexedAt,
                      ragEmbeddingModel: statusSnap.ragEmbeddingModel,
                    }
                  : doc
              )
            );

            setUploadQueue((prev) =>
              prev.map((item) => {
                if (item.uploadedDocumentId !== docId) {
                  return item;
                }
                return {
                  ...item,
                  status: statusSnap.status,
                  progress: statusSnap.processingProgress,
                  stageLabel: statusSnap.processingStage,
                  errorMessage: statusSnap.errorMessage,
                };
              })
            );

            if (
              (statusSnap.status === 'processed' ||
                statusSnap.status === 'failed') &&
              !notifiedFinishedIds.current.has(docId)
            ) {
              notifiedFinishedIds.current.add(docId);
              if (statusSnap.status === 'processed') {
                await syncProcessedDocumentToCloud(uid, docId);
                if (!deletedDocumentIdsRef.current.has(docId)) {
                  notify(
                    `Processed document (${statusSnap.wordCount ?? 0} words across ${statusSnap.sectionCount ?? 0} section(s)) and saved to cloud.`,
                    'success'
                  );
                }
              } else {
                const failedDoc = await documentService
                  .getDocument(docId)
                  .catch(() => null);
                if (failedDoc && !deletedDocumentIdsRef.current.has(docId)) {
                  void firestoreRepository
                    .saveDocument(uid, failedDoc)
                    .catch(() => undefined);
                }
                if (!deletedDocumentIdsRef.current.has(docId)) {
                  notify(
                    `Processing failed: ${statusSnap.errorMessage ?? 'Check document details.'}`,
                    'error'
                  );
                }
              }
            }
          } catch (pollErr) {
            // If document was deleted on backend (404), remove from active polling state
            if (
              pollErr instanceof ApiClientError &&
              pollErr.statusCode === 404
            ) {
              setUploadQueue((prev) =>
                prev.filter((item) => item.uploadedDocumentId !== docId)
              );
            }
          }
        })
      );
    };

    const timer = window.setInterval(() => {
      void pollStatuses();
    }, 900);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [firebaseUser, notify, processingDocIds, syncProcessedDocumentToCloud]);

  const stageFiles = useCallback(
    (
      fileInput: FileList | File[],
      workspaceId: string | null,
      collectionId: string | null = null
    ) => {
      const files = Array.from(fileInput);
      if (files.length === 0) {
        return;
      }

      const staged: UploadQueueItem[] = [];
      let skippedInQueueCount = 0;

      for (const file of files) {
        const alreadyInQueue =
          uploadQueue.some(
            (q) =>
              q.name === file.name &&
              q.sizeBytes === file.size &&
              q.workspaceId === workspaceId &&
              q.status !== 'failed'
          ) ||
          staged.some((s) => s.name === file.name && s.sizeBytes === file.size);

        if (alreadyInQueue) {
          skippedInQueueCount += 1;
          continue;
        }

        const validation = validateFileForUpload(file);
        const existingWorkspaceMatch = documents.find(
          (doc) =>
            doc.workspaceId === workspaceId &&
            doc.originalFileName.toLowerCase() === file.name.toLowerCase() &&
            doc.sizeBytes === file.size
        );

        staged.push({
          clientId: createClientId('queue'),
          file,
          name: file.name,
          sizeBytes: file.size,
          extension: validation.extension,
          category: validation.category,
          workspaceId,
          collectionId,
          status: validation.valid ? 'selected' : 'failed',
          progress: 0,
          stageLabel: validation.valid ? 'Ready to upload' : 'Validation failed',
          errorMessage: validation.valid
            ? null
            : (validation.error ?? 'Invalid file.'),
          isDuplicateWarning: Boolean(existingWorkspaceMatch),
          duplicateReason: existingWorkspaceMatch
            ? `Matches existing document "${existingWorkspaceMatch.name}" (${file.size} bytes) in this workspace.`
            : null,
          allowDuplicate: false,
        });
      }

      if (staged.length > 0) {
        setUploadQueue((prev) => [...staged, ...prev]);
      }

      const invalidCount = staged.filter((item) => item.status === 'failed').length;
      const duplicateCount = staged.filter((item) => item.isDuplicateWarning).length;
      const validCount = staged.length - invalidCount;

      if (skippedInQueueCount > 0 && staged.length === 0) {
        notify(
          `Skipped ${skippedInQueueCount} duplicate ${skippedInQueueCount === 1 ? 'file' : 'files'} already in the queue.`,
          'info'
        );
      } else if (invalidCount > 0) {
        notify(
          `${invalidCount} ${invalidCount === 1 ? 'file' : 'files'} failed validation. Review errors in the queue.`,
          'error'
        );
      } else if (duplicateCount > 0) {
        notify(
          `${duplicateCount} ${duplicateCount === 1 ? 'file appears' : 'files appear'} to duplicate an existing workspace document.`,
          'info'
        );
      } else if (validCount > 0) {
        notify(
          `${validCount} ${validCount === 1 ? 'file' : 'files'} selected and ready to upload.`,
          'info'
        );
      }
    },
    [documents, notify, uploadQueue]
  );

  const uploadQueuedItem = useCallback(
    async (clientId: string, options?: { allowDuplicate?: boolean }) => {
      if (!firebaseUser) {
        notify('Please sign in before uploading documents.', 'error');
        return;
      }

      const target = uploadQueueRef.current.find(
        (item) => item.clientId === clientId
      );
      if (
        !target ||
        target.status === 'uploading' ||
        target.status === 'processing' ||
        target.status === 'processed'
      ) {
        return;
      }

      const recheck = validateFileForUpload(target.file);
      if (!recheck.valid) {
        setUploadQueue((prev) =>
          prev.map((item) =>
            item.clientId === clientId
              ? {
                  ...item,
                  status: 'failed',
                  stageLabel: 'Validation failed',
                  errorMessage: recheck.error ?? 'File failed validation.',
                }
              : item
          )
        );
        return;
      }

      setUploadQueue((prev) =>
        prev.map((item) =>
          item.clientId === clientId
            ? {
                ...item,
                status: 'uploading',
                progress: 0,
                stageLabel: 'Uploading file...',
                errorMessage: null,
              }
            : item
        )
      );

      try {
        const created = await documentService.uploadDocument({
          file: target.file,
          workspaceId: target.workspaceId,
          collectionId: target.collectionId,
          allowDuplicate: options?.allowDuplicate ?? target.allowDuplicate,
          onProgress: (progress) => {
            setUploadQueue((prev) =>
              prev.map((item) =>
                item.clientId === clientId
                  ? {
                      ...item,
                      progress,
                      stageLabel: `Uploading (${progress}%)`,
                    }
                  : item
              )
            );
          },
        });

        deletedDocumentIdsRef.current.delete(created.id);
        notifiedFinishedIds.current.delete(created.id);

        setUploadQueue((prev) =>
          prev.map((item) =>
            item.clientId === clientId
              ? {
                  ...item,
                  status: created.status,
                  progress: created.processingProgress,
                  stageLabel:
                    created.processingStage ?? 'Processing document...',
                  uploadedDocumentId: created.id,
                  isDuplicateWarning: false,
                  duplicateReason: null,
                  errorMessage: created.errorMessage,
                }
              : item
          )
        );

        setDocuments((prev) => {
          const exists = prev.some((d) => d.id === created.id);
          if (exists) {
            return prev.map((d) => (d.id === created.id ? created : d));
          }
          setWorkspaces((wsPrev) =>
            wsPrev.map((ws) =>
              ws.id === created.workspaceId
                ? { ...ws, documentCount: ws.documentCount + 1 }
                : ws
            )
          );
          return [created, ...prev];
        });

        // Persist initial metadata record in Firestore non-fatally so backend processing is never interrupted
        try {
          await firestoreRepository.saveDocument(firebaseUser.uid, created, 0);
        } catch (cloudErr) {
          console.warn(
            '[Echo Upload] Non-fatal Firestore initial save warning:',
            cloudErr
          );
        }
      } catch (error) {
        const isDuplicateConflict =
          error instanceof ApiClientError &&
          error.code === 'DUPLICATE_DOCUMENT';
        const message =
          error instanceof ApiClientError
            ? error.message
            : error instanceof Error
              ? error.message
              : 'Upload failed unexpectedly.';

        setUploadQueue((prev) =>
          prev.map((item) =>
            item.clientId === clientId
              ? {
                  ...item,
                  status: 'failed',
                  progress: 0,
                  stageLabel: isDuplicateConflict
                    ? 'Duplicate detected'
                    : 'Upload failed',
                  isDuplicateWarning: isDuplicateConflict,
                  duplicateReason: isDuplicateConflict ? message : null,
                  errorMessage: message,
                }
              : item
          )
        );
        notify(`Could not upload "${target.name}": ${message}`, 'error');
      }
    },
    [firebaseUser, notify]
  );

  const uploadAllSelected = useCallback(async () => {
    const pendingIds = uploadQueueRef.current
      .filter((item) => item.status === 'selected')
      .map((item) => item.clientId);

    if (pendingIds.length === 0) {
      return;
    }

    // Bounded concurrency (max 2 parallel uploads) prevents XHR connection saturation
    const concurrency = Math.min(2, pendingIds.length);
    let cursor = 0;

    const runWorker = async () => {
      while (cursor < pendingIds.length) {
        const index = cursor;
        cursor += 1;
        const clientId = pendingIds[index];
        if (clientId) {
          await uploadQueuedItem(clientId);
        }
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => runWorker()));
  }, [uploadQueuedItem]);

  const removeQueuedItem = useCallback((clientId: string) => {
    setUploadQueue((prev) => prev.filter((item) => item.clientId !== clientId));
  }, []);

  const clearCompletedQueue = useCallback(() => {
    setUploadQueue((prev) =>
      prev.filter(
        (item) => item.status !== 'processed' && item.status !== 'uploaded'
      )
    );
  }, []);

  const reprocessDocument = useCallback(
    async (documentId: string): Promise<Document> => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }
      deletedDocumentIdsRef.current.delete(documentId);
      notifiedFinishedIds.current.delete(documentId);
      const updated = await documentService.reprocessDocument(documentId);

      setDocuments((prev) =>
        prev.map((doc) => (doc.id === documentId ? updated : doc))
      );
      setUploadQueue((prev) =>
        prev.map((item) =>
          item.uploadedDocumentId === documentId
            ? {
                ...item,
                status: updated.status,
                progress: updated.processingProgress,
                stageLabel: updated.processingStage,
                errorMessage: null,
              }
            : item
        )
      );

      try {
        await firestoreRepository.saveDocument(firebaseUser.uid, updated);
      } catch (cloudErr) {
        console.warn('[Echo Reprocess] Non-fatal Firestore save warning:', cloudErr);
      }

      notify(`Reprocessing "${updated.name}"...`, 'info');
      return updated;
    },
    [firebaseUser, notify]
  );

  const updateDocumentMetadata = useCallback(
    async (
      documentId: string,
      updates: UpdateDocumentMetadataInput
    ): Promise<Document> => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }

      const previous = documents.find((doc) => doc.id === documentId);
      let updated: Document;

      try {
        updated = await documentService.updateDocumentMetadata(
          documentId,
          updates
        );
      } catch (error) {
        // If backend file cache does not have the record, apply update against Firestore record
        if (
          error instanceof ApiClientError &&
          error.statusCode === 404 &&
          previous
        ) {
          updated = {
            ...previous,
            name: updates.name !== undefined ? updates.name : previous.name,
            description:
              updates.description !== undefined
                ? updates.description
                : previous.description,
            tags: updates.tags !== undefined ? updates.tags : previous.tags,
            workspaceId:
              updates.workspaceId !== undefined
                ? updates.workspaceId
                : previous.workspaceId,
            collectionId:
              updates.collectionId !== undefined
                ? updates.collectionId
                : previous.collectionId,
            updatedAt: new Date().toISOString(),
          };
        } else {
          throw error;
        }
      }

      try {
        await firestoreRepository.saveDocument(firebaseUser.uid, updated);
      } catch (cloudErr) {
        console.warn('[Echo Metadata] Non-fatal Firestore save warning:', cloudErr);
      }

      setDocuments((prev) =>
        prev.map((doc) => (doc.id === documentId ? updated : doc))
      );

      if (previous && previous.workspaceId !== updated.workspaceId) {
        setWorkspaces((prev) =>
          prev.map((ws) => {
            if (ws.id === previous.workspaceId) {
              return { ...ws, documentCount: Math.max(0, ws.documentCount - 1) };
            }
            if (ws.id === updated.workspaceId) {
              return { ...ws, documentCount: ws.documentCount + 1 };
            }
            return ws;
          })
        );
      }

      notify(`Saved metadata for "${updated.name}".`, 'success');
      return updated;
    },
    [documents, firebaseUser, notify]
  );

  const deleteDocument = useCallback(
    async (documentId: string) => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }

      const target = documents.find((doc) => doc.id === documentId);
      deletedDocumentIdsRef.current.add(documentId);

      // Remove original file, extracted content, vectors, and knowledge graph data on backend
      try {
        await documentService.deleteDocument(documentId);
      } catch (error) {
        if (!(error instanceof ApiClientError && error.statusCode === 404)) {
          deletedDocumentIdsRef.current.delete(documentId);
          const message =
            error instanceof Error
              ? error.message
              : 'Failed to delete document on server.';
          notify(`Could not remove "${target?.name ?? 'document'}": ${message}`, 'error');
          throw error;
        }
      }

      // Remove persistent metadata and extracted content chunks from Firestore
      try {
        await firestoreRepository.deleteDocument(firebaseUser.uid, documentId);
      } catch (error) {
        console.warn('[Knowly Delete] Firestore cleanup warning:', error);
      }

      notifiedFinishedIds.current.delete(documentId);
      setDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
      setUploadQueue((prev) =>
        prev.filter((item) => item.uploadedDocumentId !== documentId)
      );
      if (target?.workspaceId) {
        setWorkspaces((prev) =>
          prev.map((ws) =>
            ws.id === target.workspaceId
              ? { ...ws, documentCount: Math.max(0, ws.documentCount - 1) }
              : ws
          )
        );
      }
      notify(
        `Removed "${target?.name ?? 'document'}" along with its embeddings and knowledge data.`,
        'info'
      );
    },
    [documents, firebaseUser, notify]
  );

  const createWorkspace = useCallback(
    async (input: CreateWorkspaceInput): Promise<Workspace> => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }

      const now = new Date().toISOString();
      const created: Workspace = {
        id: `ws-${createClientId('item').replace(/[^a-zA-Z0-9_-]/g, '')}`,
        name: input.name.trim(),
        description: input.description.trim().slice(0, 300),
        createdAt: now,
        updatedAt: now,
        documentCount: 0,
        collections: [],
      };

      await firestoreRepository.createWorkspace(created);
      void workspaceService
        .createWorkspace({
          id: created.id,
          name: created.name,
          description: created.description,
        })
        .catch(() => undefined);

      setWorkspaces((prev) => [...prev, created]);
      setActiveWorkspaceId(created.id);
      notify(`Created workspace "${created.name}".`, 'success');
      return created;
    },
    [firebaseUser, notify]
  );

  const updateWorkspace = useCallback(
    async (
      workspaceId: string,
      input: UpdateWorkspaceInput
    ): Promise<Workspace> => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }

      const existing = workspaces.find((ws) => ws.id === workspaceId);
      if (!existing) {
        throw new Error('Workspace not found.');
      }

      const updated: Workspace = {
        ...existing,
        name: input.name !== undefined ? input.name.trim() : existing.name,
        description:
          input.description !== undefined
            ? input.description.trim().slice(0, 300)
            : existing.description,
        updatedAt: new Date().toISOString(),
      };

      await firestoreRepository.updateWorkspace(updated);
      void workspaceService
        .updateWorkspace(workspaceId, input)
        .catch(() => undefined);

      setWorkspaces((prev) =>
        prev.map((ws) => (ws.id === workspaceId ? updated : ws))
      );
      notify(`Updated workspace "${updated.name}".`, 'success');
      return updated;
    },
    [firebaseUser, notify, workspaces]
  );

  const deleteWorkspace = useCallback(
    async (workspaceId: string) => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }

      const target = workspaces.find((ws) => ws.id === workspaceId);
      await firestoreRepository.deleteWorkspace(firebaseUser.uid, workspaceId);
      void workspaceService.deleteWorkspace(workspaceId).catch(() => undefined);

      setWorkspaces((prev) => {
        const next = prev.filter((ws) => ws.id !== workspaceId);
        setActiveWorkspaceId((current) =>
          current === workspaceId ? (next[0]?.id ?? null) : current
        );
        return next;
      });
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.workspaceId === workspaceId
            ? { ...doc, workspaceId: null, collectionId: null }
            : doc
        )
      );
      notify(
        `Deleted workspace "${target?.name ?? ''}". Assigned documents remain in Unassigned Library.`,
        'info'
      );
    },
    [firebaseUser, notify, workspaces]
  );

  const createCollection = useCallback(
    async (
      workspaceId: string,
      name: string,
      description: string
    ): Promise<DocumentCollection> => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }

      const existing = workspaces.find((ws) => ws.id === workspaceId);
      if (!existing) {
        throw new Error('Workspace not found.');
      }

      const created: DocumentCollection = {
        id: `col-${createClientId('item').replace(/[^a-zA-Z0-9_-]/g, '')}`,
        workspaceId,
        name: name.trim(),
        description: description.trim().slice(0, 240),
        createdAt: new Date().toISOString(),
      };

      const updatedWorkspace: Workspace = {
        ...existing,
        collections: [...existing.collections, created],
        updatedAt: new Date().toISOString(),
      };

      await firestoreRepository.updateWorkspace(updatedWorkspace);

      setWorkspaces((prev) =>
        prev.map((ws) => (ws.id === workspaceId ? updatedWorkspace : ws))
      );
      notify(`Added collection "${created.name}".`, 'success');
      return created;
    },
    [firebaseUser, notify, workspaces]
  );

  const deleteCollection = useCallback(
    async (workspaceId: string, collectionId: string) => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }

      const existing = workspaces.find((ws) => ws.id === workspaceId);
      if (!existing) {
        return;
      }

      const updatedWorkspace: Workspace = {
        ...existing,
        collections: existing.collections.filter(
          (col) => col.id !== collectionId
        ),
        updatedAt: new Date().toISOString(),
      };

      await firestoreRepository.updateWorkspace(updatedWorkspace);

      // Clear collectionId on affected documents in Firestore
      const affectedDocs = documents.filter(
        (doc) => doc.collectionId === collectionId
      );
      await Promise.all(
        affectedDocs.map((doc) =>
          firestoreRepository
            .saveDocument(firebaseUser.uid, { ...doc, collectionId: null })
            .catch(() => undefined)
        )
      );

      setWorkspaces((prev) =>
        prev.map((ws) => (ws.id === workspaceId ? updatedWorkspace : ws))
      );
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.collectionId === collectionId
            ? { ...doc, collectionId: null }
            : doc
        )
      );
      notify('Removed collection.', 'info');
    },
    [documents, firebaseUser, notify, workspaces]
  );

  const activeWorkspace = useMemo(
    () => workspaces.find((ws) => ws.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId]
  );

  const value: AppContextValue = useMemo(
    () => ({
      authReady,
      isAuthenticated: Boolean(firebaseUser),
      authError,
      authErrorDetails,
      signInWithGoogle,
      signOut,
      user,
      updatePreferences,
      workspaces,
      documents,
      activeWorkspaceId,
      activeWorkspace,
      setActiveWorkspaceId,
      isInitialLoading,
      loadError,
      refreshAll,
      uploadQueue,
      stageFiles,
      uploadQueuedItem,
      uploadAllSelected,
      removeQueuedItem,
      clearCompletedQueue,
      reprocessDocument,
      updateDocumentMetadata,
      deleteDocument,
      createWorkspace,
      updateWorkspace,
      deleteWorkspace,
      createCollection,
      deleteCollection,
      notices,
      notify,
      dismissNotice,
    }),
    [
      authReady,
      firebaseUser,
      authError,
      authErrorDetails,
      signInWithGoogle,
      signOut,
      user,
      updatePreferences,
      workspaces,
      documents,
      activeWorkspaceId,
      activeWorkspace,
      isInitialLoading,
      loadError,
      refreshAll,
      uploadQueue,
      stageFiles,
      uploadQueuedItem,
      uploadAllSelected,
      removeQueuedItem,
      clearCompletedQueue,
      reprocessDocument,
      updateDocumentMetadata,
      deleteDocument,
      createWorkspace,
      updateWorkspace,
      deleteWorkspace,
      createCollection,
      deleteCollection,
      notices,
      notify,
      dismissNotice,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider.');
  }
  return ctx;
}
