import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  FileCheck2,
  History,
  Radar,
  RefreshCw,
  Repeat2,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import { MetricStrip } from '@/src/components/dashboard/MetricStrip';
import { FILE_CATEGORY_LABELS } from '@/src/constants/fileTypes';
import { useAppContext } from '@/src/contexts/AppContext';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { proactiveService } from '@/src/services/proactive/proactiveService';
import type { ProactiveOverviewStats } from '@/src/types/proactive';
import { formatFileSize } from '@/src/utils/fileValidation';
import { formatDateTime } from '@/src/utils/formatters';

export function DashboardPage() {
  const navigate = useNavigate();
  const { loadError, refreshAll } = useAppContext();
  const { workspaces } = useWorkspaces();
  const { documents, statusCounts, totalStorageBytes } = useDocuments();
  const [proactiveStats, setProactiveStats] =
    useState<ProactiveOverviewStats | null>(null);

  useEffect(() => {
    let active = true;
    proactiveService
      .getOverview()
      .then((res) => {
        if (active) setProactiveStats(res.stats);
      })
      .catch(() => {
        // Non-fatal on initial load
      });
    return () => {
      active = false;
    };
  }, [documents.length]);

  const recentDocuments = documents.slice(0, 12);

  const intelligenceShortcuts = [
    {
      tab: 'echoes',
      label: 'Knowledge Echoes',
      metric: proactiveStats ? `${proactiveStats.echoCount} surfaced` : 'Archive memory',
      detail: 'Forgotten decisions & solutions',
      icon: History,
    },
    {
      tab: 'repeated',
      label: 'Repeated Ideas',
      metric: proactiveStats
        ? `${proactiveStats.openDejaVuCount} open`
        : 'Déjà-vu check',
      detail: 'Past rejections & reconsideration',
      icon: Repeat2,
    },
    {
      tab: 'premises',
      label: 'Premise Monitor',
      metric: proactiveStats
        ? `${proactiveStats.brokenPremises} broken · ${proactiveStats.openAlertCount} alerts`
        : 'Watch active',
      detail: 'Assumption verification & alerts',
      icon: ShieldAlert,
    },
    {
      tab: 'briefs',
      label: 'Decision Briefs',
      metric: proactiveStats ? `${proactiveStats.briefCount} reports` : 'PDF & Markdown',
      detail: 'Executive reports & export',
      icon: FileCheck2,
    },
  ] as const;

  return (
    <div className="h-full flex flex-col gap-5 overflow-hidden">
      {/* Static Hero Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Document intelligence overview
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Upload multi-format files into Echo, track evolving knowledge, verify
            decision assumptions, and export grounded decision briefs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            icon={<Radar className="w-3.5 h-3.5" />}
            onClick={() => navigate('/proactive')}
          >
            Decision Intel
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
          className="shrink-0 rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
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

      {/* Static Metrics Row */}
      <div className="shrink-0">
        <MetricStrip
          workspaceCount={workspaces.length}
          documentCount={documents.length}
          stagedCount={statusCounts.selected}
          totalBytes={totalStorageBytes}
        />
      </div>

      {/* Static Proactive & Decision Intelligence Quick Access */}
      <section
        aria-label="Decision intelligence modules"
        className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {intelligenceShortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => navigate(`/proactive?tab=${item.tab}`)}
              className="group text-left rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 dark:hover:border-blue-500/50 px-4 py-3 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.label}
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0 transition-colors" />
              </div>
              <p className="mt-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums truncate">
                {item.metric}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                {item.detail}
              </p>
            </button>
          );
        })}
      </section>

      {/* Adjusted Recent Uploads: flex-1 inside static viewport with internal table scroll */}
      <section
        aria-label="Recent documents"
        className="flex-1 min-h-0 flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
      >
        <div className="shrink-0 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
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
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            <span>Open library</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentDocuments.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <EmptyState
              icon={<Upload className="w-5 h-5" />}
              title="No documents uploaded yet"
              description="Upload PDF, Office, spreadsheet, text, or image files in the Documents Library to activate Echo intelligence."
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
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-white dark:bg-slate-900">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-2.5">Document</th>
                  <th className="px-4 py-2.5">Format</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Size</th>
                  <th className="px-5 py-2.5 text-right">Uploaded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {recentDocuments.map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-slate-100 max-w-xs truncate">
                      <button
                        type="button"
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        className="text-left hover:text-blue-600 dark:hover:text-blue-400 truncate max-w-full transition-colors"
                      >
                        {doc.name}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <span className="font-mono uppercase text-slate-700 dark:text-slate-300">
                        {doc.extension.replace('.', '')}
                      </span>{' '}
                      · {FILE_CATEGORY_LABELS[doc.category]}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusIndicator status={doc.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatFileSize(doc.sizeBytes)}
                    </td>
                    <td className="px-5 py-2.5 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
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
