import type { SupportedFileCategory } from '@/src/types';

export interface SupportedFileTypeSpec {
  extension: string;
  mimeTypes: readonly string[];
  category: SupportedFileCategory;
  shortLabel: string;
  groupLabel: string;
}

export const SUPPORTED_FILE_TYPES: readonly SupportedFileTypeSpec[] = [
  {
    extension: '.pdf',
    mimeTypes: ['application/pdf', 'application/x-pdf'],
    category: 'pdf',
    shortLabel: 'PDF',
    groupLabel: 'PDF Documents',
  },
  {
    extension: '.ppt',
    mimeTypes: [
      'application/vnd.ms-powerpoint',
      'application/mspowerpoint',
      'application/powerpoint',
      'application/x-mspowerpoint',
      'application/vnd.ms-office',
      'application/x-ole-storage',
      'application/cdfv2',
    ],
    category: 'presentation',
    shortLabel: 'PPT',
    groupLabel: 'Presentations',
  },
  {
    extension: '.pptx',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip',
      'application/x-zip-compressed',
      'application/vnd.ms-office',
      'application/vnd.ms-powerpoint',
    ],
    category: 'presentation',
    shortLabel: 'PPTX',
    groupLabel: 'Presentations',
  },
  {
    extension: '.doc',
    mimeTypes: [
      'application/msword',
      'application/vnd.ms-word',
      'application/x-msword',
      'application/vnd.ms-office',
      'application/rtf',
      'text/rtf',
      'application/x-ole-storage',
      'application/cdfv2',
      'text/html',
    ],
    category: 'document',
    shortLabel: 'DOC',
    groupLabel: 'Word Documents',
  },
  {
    extension: '.docx',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
      'application/x-zip-compressed',
      'application/vnd.ms-office',
      'application/msword',
    ],
    category: 'document',
    shortLabel: 'DOCX',
    groupLabel: 'Word Documents',
  },
  {
    extension: '.txt',
    mimeTypes: ['text/plain', 'text/markdown', 'text/x-markdown'],
    category: 'text',
    shortLabel: 'TXT',
    groupLabel: 'Plain Text',
  },
  {
    extension: '.csv',
    mimeTypes: [
      'text/csv',
      'application/csv',
      'text/plain',
      'application/vnd.ms-excel',
      'text/x-csv',
      'application/x-csv',
      'text/comma-separated-values',
    ],
    category: 'spreadsheet',
    shortLabel: 'CSV',
    groupLabel: 'Spreadsheets & CSV',
  },
  {
    extension: '.xls',
    mimeTypes: [
      'application/vnd.ms-excel',
      'application/excel',
      'application/x-excel',
      'application/x-msexcel',
      'application/vnd.ms-office',
      'application/x-ole-storage',
      'application/cdfv2',
      'text/html',
      'application/xml',
      'text/xml',
    ],
    category: 'spreadsheet',
    shortLabel: 'XLS',
    groupLabel: 'Spreadsheets & CSV',
  },
  {
    extension: '.xlsx',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/zip',
      'application/x-zip-compressed',
      'application/vnd.ms-office',
      'application/vnd.ms-excel',
    ],
    category: 'spreadsheet',
    shortLabel: 'XLSX',
    groupLabel: 'Spreadsheets & CSV',
  },
  {
    extension: '.png',
    mimeTypes: ['image/png'],
    category: 'image',
    shortLabel: 'PNG',
    groupLabel: 'Images & Scans',
  },
  {
    extension: '.jpg',
    mimeTypes: ['image/jpeg', 'image/pjpeg'],
    category: 'image',
    shortLabel: 'JPG',
    groupLabel: 'Images & Scans',
  },
  {
    extension: '.jpeg',
    mimeTypes: ['image/jpeg', 'image/pjpeg'],
    category: 'image',
    shortLabel: 'JPEG',
    groupLabel: 'Images & Scans',
  },
  {
    extension: '.webp',
    mimeTypes: ['image/webp'],
    category: 'image',
    shortLabel: 'WEBP',
    groupLabel: 'Images & Scans',
  },
] as const;

export const FILE_INPUT_ACCEPT_STRING = SUPPORTED_FILE_TYPES.map(
  (spec) => spec.extension
).join(',');

export const SUPPORTED_FORMAT_SUMMARY = [
  'PDF',
  'PPT / PPTX',
  'DOC / DOCX',
  'XLS / XLSX',
  'CSV',
  'TXT',
  'PNG / JPG / JPEG / WEBP',
] as const;

export const FILE_CATEGORY_LABELS: Record<SupportedFileCategory, string> = {
  pdf: 'PDF',
  presentation: 'Presentation',
  document: 'Document',
  text: 'Plain Text',
  spreadsheet: 'Spreadsheet',
  image: 'Image / Scan',
};
