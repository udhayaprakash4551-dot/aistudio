import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  FileUp,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import { FILE_INPUT_ACCEPT_STRING } from '@/src/constants/fileTypes';
import { useDocuments } from '@/src/hooks/useDocuments';
import { formatFileSize } from '@/src/utils/fileValidation';

interface DocumentUploaderProps {
  defaultWorkspaceId?: string | null;
  lockWorkspace?: boolean;
}

export function DocumentUploader({
  defaultWorkspaceId = null,
}: DocumentUploaderProps) {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    uploadQueue,
    stageFiles,
    uploadQueuedItem,
    uploadAllSelected,
    reprocessDocument,
    removeQueuedItem,
    clearCompletedQueue,
  } = useDocuments();

  const [isDragging, setIsDragging] = useState(false);

  const effectiveWorkspaceId = defaultWorkspaceId || null;

  const selectedCount = uploadQueue.filter(
    (item) => item.status === 'selected'
  ).length;
  const activeCount = uploadQueue.filter(
    (item) => item.status === 'uploading' || item.status === 'processing'
  ).length;
  const completedItems = uploadQueue.filter(
    (item) => item.status === 'processed' || item.status === 'uploaded'
  );
  const completedCount = completedItems.length;
  const isReadyToProceed =
    completedCount > 0 && selectedCount === 0 && activeCount === 0;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      if (completedCount > 0) {
        clearCompletedQueue();
      }
      stageFiles(event.target.files, effectiveWorkspaceId, null);
      event.target.value = '';
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      if (completedCount > 0) {
        clearCompletedQueue();
      }
      stageFiles(event.dataTransfer.files, effectiveWorkspaceId, null);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handlePrimaryUploadAction = () => {
    if (selectedCount > 0) {
      void uploadAllSelected();
      return;
    }
    if (isReadyToProceed) {
      const targetDocId = completedItems[0]?.uploadedDocumentId;
      clearCompletedQueue();
      if (targetDocId) {
        navigate(`/documents/${targetDocId}`);
      }
      return;
    }
    fileInputRef.current?.click();
  };

  return (
    <section
      aria-label="Document upload"
      className="rounded-xl echo-glass-card p-5 sm:p-6"
    >
      <div className="mb-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Upload and process documents
        </h2>
        <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
          Select or drop multiple files to validate, check for duplicates,
          upload, and automatically extract structured text, tables, and OCR.
        </p>
      </div>

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`rounded-xl border-2 border-dashed transition-all duration-200 px-6 py-8 text-center ${
          isDragging
            ? 'border-[#4B2E83] dark:border-[#087CF0] bg-[#F5F2FF] dark:bg-[#0B1030]/85 shadow-[0_0_24px_rgba(150,113,246,0.28)] dark:shadow-[0_0_24px_rgba(8,124,240,0.28)]'
            : 'border-[#9671F6]/45 dark:border-[#923CFF]/38 bg-[#F5F2FF]/80 dark:bg-[#050716]/55 hover:border-[#4B2E83] dark:hover:border-[#087CF0]/55 hover:bg-white dark:hover:bg-[#0B1030]/65'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={FILE_INPUT_ACCEPT_STRING}
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Choose documents to stage for upload"
        />

        <div className="mx-auto w-11 h-11 rounded-xl bg-white dark:bg-[#4936D9]/20 border border-[#9671F6]/45 dark:border-[#923CFF]/40 flex items-center justify-center text-[#4B2E83] dark:text-[#E89BFF] shadow-[0_2px_10px_rgba(150,113,246,0.22)] dark:shadow-[0_0_16px_rgba(146,60,255,0.24)] mb-3">
          <FileUp className="w-5 h-5" aria-hidden="true" />
        </div>

        <p className="text-sm font-medium text-[#4B2E83] dark:text-[#F3F4FF]">
          Drag and drop documents here, or browse from your device
        </p>

        <div className="mt-4 flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            Choose files
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={
              isReadyToProceed ? (
                <ArrowRight className="w-3.5 h-3.5" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )
            }
            disabled={activeCount > 0}
            onClick={handlePrimaryUploadAction}
          >
            {activeCount > 0
              ? 'Uploading...'
              : isReadyToProceed
                ? 'Proceed'
                : 'Upload'}
          </Button>
        </div>
      </div>

      {uploadQueue.length > 0 && (
        <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Upload &amp; processing queue ({uploadQueue.length})
              </span>
              <span aria-hidden="true">·</span>
              <span>{selectedCount} selected</span>
              <span aria-hidden="true">·</span>
              <span>{activeCount} in progress</span>
              <span aria-hidden="true">·</span>
              <span>{completedCount} processed</span>
            </div>

            {completedCount > 0 && (
              <button
                type="button"
                onClick={clearCompletedQueue}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                Clear finished items
              </button>
            )}
          </div>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {uploadQueue.map((item) => {
              const showProgressBar =
                item.status === 'uploading' || item.status === 'processing';

              return (
                <li
                  key={item.clientId}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.name}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                        {formatFileSize(item.sizeBytes)}
                      </span>
                    </div>

                    {showProgressBar && (
                      <div className="mt-2 space-y-1">
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full echo-accent-bar transition-all duration-150"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 w-9 text-right">
                            {item.progress}%
                          </span>
                        </div>
                        {item.stageLabel && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.stageLabel}
                          </p>
                        )}
                      </div>
                    )}

                    {item.isDuplicateWarning &&
                      item.status === 'selected' &&
                      item.duplicateReason && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                          <AlertTriangle
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{item.duplicateReason}</span>
                        </p>
                      )}

                    {item.errorMessage && (
                      <p
                        className="mt-1 text-xs text-red-600 dark:text-red-400"
                        role="alert"
                      >
                        {item.errorMessage}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <StatusIndicator status={item.status} />

                    {item.status === 'selected' && (
                      <Button
                        variant={item.isDuplicateWarning ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() =>
                          void uploadQueuedItem(item.clientId, {
                            allowDuplicate: Boolean(item.isDuplicateWarning),
                          })
                        }
                      >
                        {item.isDuplicateWarning ? 'Upload copy' : 'Upload'}
                      </Button>
                    )}

                    {(item.status === 'processed' || item.status === 'uploaded') &&
                      item.uploadedDocumentId && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<ArrowRight className="w-3.5 h-3.5" />}
                          onClick={() =>
                            navigate(`/documents/${item.uploadedDocumentId}`)
                          }
                        >
                          Proceed
                        </Button>
                      )}

                    {item.status === 'failed' && item.isDuplicateWarning && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          void uploadQueuedItem(item.clientId, {
                            allowDuplicate: true,
                          })
                        }
                      >
                        Upload anyway
                      </Button>
                    )}

                    {item.status === 'failed' &&
                      !item.isDuplicateWarning &&
                      item.uploadedDocumentId && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<RotateCcw className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void reprocessDocument(item.uploadedDocumentId!)
                          }
                        >
                          Retry
                        </Button>
                      )}

                    {item.status === 'failed' &&
                      !item.isDuplicateWarning &&
                      !item.uploadedDocumentId &&
                      item.category !== null && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<RotateCcw className="w-3.5 h-3.5" />}
                          onClick={() => void uploadQueuedItem(item.clientId)}
                        >
                          Retry
                        </Button>
                      )}

                    {item.status !== 'uploading' &&
                      item.status !== 'processing' && (
                        <button
                          type="button"
                          onClick={() => removeQueuedItem(item.clientId)}
                          aria-label={`Remove ${item.name} from queue`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                        >
                          {item.status === 'processed' ||
                          item.status === 'uploaded' ? (
                            <X className="w-4 h-4" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
