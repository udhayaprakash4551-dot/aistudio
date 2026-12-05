import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileUp,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import { MetricStrip } from '@/src/components/dashboard/MetricStrip';
import {
  FILE_CATEGORY_LABELS,
  FILE_INPUT_ACCEPT_STRING,
} from '@/src/constants/fileTypes';
import { useAppContext } from '@/src/contexts/AppContext';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { formatFileSize } from '@/src/utils/fileValidation';
import { formatDateTime } from '@/src/utils/formatters';

export function DashboardPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const { loadError, refreshAll } = useAppContext();
  const { workspaces, activeWorkspaceId } = useWorkspaces();
  const {
    documents,
    uploadQueue,
    statusCounts,
    totalStorageBytes,
    stageFiles,
    uploadAllSelected,
    removeQueuedItem,
  } = useDocuments();

  const stagedItems = uploadQueue.filter((item) => item.status === 'selected');
  const activeUploadItems = uploadQueue.filter(
    (item) => item.status === 'uploading' || item.status === 'processing'
  );
  const recentDocuments = documents.slice(0, 12);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      stageFiles(event.target.files, activeWorkspaceId ?? null, null);
      event.target.value = '';
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      stageFiles(event.dataTransfer.files, activeWorkspaceId ?? null, null);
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

  const handleUploadAction = () => {
    if (stagedItems.length > 0) {
      void uploadAllSelected();
    } else {
      fileInputRef.current?.click();
    }
  };

  return (
    <div className="relative w-full flex flex-col gap-5 pb-4">
      {/* Gentle Ambient Light-Purple Lighting Behind "Your workspace" Hero Section */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-full max-w-[1140px] h-[340px] rounded-full blur-3xl opacity-90 dark:opacity-30 -z-10"
        style={{
          background:
            'radial-gradient(ellipse 75% 65% at 32% 38%, rgba(186, 164, 255, 0.28) 0%, rgba(212, 196, 255, 0.16) 46%, rgba(255, 255, 255, 0) 80%)',
        }}
      />

      {/* Workspace Header & Modern Document Upload Box */}
      <section
        aria-label="Your workspace"
        className="relative overflow-hidden rounded-2xl echo-glass-card p-5 sm:p-6 flex flex-col gap-5"
      >
        {/* Subtle inner lavender sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-75 dark:opacity-20"
          style={{
            background:
              'radial-gradient(circle at 14% 12%, rgba(216, 202, 255, 0.25) 0%, rgba(255, 255, 255, 0) 58%)',
          }}
        />

        <div className="relative z-10 space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#111111] dark:text-slate-100">
            Your workspace
          </h1>
          <p className="text-sm sm:text-base font-normal text-slate-600 dark:text-slate-400">
            Changes are constant.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={FILE_INPUT_ACCEPT_STRING}
          onChange={handleFileChange}
          className="hidden"
        />

        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`relative z-10 rounded-xl border border-dashed px-5 py-5 transition-all duration-200 ease-in-out flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDragging
              ? 'border-purple-500 bg-purple-50/70 dark:border-purple-400 dark:bg-slate-800/70 shadow-sm'
              : 'border-purple-200/90 dark:border-slate-700/90 bg-white/80 dark:bg-slate-800/40 hover:bg-white/95 hover:border-purple-300 dark:hover:border-slate-600 shadow-[0_2px_12px_-4px_rgba(124,92,224,0.06)]'
          }`}
        >
          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-lg border border-purple-200/70 dark:border-slate-700 bg-purple-50/50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
              <FileUp className="w-5 h-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                Drop your documents here
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {stagedItems.length > 0 && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-lg text-xs font-medium border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-purple-50/50 dark:hover:bg-slate-800 transition-all duration-200 ease-in-out whitespace-nowrap cursor-pointer"
              >
                Add more
              </button>
            )}
            <button
              type="button"
              onClick={handleUploadAction}
              disabled={activeUploadItems.length > 0 && stagedItems.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white shadow-xs disabled:opacity-60 transition-all duration-200 ease-in-out whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeUploadItems.length > 0 ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Uploading ({activeUploadItems.length})</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>
                    {stagedItems.length > 0
                      ? `Upload (${stagedItems.length})`
                      : 'Upload'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {(stagedItems.length > 0 || activeUploadItems.length > 0) && (
          <div className="relative z-10 flex flex-wrap items-center gap-2 pt-0.5">
            {stagedItems.map((item) => (
              <div
                key={item.clientId}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs bg-white/90 dark:bg-slate-800/80 border border-purple-200/70 dark:border-slate-700 text-slate-800 dark:text-slate-200 shadow-2xs max-w-full"
              >
                <span className="truncate max-w-[200px] font-medium">
                  {item.name}
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                  {formatFileSize(item.sizeBytes)}
                </span>
                <button
                  type="button"
                  onClick={() => removeQueuedItem(item.clientId)}
                  aria-label={`Remove ${item.name}`}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {activeUploadItems.map((item) => (
              <div
                key={item.clientId}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs bg-white/90 dark:bg-slate-800/80 border border-purple-200/70 dark:border-slate-700 text-slate-800 dark:text-slate-200 shadow-2xs"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500 shrink-0" />
                <span className="truncate max-w-[180px] font-medium">
                  {item.name}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {item.progress}%
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl bg-white/90 dark:bg-slate-900/95 backdrop-blur-md border border-red-200 dark:border-red-900/60 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-red-700 dark:text-red-400">{loadError}</p>
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void refreshAll()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Four Coloured Metric Boxes */}
      <MetricStrip
        workspaceCount={workspaces.length}
        documentCount={documents.length}
        stagedCount={statusCounts.selected}
        totalBytes={totalStorageBytes}
      />

      {/* Recent Uploads Table Card */}
      <section
        aria-label="Recent documents"
        className="rounded-2xl echo-glass-card overflow-hidden flex flex-col"
      >
        <div className="px-6 py-4 border-b border-purple-100/80 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent uploads
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              · {documents.length} total
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/documents')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:underline whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-200 ease-in-out"
          >
            <span>Open library</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>

        {recentDocuments.length === 0 ? (
          <div className="flex items-center justify-center p-6">
            <EmptyState
              icon={
                <CheckCircle2
                  className="w-5 h-5 text-slate-700 dark:text-slate-300"
                  strokeWidth={1.75}
                />
              }
              title="No documents uploaded yet"
              description="Use the upload box above to select and upload PDF, Office, spreadsheet, text, or image files."
              action={
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-all duration-200 ease-in-out whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Select files</span>
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-purple-50/40 dark:bg-slate-800/40">
                <tr className="border-b border-purple-100/80 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <th className="px-6 py-3">Document</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Size</th>
                  <th className="px-6 py-3 text-right">Uploaded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-100/60 dark:divide-slate-800 text-sm">
                {recentDocuments.map((doc) => (
                  <tr
                    key={doc.id}
                    className="transition-colors duration-200 ease-in-out hover:bg-purple-50/35 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100 max-w-xs truncate">
                      <button
                        type="button"
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        className="text-left hover:underline truncate max-w-full transition-colors duration-200 ease-in-out cursor-pointer"
                      >
                        {doc.originalFileName || doc.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      <span className="font-mono uppercase text-slate-800 dark:text-slate-300">
                        {doc.extension.replace('.', '')}
                      </span>{' '}
                      · {FILE_CATEGORY_LABELS[doc.category]}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusIndicator status={doc.status} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatFileSize(doc.sizeBytes)}
                    </td>
                    <td className="px-6 py-3 text-right text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(doc.uploadedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
