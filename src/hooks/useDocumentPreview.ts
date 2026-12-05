import { useCallback, useEffect, useState } from 'react';
import { ApiClientError } from '@/src/services/api/httpClient';
import { documentService } from '@/src/services/document/documentService';
import { authService } from '@/src/services/firebase/authService';
import { firestoreRepository } from '@/src/services/firebase/firestoreRepository';
import type { Document, ExtractedDocumentContent } from '@/src/types';

export function useDocumentPreview(documentId: string | undefined) {
  const [documentRecord, setDocumentRecord] = useState<Document | null>(null);
  const [content, setContent] = useState<ExtractedDocumentContent | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPreview = useCallback(async () => {
    if (!documentId) {
      setIsLoading(false);
      setError('Missing document ID.');
      return;
    }

    const uid = authService.getCurrentUser()?.uid;

    try {
      const response = await documentService.getDocumentContent(documentId);
      setDocumentRecord(response.document);
      setContent(response.content);
      setError(null);

      // Ensure Firestore stays synchronized when processed content is retrieved from backend
      if (uid && response.document.status === 'processed' && response.content) {
        void firestoreRepository
          .saveExtractedContent(uid, response.document, response.content)
          .catch(() => undefined);
      }
      return;
    } catch (apiError) {
      // Fall back to persisted Firestore record & extracted content chunks if backend storage does not have it
      if (uid) {
        try {
          const cloudDoc = await firestoreRepository.getDocument(documentId);
          if (cloudDoc) {
            const cloudContent = await firestoreRepository.getExtractedContent(
              uid,
              documentId
            );
            setDocumentRecord(cloudDoc);
            setContent(cloudContent);
            setError(null);
            return;
          }
        } catch {
          // Proceed to surface original error below
        }
      }

      setError(
        apiError instanceof ApiClientError
          ? apiError.message
          : 'Unable to load document preview.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    setIsLoading(true);
    void loadPreview();
  }, [loadPreview]);

  // Poll lightweight /status endpoint while processing, then load full content once complete
  useEffect(() => {
    if (!documentId || !documentRecord || documentRecord.status !== 'processing') {
      return;
    }

    let cancelled = false;
    const pollStatus = async () => {
      try {
        const statusSnap = await documentService.getDocumentStatus(documentId);
        if (cancelled) {
          return;
        }

        if (statusSnap.status === 'processing') {
          setDocumentRecord((prev) =>
            prev
              ? {
                  ...prev,
                  status: statusSnap.status,
                  processingProgress: statusSnap.processingProgress,
                  processingStage: statusSnap.processingStage,
                  updatedAt: statusSnap.updatedAt,
                }
              : prev
          );
        } else {
          await loadPreview();
        }
      } catch {
        // Ignore transient polling hiccups; next tick retries
      }
    };

    const timer = window.setInterval(() => {
      void pollStatus();
    }, 900);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [documentId, documentRecord, loadPreview]);

  return {
    documentRecord,
    content,
    isLoading,
    error,
    reload: loadPreview,
  };
}
