import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  FileText,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';
import { EmptyState } from '@/src/components/common/EmptyState';
import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import { FILE_CATEGORY_LABELS } from '@/src/constants/fileTypes';
import { useAppContext } from '@/src/contexts/AppContext';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import type {
  Document,
  DocumentStatus,
  SupportedFileCategory,
} from '@/src/types';
import { formatFileSize } from '@/src/utils/fileValidation';
import { formatDateTime } from '@/src/utils/formatters';
import { DocumentMetadataModal } from './DocumentMetadataModal';

interface DocumentListProps {
  fixedWorkspaceId?: string;
  title?: string;
  emptyAction?: React.ReactNode;
}

export function DocumentList({
  fixedWorkspaceId,
  title = 'Uploaded documents',
  emptyAction,
}: DocumentListProps) {
  const navigate = useNavigate();
  const { user } = useAppContext();
  const { workspaces } = useWorkspaces();
  const [search, setSearch] = useState('');
  const [workspaceFilter, setWorkspaceFilter] = useState<string>(
    fixedWorkspaceId ?? 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<
    SupportedFileCategory | 'all'
  >('all');
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | 'all'>(
    'all'
  );

  const [editingDoc, setEditingDoc] = useState<Document | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<Document | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const { filteredDocuments, deleteDocument, reprocessDocument } = useDocuments(
    {
      search,
      workspaceId: fixedWorkspaceId ?? workspaceFilter,
      category: categoryFilter,
      status: statusFilter,
    }
  );

  const workspaceMap = useMemo(
    () => new Map(workspaces.map((ws) => [ws.id, ws.name])),
    [workspaces]
  );

  const handleConfirmDelete = async () => {
    if (!deletingDoc) {
      return;
    }
    setIsDeleting(true);
    try {
      await deleteDocument(deletingDoc.id);
      setDeletingDoc(null);
    } catch {
      // Error toast is already surfaced by AppContext.deleteDocument
      setDeletingDoc(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const rowPadding = user.preferences.compactDocumentRows ? 'py-2.5' : 'py-3.5';

  return (
    <section
      aria-label={title}
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            ({filteredDocuments.length})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter by name or tag..."
              aria-label="Filter documents by name or tag"
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          {!fixedWorkspaceId && (
            <select
              aria-label="Filter by workspace"
              value={workspaceFilter}
              onChange={(event) => setWorkspaceFilter(event.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">All workspaces</option>
              <option value="unassigned">Unassigned</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by file category"
            value={categoryFilter}
            onChange={(event) =>
              setCategoryFilter(
                event.target.value as SupportedFileCategory | 'all'
              )
            }
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="all">All formats</option>
            {(
              Object.entries(FILE_CATEGORY_LABELS) as Array<
                [SupportedFileCategory, string]
              >
            ).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by lifecycle status"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as DocumentStatus | 'all')
            }
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="all">All statuses</option>
            <option value="processing">Processing</option>
            <option value="processed">Processed</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      {filteredDocuments.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No documents found"
          description={
            search || categoryFilter !== 'all' || statusFilter !== 'all'
              ? 'No uploaded documents match your active filter criteria. Clear filters to view all items.'
              : 'Upload PDF, presentation, spreadsheet, text, or image files above to extract and preview their content.'
          }
          action={emptyAction}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3">Document</th>
                <th className="px-4 py-3 whitespace-nowrap">Format</th>
                {!fixedWorkspaceId && (
                  <th className="px-4 py-3 whitespace-nowrap">Workspace</th>
                )}
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Words</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Size</th>
                <th className="px-4 py-3 whitespace-nowrap">Uploaded</th>
                <th className="px-5 py-3 text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredDocuments.map((doc) => (
                <tr
                  key={doc.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className={`px-5 ${rowPadding} max-w-xs`}>
                    <button
                      type="button"
                      onClick={() => navigate(`/documents/${doc.id}`)}
                      className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 truncate block max-w-full transition-colors"
                    >
                      {doc.name}
                    </button>
                    {doc.status === 'processing' && doc.processingStage ? (
                      <div className="mt-0.5 text-xs text-blue-600 dark:text-blue-400 truncate">
                        {doc.processingStage} ({doc.processingProgress}%)
                      </div>
                    ) : doc.status === 'failed' && doc.errorMessage ? (
                      <div className="mt-0.5 text-xs text-red-600 dark:text-red-400 truncate">
                        {doc.errorMessage}
                      </div>
                    ) : doc.description || doc.tags.length > 0 ? (
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {doc.description || doc.tags.join(' · ')}
                      </div>
                    ) : null}
                  </td>
                  <td
                    className={`px-4 ${rowPadding} text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap`}
                  >
                    <span className="font-mono uppercase">
                      {doc.extension.replace('.', '')}
                    </span>
                    <span
                      aria-hidden="true"
                      className="mx-1.5 text-slate-300 dark:text-slate-700"
                    >
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {FILE_CATEGORY_LABELS[doc.category]}
                    </span>
                    {doc.ocrUsed && (
                      <>
                        <span
                          aria-hidden="true"
                          className="mx-1.5 text-slate-300 dark:text-slate-700"
                        >
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          OCR
                        </span>
                      </>
                    )}
                  </td>
                  {!fixedWorkspaceId && (
                    <td
                      className={`px-4 ${rowPadding} text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap`}
                    >
                      {doc.workspaceId
                        ? (workspaceMap.get(doc.workspaceId) ?? 'Unassigned')
                        : 'Unassigned'}
                    </td>
                  )}
                  <td className={`px-4 ${rowPadding} whitespace-nowrap`}>
                    <StatusIndicator status={doc.status} />
                  </td>
                  <td
                    className={`px-4 ${rowPadding} text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap`}
                  >
                    {doc.wordCount !== null
                      ? doc.wordCount.toLocaleString()
                      : '—'}
                  </td>
                  <td
                    className={`px-4 ${rowPadding} text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap`}
                  >
                    {formatFileSize(doc.sizeBytes)}
                  </td>
                  <td
                    className={`px-4 ${rowPadding} text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap`}
                  >
                    {formatDateTime(doc.uploadedAt)}
                  </td>
                  <td
                    className={`px-5 ${rowPadding} text-right whitespace-nowrap`}
                  >
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        aria-label={`Preview ${doc.name}`}
                        title="Open document preview"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/40 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {doc.status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => void reprocessDocument(doc.id)}
                          aria-label={`Retry processing ${doc.name}`}
                          title="Retry extraction"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/40 transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingDoc(doc)}
                        aria-label={`Edit metadata for ${doc.name}`}
                        title="Edit metadata"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingDoc(doc)}
                        aria-label={`Remove ${doc.name}`}
                        title="Remove document"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DocumentMetadataModal
        document={editingDoc}
        onClose={() => setEditingDoc(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingDoc)}
        title="Remove document"
        message={`Remove "${deletingDoc?.name ?? ''}" from Echo? This deletes the uploaded file, metadata, extracted content, and linked knowledge records.`}
        confirmLabel="Remove document"
        destructive
        isBusy={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingDoc(null)}
      />
    </section>
  );
}
