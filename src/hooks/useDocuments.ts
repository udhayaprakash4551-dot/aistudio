import { useMemo } from 'react';
import { useAppContext } from '@/src/contexts/AppContext';
import type { DocumentStatus, SupportedFileCategory } from '@/src/types';

export interface DocumentFilters {
  search: string;
  workspaceId: string; // 'all' | 'unassigned' | workspaceId
  category: SupportedFileCategory | 'all';
  status: DocumentStatus | 'all';
}

export function useDocuments(filters?: Partial<DocumentFilters>) {
  const {
    documents,
    uploadQueue,
    stageFiles,
    uploadQueuedItem,
    uploadAllSelected,
    removeQueuedItem,
    clearCompletedQueue,
    reprocessDocument,
    updateDocumentMetadata,
    deleteDocument,
  } = useAppContext();

  const filteredDocuments = useMemo(() => {
    const query = (filters?.search ?? '').trim().toLowerCase();
    const workspaceId = filters?.workspaceId ?? 'all';
    const category = filters?.category ?? 'all';
    const status = filters?.status ?? 'all';

    return documents.filter((doc) => {
      if (workspaceId === 'unassigned' && doc.workspaceId !== null) {
        return false;
      }
      if (
        workspaceId !== 'all' &&
        workspaceId !== 'unassigned' &&
        doc.workspaceId !== workspaceId
      ) {
        return false;
      }
      if (category !== 'all' && doc.category !== category) {
        return false;
      }
      if (status !== 'all' && doc.status !== status) {
        return false;
      }
      if (query) {
        const haystack = [
          doc.name,
          doc.originalFileName,
          doc.description,
          doc.extension,
          ...doc.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [
    documents,
    filters?.search,
    filters?.workspaceId,
    filters?.category,
    filters?.status,
  ]);

  const statusCounts = useMemo(() => {
    const counts: Record<DocumentStatus, number> = {
      selected: 0,
      uploading: 0,
      uploaded: 0,
      processing: 0,
      processed: 0,
      failed: 0,
    };

    for (const item of uploadQueue) {
      if (item.status === 'selected') counts.selected += 1;
      if (item.status === 'uploading') counts.uploading += 1;
      if (item.status === 'failed' && !item.uploadedDocumentId) {
        counts.failed += 1;
      }
    }

    for (const doc of documents) {
      counts[doc.status] += 1;
    }

    return counts;
  }, [documents, uploadQueue]);

  const totalStorageBytes = useMemo(
    () => documents.reduce((sum, doc) => sum + doc.sizeBytes, 0),
    [documents]
  );

  return {
    documents,
    filteredDocuments,
    uploadQueue,
    statusCounts,
    totalStorageBytes,
    stageFiles,
    uploadQueuedItem,
    uploadAllSelected,
    removeQueuedItem,
    clearCompletedQueue,
    reprocessDocument,
    updateDocumentMetadata,
    deleteDocument,
  };
}
