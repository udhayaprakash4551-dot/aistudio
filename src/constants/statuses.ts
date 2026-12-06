import type { DocumentStatus } from '@/src/types';

export interface DocumentStatusMeta {
  label: string;
  description: string;
  toneClass: string;
}

export const DOCUMENT_STATUS_META: Record<DocumentStatus, DocumentStatusMeta> = {
  selected: {
    label: 'Selected',
    description: 'Validated locally and staged in the upload queue.',
    toneClass: 'text-[#4B2E83] dark:text-[#F5C477]',
  },
  uploading: {
    label: 'Uploading',
    description: 'Transferring file bytes to server storage.',
    toneClass: 'text-[#9671F6] dark:text-[#087CF0]',
  },
  uploaded: {
    label: 'Uploaded',
    description: 'Stored on server and awaiting extraction.',
    toneClass: 'text-amber-700 dark:text-[#F5C477]',
  },
  processing: {
    label: 'Processing',
    description: 'Extracting structured text, tables, sections, or OCR.',
    toneClass: 'text-[#4B2E83] dark:text-[#7AD2FF]',
  },
  processed: {
    label: 'Processed',
    description: 'Content extracted into structured blocks ready for preview and RAG.',
    toneClass: 'text-emerald-700 dark:text-[#00C99A]',
  },
  failed: {
    label: 'Failed',
    description: 'Validation, upload, or extraction failed. Inspect details to retry.',
    toneClass: 'text-red-700 dark:text-[#FF5E7E]',
  },
};

export const DOCUMENT_LIFECYCLE_ORDER: readonly DocumentStatus[] = [
  'selected',
  'uploading',
  'processing',
  'processed',
  'failed',
] as const;
