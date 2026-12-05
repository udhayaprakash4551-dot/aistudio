import { APP_CONFIG } from '@/src/config/app';
import { SUPPORTED_FILE_TYPES } from '@/src/constants/fileTypes';
import type { FileValidationResult, SupportedFileCategory } from '@/src/types';

export function getFileExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return '';
  }
  return fileName.slice(lastDot).toLowerCase();
}

function normalizeMime(mimeType?: string): string {
  if (!mimeType) {
    return '';
  }
  return mimeType.split(';')[0].trim().toLowerCase();
}

const GENERIC_MIMES = new Set([
  '',
  'application/octet-stream',
  'binary/octet-stream',
  'application/x-unknown',
  'application/unknown',
]);

export function detectFileCategory(
  fileName: string,
  mimeType?: string
): SupportedFileCategory | null {
  const ext = getFileExtension(fileName);
  const spec = SUPPORTED_FILE_TYPES.find((item) => item.extension === ext);
  if (!spec) {
    return null;
  }

  const normalizedMime = normalizeMime(mimeType);
  if (GENERIC_MIMES.has(normalizedMime)) {
    return spec.category;
  }

  return spec.mimeTypes.includes(normalizedMime) ? spec.category : null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes === 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function validateFileForUpload(file: File): FileValidationResult {
  const extension = getFileExtension(file.name);
  const spec = SUPPORTED_FILE_TYPES.find((item) => item.extension === extension);

  if (!spec) {
    return {
      valid: false,
      extension: extension || 'unknown',
      category: null,
      error: `Unsupported file type (${extension || 'no extension'}). Allowed: PDF, PPT/PPTX, DOC/DOCX, TXT, CSV, XLS/XLSX, and PNG/JPG/JPEG/WEBP.`,
    };
  }

  const normalizedMime = normalizeMime(file.type);
  if (
    !GENERIC_MIMES.has(normalizedMime) &&
    !spec.mimeTypes.includes(normalizedMime)
  ) {
    return {
      valid: false,
      extension,
      category: null,
      error: `File MIME type "${file.type}" does not match expected ${spec.shortLabel} format.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      extension,
      category: spec.category,
      error: 'File appears to be empty (0 bytes). Choose a non-empty file.',
    };
  }

  if (file.size > APP_CONFIG.maxFileSizeBytes) {
    return {
      valid: false,
      extension,
      category: spec.category,
      error: `File size (${formatFileSize(file.size)}) exceeds the ${APP_CONFIG.maxFileSizeMb} MB limit.`,
    };
  }

  return {
    valid: true,
    extension,
    category: spec.category,
  };
}
