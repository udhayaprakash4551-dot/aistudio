import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, FolderPlus, RefreshCw, Upload } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import { LifecycleSummary } from '@/src/components/dashboard/LifecycleSummary';
import { MetricStrip } from '@/src/components/dashboard/MetricStrip';
import { CreateWorkspaceModal } from '@/src/components/workspace/CreateWorkspaceModal';
import { WorkspaceCard } from '@/src/components/workspace/WorkspaceCard';
import { FILE_CATEGORY_LABELS } from '@/src/constants/fileTypes';
import { useAppContext } from '@/src/contexts/AppContext';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { formatFileSize } from '@/src/utils/fileValidation';
import { formatDateTime } from '@/src/utils/formatters';

export function DashboardPage() {
  const navigate = useNavigate();
  const { isInitialLoading, loadError, refreshAll } = useAppContext();
  const { workspaces, setActiveWorkspaceId } = useWorkspaces();
  const { documents, statusCounts, totalStorageBytes } = useDocuments();
  const [createOpen, setCreateOpen] = useState(false);

  const recentDocuments = documents.slice(0, 5);

  const handleOpenWorkspace = (workspaceId: string) => {
    setActiveWorkspaceId(workspaceId);
    navigate(`/workspaces/${workspaceId}`);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Knowledge workspace overview
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Upload multi-format files, organize sources into workspaces and
            collections, and monitor ingestion status as Knowly AI scales toward
            document-grounded Q&amp;A.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            icon={<FolderPlus className="w-3.5 h-3.5" />}
            onClick={() => setCreateOpen(true)}
          >
            New workspace
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Upload className="w-3.5 h-3.5" />}
            onClick={() => navigate('/documents')}
          >
            Upload documents
          </Button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 p-4 flex flex-wrap items-center justify-between gap-3"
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

      <MetricStrip
        workspaceCount={workspaces.length}
        documentCount={documents.length}
        stagedCount={statusCounts.selected}
        totalBytes={totalStorageBytes}
      />

      <section aria-label="Workspaces">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Workspaces
          </h2>
          <button
            type="button"
            onClick={() => navigate('/workspaces')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            <span>View all workspaces</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {isInitialLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-36 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : workspaces.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <EmptyState
              icon={<FolderPlus className="w-5 h-5" />}
              title="No workspaces created yet"
              description="Create your first workspace to organize documents and collections by project or topic."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  Create workspace
                </Button>
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workspaces.slice(0, 4).map((workspace) => (
              <WorkspaceCard
                key={workspace.id}
                workspace={workspace}
                onOpen={handleOpenWorkspace}
              />
            ))}
          </div>
        )}
      </section>

      <LifecycleSummary statusCounts={statusCounts} />

      <section
        aria-label="Recent documents"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent uploads
          </h2>
          <button
            type="button"
            onClick={() => navigate('/documents')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            <span>Open library</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentDocuments.length === 0 ? (
          <EmptyState
            icon={<Upload className="w-5 h-5" />}
            title="No documents uploaded yet"
            description="Go to the Documents Library to select, validate, and upload PDF, Office, spreadsheet, text, or image files."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/documents')}
              >
                Upload first document
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3">Document</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Size</th>
                  <th className="px-5 py-3 text-right">Uploaded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {recentDocuments.map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100 max-w-xs truncate">
                      <button
                        type="button"
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        className="text-left hover:text-blue-600 dark:hover:text-blue-400 truncate max-w-full transition-colors"
                      >
                        {doc.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <span className="font-mono uppercase text-slate-700 dark:text-slate-300">
                        {doc.extension.replace('.', '')}
                      </span>{' '}
                      · {FILE_CATEGORY_LABELS[doc.category]}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusIndicator status={doc.status} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatFileSize(doc.sizeBytes)}
                    </td>
                    <td className="px-5 py-3 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(doc.uploadedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
