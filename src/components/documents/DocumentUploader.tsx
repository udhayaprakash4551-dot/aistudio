import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Eye,
  FileUp,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import { APP_CONFIG } from '@/src/config/app';
import {
  FILE_INPUT_ACCEPT_STRING,
  SUPPORTED_FORMAT_SUMMARY,
} from '@/src/constants/fileTypes';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { formatFileSize } from '@/src/utils/fileValidation';

interface DocumentUploaderProps {
  defaultWorkspaceId?: string | null;
  lockWorkspace?: boolean;
}

export function DocumentUploader({
  defaultWorkspaceId = null,
  lockWorkspace = false,
}: DocumentUploaderProps) {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { workspaces } = useWorkspaces();
  const {
    uploadQueue,
    stageFiles,
    uploadQueuedItem,
    uploadAllSelected,
    reprocessDocument,
    removeQueuedItem,
    clearCompletedQueue,
  } = useDocuments();

  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>(
    defaultWorkspaceId ?? ''
  );
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (defaultWorkspaceId && (!selectedWorkspaceId || lockWorkspace)) {
      setSelectedWorkspaceId(defaultWorkspaceId);
    }
  }, [defaultWorkspaceId, lockWorkspace, selectedWorkspaceId]);

  const effectiveWorkspaceId = lockWorkspace
    ? defaultWorkspaceId
    : selectedWorkspaceId || null;

  const targetWorkspace = workspaces.find(
    (ws) => ws.id === effectiveWorkspaceId
  );

  const selectedCount = uploadQueue.filter(
    (item) => item.status === 'selected'
  ).length;
  const activeCount = uploadQueue.filter(
    (item) => item.status === 'uploading' || item.status === 'processing'
  ).length;
  const completedCount = uploadQueue.filter(
    (item) => item.status === 'processed' || item.status === 'uploaded'
  ).length;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      stageFiles(
        event.target.files,
        effectiveWorkspaceId,
        selectedCollectionId || null
      );
      event.target.value = '';
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      stageFiles(
        event.dataTransfer.files,
        effectiveWorkspaceId,
        selectedCollectionId || null
      );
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

  return (
    <section
      aria-label="Document upload"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Upload and process documents
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Select or drop multiple files to validate, check for duplicates,
            upload, and automatically extract structured text, tables, and OCR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!lockWorkspace && (
            <select
              aria-label="Destination workspace"
              value={selectedWorkspaceId}
              onChange={(event) => {
                setSelectedWorkspaceId(event.target.value);
                setSelectedCollectionId('');
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="">Unassigned library</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  Workspace: {ws.name}
                </option>
              ))}
            </select>
          )}

          {targetWorkspace && targetWorkspace.collections.length > 0 && (
            <select
              aria-label="Destination collection"
              value={selectedCollectionId}
              onChange={(event) => setSelectedCollectionId(event.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="">No collection</option>
              {targetWorkspace.collections.map((col) => (
                <option key={col.id} value={col.id}>
                  Collection: {col.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`rounded-lg border-2 border-dashed transition-colors duration-150 px-6 py-8 text-center ${
          isDragging
            ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
            : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40'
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

        <div className="mx-auto w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 mb-3">
          <FileUp className="w-5 h-5" aria-hidden="true" />
        </div>

        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          Drag and drop documents here, or browse from your device
        </p>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          {SUPPORTED_FORMAT_SUMMARY.join(' · ')} — Up to{' '}
          {APP_CONFIG.maxFileSizeMb} MB per file
        </p>

        <div className="mt-4 flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            Choose files
          </Button>
          {selectedCount > 0 && (
            <Button
              variant="primary"
              size="sm"
              icon={<Upload className="w-3.5 h-3.5" />}
              disabled={activeCount > 0}
              onClick={() => void uploadAllSelected()}
            >
              Upload &amp; process {selectedCount}{' '}
              {selectedCount === 1 ? 'file' : 'files'}
            </Button>
          )}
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
                              className="h-full bg-blue-600 transition-all duration-150"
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

                    {item.status === 'processed' && item.uploadedDocumentId && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Eye className="w-3.5 h-3.5" />}
                        onClick={() =>
                          navigate(`/documents/${item.uploadedDocumentId}`)
                        }
                      >
                        Preview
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
