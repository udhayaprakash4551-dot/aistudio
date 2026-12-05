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
    toneClass: 'text-slate-600 dark:text-slate-300',
  },
  uploading: {
    label: 'Uploading',
    description: 'Transferring file bytes to server storage.',
    toneClass: 'text-blue-700 dark:text-blue-400',
  },
  uploaded: {
    label: 'Uploaded',
    description: 'Stored on server and awaiting extraction.',
    toneClass: 'text-amber-700 dark:text-amber-400',
  },
  processing: {
    label: 'Processing',
    description: 'Extracting structured text, tables, sections, or OCR.',
    toneClass: 'text-blue-700 dark:text-blue-400',
  },
  processed: {
    label: 'Processed',
    description: 'Content extracted into structured blocks ready for preview and RAG.',
    toneClass: 'text-emerald-700 dark:text-emerald-400',
  },
  failed: {
    label: 'Failed',
    description: 'Validation, upload, or extraction failed. Inspect details to retry.',
    toneClass: 'text-red-700 dark:text-red-400',
  },
};

export const DOCUMENT_LIFECYCLE_ORDER: readonly DocumentStatus[] = [
  'selected',
  'uploading',
  'processing',
  'processed',
  'failed',
] as const;
