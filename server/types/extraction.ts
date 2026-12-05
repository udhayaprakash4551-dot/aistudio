import type { ServerFileCategory } from '../utils/fileValidation.ts';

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
  category: ServerFileCategory;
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

export interface RawBlockDraft {
  type: ContentBlockType;
  level?: number;
  text?: string;
  items?: string[];
  table?: ExtractedTable;
  confidence?: number;
  rowRange?: {
    start: number;
    end: number;
  };
}

export interface RawSectionDraft {
  sectionType: SectionType;
  index: number;
  label: string;
  title?: string;
  pageNumber?: number;
  slideNumber?: number;
  sheetName?: string;
  ocrUsed?: boolean;
  ocrConfidence?: number;
  warnings?: string[];
  blocks: RawBlockDraft[];
}

export interface RawExtractionOutput {
  extractorName: string;
  metadata?: {
    title?: string;
    author?: string;
    subject?: string;
    pageCount?: number;
    slideCount?: number;
    sheetCount?: number;
    sheetNames?: string[];
    rowCount?: number;
    columnCount?: number;
  };
  sections: RawSectionDraft[];
  warnings?: string[];
}

export type ProgressCallback = (progress: number, stage: string) => void;

export interface DocumentExtractorContext {
  documentId: string;
  filePath: string;
  originalFileName: string;
  extension: string;
  mimeType: string;
  onProgress: ProgressCallback;
}

export interface DocumentExtractor {
  readonly name: string;
  readonly supportedExtensions: readonly string[];
  extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput>;
}
