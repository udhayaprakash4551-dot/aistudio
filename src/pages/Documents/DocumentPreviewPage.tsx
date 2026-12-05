import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  FileText,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';
import { EmptyState } from '@/src/components/common/EmptyState';
import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import { DocumentAIInsightsPanel } from '@/src/components/documents/DocumentAIInsightsPanel';
import { DocumentMetadataModal } from '@/src/components/documents/DocumentMetadataModal';
import { ExtractedContentViewer } from '@/src/components/documents/ExtractedContentViewer';
import { OriginalFileViewer } from '@/src/components/documents/OriginalFileViewer';
import { FILE_CATEGORY_LABELS } from '@/src/constants/fileTypes';
import { useDocumentPreview } from '@/src/hooks/useDocumentPreview';
import { useDocuments } from '@/src/hooks/useDocuments';
import { formatFileSize } from '@/src/utils/fileValidation';
import { formatDateTime } from '@/src/utils/formatters';

type PreviewTab = 'extracted' | 'original' | 'insights';

export function DocumentPreviewPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const navigate = useNavigate();

  const { documentRecord, content, isLoading, error, reload } =
    useDocumentPreview(documentId);
  const { reprocessDocument, deleteDocument } = useDocuments();

  const [activeTab, setActiveTab] = useState<PreviewTab>('extracted');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = async () => {
    if (!documentRecord) {
      return;
    }
    setIsRetrying(true);
    try {
      await reprocessDocument(documentRecord.id);
      await reload();
    } finally {
      setIsRetrying(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!documentRecord) {
      return;
    }
    setIsDeleting(true);
    try {
      await deleteDocument(documentRecord.id);
      navigate('/documents');
    } catch {
      setDeleteOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Loading document preview...</span>
      </div>
    );
  }

  if (error || !documentRecord) {
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="Document unavailable"
          description={
            error ??
            'The requested document could not be found. It may have been removed.'
          }
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/documents')}
            >
              Back to Documents Library
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => navigate('/documents')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Documents library</span>
          </button>

          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 break-words">
            {documentRecord.name}
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <StatusIndicator status={documentRecord.status} />
            <span aria-hidden="true">·</span>
            <span className="font-mono uppercase text-slate-700 dark:text-slate-300">
              {documentRecord.extension.replace('.', '')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{FILE_CATEGORY_LABELS[documentRecord.category]}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatFileSize(documentRecord.sizeBytes)}
            </span>
            {documentRecord.wordCount !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {documentRecord.wordCount.toLocaleString()} words
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Uploaded {formatDateTime(documentRecord.uploadedAt)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            icon={<RotateCcw className="w-3.5 h-3.5" />}
            disabled={isRetrying || documentRecord.status === 'processing'}
            onClick={() => void handleRetry()}
          >
            {documentRecord.status === 'failed'
              ? 'Retry extraction'
              : 'Reprocess'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<Pencil className="w-3.5 h-3.5" />}
            onClick={() => setEditOpen(true)}
          >
            Edit metadata
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={<Trash2 className="w-3.5 h-3.5" />}
            onClick={() => setDeleteOpen(true)}
            className="text-red-600 hover:text-red-700 dark:text-red-400"
          >
            Remove
          </Button>
        </div>
      </div>

      {/* Mode Switcher clearly distinguishing Extracted Content from Original File */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Document preview mode"
          className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'extracted'}
            onClick={() => setActiveTab('extracted')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'extracted'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Extracted content preview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'original'}
            onClick={() => setActiveTab('original')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'original'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Original file preview
          </button>
          {documentRecord.status === 'processed' && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'insights'}
              onClick={() => setActiveTab('insights')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'insights'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              AI insights
            </button>
          )}
        </div>

        <span className="text-xs font-mono text-slate-400 dark:text-slate-500">
          SHA-256: {documentRecord.checksumSha256.slice(0, 12)}…
        </span>
      </div>

      {activeTab === 'extracted' ? (
        documentRecord.status === 'processing' ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 space-y-4">
            <div className="flex items-center gap-3">
              <Loader2
                className="w-5 h-5 text-blue-600 animate-spin shrink-0"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Extracting document content…
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {documentRecord.processingStage ?? 'Running format extractor'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${documentRecord.processingProgress}%` }}
                />
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 w-10 text-right">
                {documentRecord.processingProgress}%
              </span>
            </div>
          </div>
        ) : documentRecord.status === 'failed' ? (
          <div
            role="alert"
            className="rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Extraction failed for this document
                </h2>
                <p className="mt-1 text-sm text-red-700 dark:text-red-400 leading-relaxed">
                  {documentRecord.errorMessage ??
                    'Unable to parse content from this file.'}
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  You can still inspect or download the original uploaded file
                  using the Original file preview tab.
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              disabled={isRetrying}
              onClick={() => void handleRetry()}
            >
              Retry extraction
            </Button>
          </div>
        ) : content ? (
          <ExtractedContentViewer content={content} />
        ) : (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No extracted content is stored for this document yet. Click
            Reprocess to run extraction.
          </div>
        )
      ) : activeTab === 'insights' ? (
        <DocumentAIInsightsPanel document={documentRecord} />
      ) : (
        <OriginalFileViewer
          document={documentRecord}
          onSwitchToExtracted={() => setActiveTab('extracted')}
        />
      )}

      <DocumentMetadataModal
        document={editOpen ? documentRecord : null}
        onClose={() => {
          setEditOpen(false);
          void reload();
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Remove document"
        message={`Remove "${documentRecord.name}" from Echo? This deletes the uploaded file, metadata, extracted content, and linked knowledge records.`}
        confirmLabel="Remove document"
        destructive
        isBusy={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
