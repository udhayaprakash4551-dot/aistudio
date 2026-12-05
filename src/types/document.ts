export type DocumentStatus =
  | 'selected'
  | 'uploading'
  | 'uploaded'
  | 'processing'
  | 'processed'
  | 'failed';

export type SupportedFileCategory =
  | 'pdf'
  | 'presentation'
  | 'document'
  | 'text'
  | 'spreadsheet'
  | 'image';

export type ContentBlockType =
  | 'heading'
  | 'paragraph'
  | 'table'
  | 'list'
  | 'ocr_text';

export type SectionType =
  | 'page'
  | 'slide'
  | 'worksheet'
  | 'document'
  | 'image';

export interface ContentLocation {
  sectionType: SectionType;
  sectionIndex: number;
  sectionLabel: string;
  pageNumber?: number;
  slideNumber?: number;
  sheetName?: string;
  rowRange?: {
    start: number;
    end: number;
  };
}

export interface ExtractedTable {
  headers: string[];
  rows: string[][];
  rowCount: number;
  columnCount: number;
  truncated?: boolean;
}

export interface ContentBlock {
  id: string;
  order: number;
  type: ContentBlockType;
  level?: number;
  text: string;
  items?: string[];
  table?: ExtractedTable;
  location: ContentLocation;
  confidence?: number;
  wordCount: number;
}

export interface ExtractedSection {
  id: string;
  sectionType: SectionType;
  index: number;
  label: string;
  title?: string;
  wordCount: number;
  blockIds: string[];
  ocrUsed?: boolean;
  ocrConfidence?: number;
  warnings: string[];
}

export interface ExtractedDocumentMetadata {
  title?: string;
  author?: string;
  subject?: string;
  pageCount?: number;
  slideCount?: number;
  sheetCount?: number;
  sheetNames?: string[];
  rowCount?: number;
  columnCount?: number;
  wordCount: number;
  characterCount: number;
  blockCount: number;
  checksumSha256: string;
}

export interface ExtractedDocumentContent {
  documentId: string;
  originalFileName: string;
  format: string;
  category: SupportedFileCategory;
  extractorName: string;
  extractedAt: string;
  processingDurationMs: number;
  ocrUsed: boolean;
  ocrAverageConfidence?: number;
  metadata: ExtractedDocumentMetadata;
  sections: ExtractedSection[];
  blocks: ContentBlock[];
  warnings: string[];
}

export interface DocumentCollection {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  createdAt: string;
}

export type RagIndexStatus = 'pending' | 'indexing' | 'indexed' | 'failed';

export interface Document {
  id: string;
  name: string;
  originalFileName: string;
  storedFileName: string;
  mimeType: string;
  extension: string;
  category: SupportedFileCategory;
  sizeBytes: number;
  checksumSha256: string;
  status: DocumentStatus;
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

export interface UploadQueueItem {
  clientId: string;
  file: File;
  name: string;
  sizeBytes: number;
  extension: string;
  category: SupportedFileCategory | null;
  workspaceId: string | null;
  collectionId: string | null;
  status: DocumentStatus;
  progress: number;
  stageLabel: string | null;
  errorMessage: string | null;
  isDuplicateWarning?: boolean;
  duplicateReason?: string | null;
  allowDuplicate?: boolean;
  uploadedDocumentId?: string;
}

export interface FileValidationResult {
  valid: boolean;
  extension: string;
  category: SupportedFileCategory | null;
  error?: string;
}

export interface UpdateDocumentMetadataInput {
  name?: string;
  description?: string;
  tags?: string[];
  workspaceId?: string | null;
  collectionId?: string | null;
}
