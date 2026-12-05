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

export const documentService = {
  async listDocuments(workspaceId?: string): Promise<Document[]> {
    const query = workspaceId
      ? `?workspaceId=${encodeURIComponent(workspaceId)}`
      : '';
    const data = await apiRequest<{ documents: Document[] }>(`/documents${query}`);
    return data.documents;
  },

  async getDocument(documentId: string): Promise<Document> {
    const data = await apiRequest<{ document: Document }>(
      `/documents/${encodeURIComponent(documentId)}`
    );
    return data.document;
  },

  async getDocumentStatus(documentId: string): Promise<DocumentProcessingStatus> {
    const data = await apiRequest<{ status: DocumentProcessingStatus }>(
      `/documents/${encodeURIComponent(documentId)}/status`
    );
    return data.status;
  },

  async getDocumentContent(documentId: string): Promise<DocumentContentResponse> {
    return apiRequest<DocumentContentResponse>(
      `/documents/${encodeURIComponent(documentId)}/content`
    );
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

    const data = await apiUploadWithProgress<{ document: Document }>(
      '/documents/upload',
      formData,
      options.onProgress
    );
    return data.document;
  },

  async reprocessDocument(documentId: string): Promise<Document> {
    const data = await apiRequest<{ document: Document }>(
      `/documents/${encodeURIComponent(documentId)}/reprocess`,
      {
        method: 'POST',
      }
    );
    return data.document;
  },

  async updateDocumentMetadata(
    documentId: string,
    updates: UpdateDocumentMetadataInput
  ): Promise<Document> {
    const data = await apiRequest<{ document: Document }>(
      `/documents/${encodeURIComponent(documentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }
    );
    return data.document;
  },

  async deleteDocument(documentId: string): Promise<void> {
    await apiRequest<{ deleted: boolean }>(
      `/documents/${encodeURIComponent(documentId)}`,
      {
        method: 'DELETE',
      }
    );
  },
};
