import path from 'path';

export type ServerFileCategory =
  | 'pdf'
  | 'presentation'
  | 'document'
  | 'text'
  | 'spreadsheet'
  | 'image';

export interface AllowedFileDefinition {
  extension: string;
  mimeTypes: readonly string[];
  category: ServerFileCategory;
  label: string;
}

const GENERIC_BINARY_MIMES = new Set([
  '',
  'application/octet-stream',
  'binary/octet-stream',
  'application/x-unknown',
  'application/unknown',
]);

export const ALLOWED_FILE_DEFINITIONS: readonly AllowedFileDefinition[] = [
  {
    extension: '.pdf',
    mimeTypes: ['application/pdf', 'application/x-pdf'],
    category: 'pdf',
    label: 'PDF',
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
    label: 'PPT',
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
    label: 'PPTX',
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
    label: 'DOC',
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
    label: 'DOCX',
  },
  {
    extension: '.txt',
    mimeTypes: ['text/plain', 'text/markdown', 'text/x-markdown'],
    category: 'text',
    label: 'TXT',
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
    label: 'CSV',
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
    label: 'XLS',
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
    label: 'XLSX',
  },
  {
    extension: '.png',
    mimeTypes: ['image/png'],
    category: 'image',
    label: 'PNG',
  },
  {
    extension: '.jpg',
    mimeTypes: ['image/jpeg', 'image/pjpeg'],
    category: 'image',
    label: 'JPG',
  },
  {
    extension: '.jpeg',
    mimeTypes: ['image/jpeg', 'image/pjpeg'],
    category: 'image',
    label: 'JPEG',
  },
  {
    extension: '.webp',
    mimeTypes: ['image/webp'],
    category: 'image',
    label: 'WEBP',
  },
] as const;

export function normalizeMimeType(mimeType?: string): string {
  if (!mimeType) {
    return '';
  }
  return mimeType.split(';')[0].trim().toLowerCase();
}

export function getAllowedFileDefinition(
  originalName: string,
  mimeType?: string
): AllowedFileDefinition | null {
  const ext = path.extname(originalName).toLowerCase();
  const byExt = ALLOWED_FILE_DEFINITIONS.find((def) => def.extension === ext);
  if (!byExt) {
    return null;
  }

  const normalizedMime = normalizeMimeType(mimeType);
  if (GENERIC_BINARY_MIMES.has(normalizedMime)) {
    return byExt;
  }

  return byExt.mimeTypes.includes(normalizedMime) ? byExt : null;
}

export function resolveCanonicalMimeType(
  definition: AllowedFileDefinition,
  reportedMime?: string
): string {
  const normalized = normalizeMimeType(reportedMime);
  if (
    !normalized ||
    GENERIC_BINARY_MIMES.has(normalized) ||
    normalized === 'application/zip' ||
    normalized === 'application/x-zip-compressed' ||
    normalized === 'application/vnd.ms-office'
  ) {
    return definition.mimeTypes[0];
  }
  return normalized.slice(0, 128);
}

export function sanitizeDisplayFileName(originalName: string): string {
  const base = path.basename(originalName).replace(/[\u0000-\u001f\u007f]/g, '');
  const trimmed = base.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 180) : 'untitled-document';
}
