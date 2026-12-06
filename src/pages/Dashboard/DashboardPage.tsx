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
    clearCompletedQueue,
  } = useDocuments();

  const stagedItems = uploadQueue.filter((item) => item.status === 'selected');
  const activeUploadItems = uploadQueue.filter(
    (item) => item.status === 'uploading' || item.status === 'processing'
  );
  const completedUploadItems = uploadQueue.filter(
    (item) => item.status === 'processed' || item.status === 'uploaded'
  );
  const isReadyToProceed =
    completedUploadItems.length > 0 &&
    stagedItems.length === 0 &&
    activeUploadItems.length === 0;
  const recentDocuments = documents.slice(0, 12);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      if (completedUploadItems.length > 0) {
        clearCompletedQueue();
      }
      stageFiles(event.target.files, activeWorkspaceId ?? null, null);
      event.target.value = '';
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      if (completedUploadItems.length > 0) {
        clearCompletedQueue();
      }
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
      return;
    }
    if (isReadyToProceed) {
      const targetDocId =
        completedUploadItems[0]?.uploadedDocumentId || documents[0]?.id;
      clearCompletedQueue();
      if (targetDocId) {
        navigate(`/documents/${targetDocId}`);
      } else {
        navigate('/documents');
      }
      return;
    }
    fileInputRef.current?.click();
  };

  return (
    <div className="relative w-full flex flex-col gap-5 pb-4">
      {/* Ambient Lighting Behind "Your workspace" Hero Section (Light Lavender & Dark Midnight Aurora) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-full max-w-[1140px] h-[360px] rounded-full blur-3xl opacity-80 dark:opacity-75 -z-10"
        style={{
          background:
            'radial-gradient(ellipse 75% 65% at 28% 35%, rgba(150, 113, 246, 0.28) 0%, rgba(75, 46, 131, 0.14) 46%, rgba(245, 242, 255, 0) 85%)',
        }}
      />

      {/* Workspace Header & Modern Document Upload Box */}
      <section
        aria-label="Your workspace"
        className="relative overflow-hidden rounded-2xl echo-glass-card p-5 sm:p-6 flex flex-col gap-5"
      >
        {/* Subtle inner Lavender / Aurora sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              'radial-gradient(circle at 12% 14%, rgba(150, 113, 246, 0.20) 0%, rgba(75, 46, 131, 0.08) 42%, rgba(245, 242, 255, 0) 72%)',
          }}
        />

        <div className="relative z-10 space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#4B2E83] dark:text-[#F3F4FF]">
            Your workspace
          </h1>
          <p className="text-sm sm:text-base font-normal text-[#6E589E] dark:text-[#A5ACCC]">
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
              ? 'border-[#4B2E83] dark:border-[#087CF0] bg-[#F5F2FF] dark:bg-[#0B1030]/90 shadow-[0_0_24px_rgba(150,113,246,0.28)] dark:shadow-[0_0_26px_rgba(8,124,240,0.32)]'
              : 'border-[#9671F6]/50 dark:border-[#923CFF]/38 bg-[#F5F2FF]/85 dark:bg-[#050716]/55 hover:bg-white dark:hover:bg-[#0B1030]/75 hover:border-[#4B2E83] dark:hover:border-[#087CF0]/60 shadow-[0_4px_14px_-4px_rgba(75,46,131,0.08)] dark:shadow-[inset_0_1px_0_rgba(243,244,255,0.06)]'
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
            className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer group"
          >
            <span className="w-10 h-10 rounded-xl border border-[#9671F6]/45 dark:border-[#923CFF]/40 bg-white dark:bg-[#4936D9]/20 text-[#4B2E83] dark:text-[#F3F4FF] flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(150,113,246,0.22)] dark:shadow-[0_0_16px_rgba(146,60,255,0.24)] group-hover:border-[#4B2E83] dark:group-hover:border-[#087CF0]/60 transition-colors">
              <FileUp className="w-5 h-5 text-[#4B2E83] dark:text-[#E89BFF]" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#4B2E83] dark:text-[#F3F4FF] truncate">
                Drop your documents here
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {stagedItems.length > 0 && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-lg text-xs font-medium echo-btn-secondary transition-all duration-200 ease-in-out whitespace-nowrap cursor-pointer"
              >
                Add more
              </button>
            )}
            <button
              type="button"
              onClick={handleUploadAction}
              disabled={activeUploadItems.length > 0 && stagedItems.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium echo-btn-primary disabled:opacity-60 transition-all duration-200 ease-in-out whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeUploadItems.length > 0 ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Uploading...</span>
                </>
              ) : isReadyToProceed ? (
                <>
                  <span>Proceed</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Upload</span>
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
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs bg-white/95 dark:bg-[#0B1030]/85 border border-[#9671F6]/40 dark:border-[#923CFF]/35 text-[#4B2E83] dark:text-[#F3F4FF] shadow-xs max-w-full"
              >
                <span className="truncate max-w-[200px] font-medium">
                  {item.name}
                </span>
                <span className="text-[11px] font-mono text-[#6E589E] dark:text-[#A5ACCC] shrink-0">
                  {formatFileSize(item.sizeBytes)}
                </span>
                <button
                  type="button"
                  onClick={() => removeQueuedItem(item.clientId)}
                  aria-label={`Remove ${item.name}`}
                  className="p-0.5 rounded text-[#6E589E] dark:text-[#A5ACCC] hover:text-[#4B2E83] dark:hover:text-[#F3F4FF] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {activeUploadItems.map((item) => (
              <div
                key={item.clientId}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs bg-white/95 dark:bg-[#0B1030]/85 border border-[#4B2E83]/45 dark:border-[#087CF0]/45 text-[#4B2E83] dark:text-[#F3F4FF] shadow-xs"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4B2E83] dark:text-[#087CF0] shrink-0" />
                <span className="truncate max-w-[180px] font-medium">
                  {item.name}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#6E589E] dark:text-[#A5ACCC]">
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
          className="rounded-xl bg-white/95 dark:bg-[#0B1030]/90 backdrop-blur-md border border-red-300 dark:border-red-500/45 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-red-700 dark:text-red-300">{loadError}</p>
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
        <div className="px-6 py-4 border-b border-[#9671F6]/25 dark:border-[#923CFF]/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-sm font-semibold text-[#4B2E83] dark:text-[#F3F4FF]">
              Recent uploads
            </h2>
            <span className="text-xs text-[#6E589E] dark:text-[#A5ACCC] tabular-nums">
              · {documents.length} total
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/documents')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B2E83] dark:text-[#A5ACCC] hover:text-[#4B2E83] dark:hover:text-[#F3F4FF] hover:underline whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-200 ease-in-out"
          >
            <span>Open library</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#9671F6] dark:text-[#087CF0]" strokeWidth={1.75} />
          </button>
        </div>

        {recentDocuments.length === 0 ? (
          <div className="flex items-center justify-center p-6">
            <EmptyState
              icon={
                <CheckCircle2
                  className="w-5 h-5 text-[#4B2E83] dark:text-[#E89BFF]"
                  strokeWidth={1.75}
                />
              }
              title="No documents uploaded yet"
              description="Use the upload box above to select and upload PDF, Office, spreadsheet, text, or image files."
              action={
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium echo-btn-primary transition-all duration-200 ease-in-out whitespace-nowrap shrink-0 cursor-pointer"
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
              <thead className="bg-[#F5F2FF]/85 dark:bg-[#0B1030]/75">
                <tr className="border-b border-[#9671F6]/25 dark:border-[#923CFF]/20 text-xs font-medium text-[#4B2E83] dark:text-[#A5ACCC]">
                  <th className="px-6 py-3">Document</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Size</th>
                  <th className="px-6 py-3 text-right">Uploaded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#9671F6]/18 dark:divide-[#923CFF]/15 text-sm">
                {recentDocuments.map((doc) => (
                  <tr
                    key={doc.id}
                    className="transition-colors duration-200 ease-in-out hover:bg-[#9671F6]/12 dark:hover:bg-[#4936D9]/18"
                  >
                    <td className="px-6 py-3 font-medium text-[#4B2E83] dark:text-[#F3F4FF] max-w-xs truncate">
                      <button
                        type="button"
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        className="text-left hover:text-[#9671F6] dark:hover:text-[#E89BFF] hover:underline truncate max-w-full transition-colors duration-200 ease-in-out cursor-pointer"
                      >
                        {doc.originalFileName || doc.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6E589E] dark:text-[#A5ACCC] whitespace-nowrap">
                      <span className="font-mono uppercase text-[#4B2E83] dark:text-[#F3F4FF]">
                        {doc.extension.replace('.', '')}
                      </span>{' '}
                      · {FILE_CATEGORY_LABELS[doc.category]}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusIndicator status={doc.status} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#4B2E83] dark:text-[#F3F4FF] whitespace-nowrap">
                      {formatFileSize(doc.sizeBytes)}
                    </td>
                    <td className="px-6 py-3 text-right text-xs tabular-nums text-[#6E589E] dark:text-[#A5ACCC] whitespace-nowrap">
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
