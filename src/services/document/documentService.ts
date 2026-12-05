import { APP_CONFIG } from '@/src/config/app';
import {
  apiFetchBlob,
  apiRequest,
  apiUploadWithProgress,
} from '@/src/services/api/httpClient';
import type {
  Document,
  DocumentStatus,
  ExtractedDocumentContent,
  UpdateDocumentMetadataInput,
} from '@/src/types';

export interface UploadDocumentOptions {
  file: File;
  workspaceId: string | null;
  collectionId?: string | null;
  description?: string;
  tags?: string[];
  allowDuplicate?: boolean;
  onProgress?: (percent: number) => void;
}

export interface DocumentContentResponse {
  document: Document;
  content: ExtractedDocumentContent | null;
}

export interface DocumentProcessingStatus {
  id: string;
  status: DocumentStatus;
  processingProgress: number;
  processingStage: string | null;
  wordCount: number | null;
  sectionCount: number | null;
  blockCount: number | null;
  ocrUsed: boolean;
  warnings: string[];
  errorMessage: string | null;
  extractionNotes: string;
  uploadedAt: string;
  updatedAt: string;
  processedAt: string | null;
  ragStatus?: 'pending' | 'indexing' | 'indexed' | 'failed';
  ragChunkCount?: number | null;
  ragIndexedAt?: string | null;
  ragEmbeddingModel?: string | null;
}

function normalizeDocument(doc: Document): Document {
  return {
    ...doc,
    name: doc?.name || doc?.originalFileName || 'Untitled document',
    originalFileName: doc?.originalFileName || doc?.name || 'document',
    extension: typeof doc?.extension === 'string' ? doc.extension : '',
    mimeType: typeof doc?.mimeType === 'string' ? doc.mimeType : 'application/octet-stream',
    sizeBytes: typeof doc?.sizeBytes === 'number' && Number.isFinite(doc.sizeBytes) ? doc.sizeBytes : 0,
    tags: Array.isArray(doc?.tags) ? doc.tags : [],
    warnings: Array.isArray(doc?.warnings) ? doc.warnings : [],
    description: typeof doc?.description === 'string' ? doc.description : '',
    extractionNotes: typeof doc?.extractionNotes === 'string' ? doc.extractionNotes : '',
    processingProgress:
      typeof doc?.processingProgress === 'number' && Number.isFinite(doc.processingProgress)
        ? doc.processingProgress
        : doc?.status === 'processed'
          ? 100
          : 0,
  };
}

export const documentService = {
  async listDocuments(workspaceId?: string): Promise<Document[]> {
    const query = workspaceId
      ? `?workspaceId=${encodeURIComponent(workspaceId)}`
      : '';
    const data = await apiRequest<{ documents?: Document[] }>(`/documents${query}`);
    return Array.isArray(data?.documents)
      ? data.documents.filter(Boolean).map(normalizeDocument)
      : [];
  },

  async getDocument(documentId: string): Promise<Document> {
    const data = await apiRequest<{ document?: Document }>(
      `/documents/${encodeURIComponent(documentId)}`
    );
    if (!data?.document) {
      throw new Error('Server returned an empty document record.');
    }
    return normalizeDocument(data.document);
  },

  async getDocumentStatus(documentId: string): Promise<DocumentProcessingStatus> {
    const data = await apiRequest<{ status?: DocumentProcessingStatus }>(
      `/documents/${encodeURIComponent(documentId)}/status`
    );
    if (!data?.status) {
      throw new Error('Server returned an empty document status.');
    }
    return {
      ...data.status,
      warnings: Array.isArray(data.status.warnings) ? data.status.warnings : [],
    };
  },

  async getDocumentContent(documentId: string): Promise<DocumentContentResponse> {
    const data = await apiRequest<DocumentContentResponse>(
      `/documents/${encodeURIComponent(documentId)}/content`
    );
    if (!data?.document) {
      throw new Error('Server returned an empty document content response.');
    }
    return {
      document: normalizeDocument(data.document),
      content: data.content ?? null,
    };
  },

  getOriginalFileUrl(documentId: string, download = false): string {
    const suffix = download ? '?download=1' : '';
    return `${APP_CONFIG.apiBaseUrl}/documents/${encodeURIComponent(documentId)}/file${suffix}`;
  },

  async fetchOriginalFileBlob(
    documentId: string,
    download = false
  ): Promise<{ blob: Blob; contentType: string }> {
    const suffix = download ? '?download=1' : '';
    return apiFetchBlob(
      `/documents/${encodeURIComponent(documentId)}/file${suffix}`
    );
  },

  async fetchOriginalTextFile(documentId: string): Promise<string> {
    const { blob } = await this.fetchOriginalFileBlob(documentId, false);
    return blob.text();
  },

  async uploadDocument(options: UploadDocumentOptions): Promise<Document> {
    const formData = new FormData();
    formData.append('file', options.file);
    if (options.workspaceId) {
      formData.append('workspaceId', options.workspaceId);
    }
    if (options.collectionId) {
      formData.append('collectionId', options.collectionId);
    }
    if (options.description) {
      formData.append('description', options.description);
    }
    if (options.tags && options.tags.length > 0) {
      formData.append('tags', options.tags.join(','));
    }
    if (options.allowDuplicate) {
      formData.append('allowDuplicate', 'true');
    }

    const data = await apiUploadWithProgress<{ document?: Document }>(
      '/documents/upload',
      formData,
      options.onProgress
    );
    if (!data?.document) {
      throw new Error('Server did not return a created document record.');
    }
    return normalizeDocument(data.document);
  },

  async reprocessDocument(documentId: string): Promise<Document> {
    const data = await apiRequest<{ document?: Document }>(
      `/documents/${encodeURIComponent(documentId)}/reprocess`,
      {
        method: 'POST',
      }
    );
    if (!data?.document) {
      throw new Error('Server did not return the reprocessed document record.');
    }
    return normalizeDocument(data.document);
  },

  async updateDocumentMetadata(
    documentId: string,
    updates: UpdateDocumentMetadataInput
  ): Promise<Document> {
    const data = await apiRequest<{ document?: Document }>(
      `/documents/${encodeURIComponent(documentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }
    );
    if (!data?.document) {
      throw new Error('Server did not return the updated document record.');
    }
    return normalizeDocument(data.document);
  },

  async deleteDocument(documentId: string): Promise<void> {
    await apiRequest<{ deleted?: boolean }>(
      `/documents/${encodeURIComponent(documentId)}`,
      {
        method: 'DELETE',
      }
    );
  },
};
