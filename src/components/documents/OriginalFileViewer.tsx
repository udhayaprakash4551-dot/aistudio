import { useEffect, useState } from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { documentService } from '@/src/services/document/documentService';
import type { Document } from '@/src/types';
import { formatFileSize } from '@/src/utils/fileValidation';

interface OriginalFileViewerProps {
  document: Document;
  onSwitchToExtracted: () => void;
}

export function OriginalFileViewer({
  document,
  onSwitchToExtracted,
}: OriginalFileViewerProps) {
  const ext = document.extension.toLowerCase();
  const isPdf = ext === '.pdf';
  const isImage =
    ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp';
  const isRawText = ext === '.txt' || ext === '.csv';

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (!isPdf && !isImage && !isRawText) {
      return;
    }

    let cancelled = false;
    let createdObjectUrl: string | null = null;
    setIsLoadingFile(true);
    setLoadError(null);
    setObjectUrl(null);
    setRawText(null);

    documentService
      .fetchOriginalFileBlob(document.id, false)
      .then(async ({ blob }) => {
        if (cancelled) {
          return;
        }
        if (isRawText) {
          const text = await blob.text();
          if (!cancelled) {
            setRawText(text);
          }
        } else {
          createdObjectUrl = URL.createObjectURL(blob);
          setObjectUrl(createdObjectUrl);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Unable to load original uploaded file.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingFile(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [document.id, isImage, isPdf, isRawText]);

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      const { blob } = await documentService.fetchOriginalFileBlob(
        document.id,
        true
      );
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = document.originalFileName;
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Original uploaded file could not be downloaded.'
      );
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Original uploaded file
          </span>
          <span
            aria-hidden="true"
            className="mx-1.5 text-slate-300 dark:text-slate-700"
          >
            ·
          </span>
          <span>{document.originalFileName}</span>
          <span
            aria-hidden="true"
            className="mx-1.5 text-slate-300 dark:text-slate-700"
          >
            ·
          </span>
          <span className="font-mono tabular-nums">
            {formatFileSize(document.sizeBytes)}
          </span>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={<Download className="w-3.5 h-3.5" />}
          disabled={isDownloading}
          onClick={() => void handleDownload()}
        >
          {isDownloading ? 'Preparing...' : 'Download original'}
        </Button>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {(isPdf || isImage || isRawText) && isLoadingFile ? (
          <div className="p-12 flex items-center justify-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Loading original uploaded file...</span>
          </div>
        ) : loadError ? (
          <div className="p-8 text-center max-w-lg mx-auto space-y-3" role="alert">
            <p className="text-sm font-medium text-red-600 dark:text-red-400">
              {loadError}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extracted document content remains safely preserved in Firestore.
            </p>
            <Button variant="primary" size="sm" onClick={onSwitchToExtracted}>
              View extracted content
            </Button>
          </div>
        ) : isPdf && objectUrl ? (
          <iframe
            title={`Original PDF preview: ${document.name}`}
            src={objectUrl}
            className="w-full h-[680px] bg-slate-100 dark:bg-slate-950"
          />
        ) : isImage && objectUrl ? (
          <div className="p-6 flex items-center justify-center bg-slate-50 dark:bg-slate-950 min-h-[360px]">
            <img
              src={objectUrl}
              alt={`Original uploaded image: ${document.name}`}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[620px] rounded-lg border border-slate-200 dark:border-slate-800 object-contain"
            />
          </div>
        ) : isRawText ? (
          <div className="p-5">
            <pre className="text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words max-h-[600px] overflow-y-auto">
              {rawText}
            </pre>
          </div>
        ) : (
          <div className="py-12 px-6 text-center max-w-lg mx-auto">
            <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mb-4">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Inline browser rendering unavailable for{' '}
              {document.extension.toUpperCase()}
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Web browsers cannot natively display Office binary archives inline.
              Switch to Extracted Content to inspect parsed headings, slides,
              tables, and worksheets, or download the unmodified source file.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="primary"
                size="sm"
                onClick={onSwitchToExtracted}
              >
                View extracted content
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                disabled={isDownloading}
                onClick={() => void handleDownload()}
              >
                {isDownloading ? 'Preparing...' : 'Download original file'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
