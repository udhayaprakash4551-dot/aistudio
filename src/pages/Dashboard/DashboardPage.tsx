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
      index: '01',
      label: 'Knowledge Echoes',
      metric: proactiveStats
        ? `${proactiveStats.echoCount} surfaced`
        : 'Archive memory',
      detail: 'Forgotten decisions & solutions',
      icon: History,
    },
    {
      tab: 'repeated',
      index: '02',
      label: 'Repeated Ideas',
      metric: proactiveStats
        ? `${proactiveStats.openDejaVuCount} open`
        : 'Déjà-vu check',
      detail: 'Past rejections & reconsideration',
      icon: Repeat2,
    },
    {
      tab: 'premises',
      index: '03',
      label: 'Premise Monitor',
      metric: proactiveStats
        ? `${proactiveStats.brokenPremises} broken · ${proactiveStats.openAlertCount} alerts`
        : 'Watch active',
      detail: 'Assumption verification & alerts',
      icon: ShieldAlert,
    },
    {
      tab: 'briefs',
      index: '04',
      label: 'Decision Briefs',
      metric: proactiveStats
        ? `${proactiveStats.briefCount} reports`
        : 'PDF & Markdown',
      detail: 'Executive reports & export',
      icon: FileCheck2,
    },
  ] as const;

  const quickCapabilityItems = [
    {
      label: 'Knowledge Graph',
      detail: 'Entity lineage & evolutions',
      path: '/knowledge',
      icon: Radar,
    },
    {
      label: 'Grounded Chat',
      detail: 'Multi-document citations',
      path: '/chat',
      icon: FileCheck2,
    },
    {
      label: 'Document Library',
      detail: `${documents.length} indexed · ${statusCounts.processed} ready`,
      path: '/documents',
      icon: Upload,
    },
  ] as const;

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Static Monochromatic Hero Section */}
      <section
        aria-label="Echo command overview"
        className="shrink-0 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Echo
            </span>
            <span aria-hidden="true">·</span>
            <span>Proactive & Decision Intelligence</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {workspaces.length} workspaces · {documents.length} documents
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
                Document intelligence overview
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                Synthesize multi-format archives, surface forgotten organizational
                memory, monitor fragile decision assumptions, and compile grounded
                briefs.
              </p>
            </div>
          </div>
        </div>

        <div className="shrink-0 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-3">
          <div className="hidden xl:flex items-center divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50/70 dark:bg-slate-950/50">
            {quickCapabilityItems.map((cap) => {
              const CapIcon = cap.icon;
              return (
                <button
                  key={cap.path}
                  type="button"
                  onClick={() => navigate(cap.path)}
                  className="group px-3.5 py-2 text-left hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors first:rounded-l-lg last:rounded-r-lg"
                >
                  <div className="flex items-center gap-2">
                    <CapIcon
                      className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300 shrink-0 transition-transform group-hover:scale-105"
                      strokeWidth={1.75}
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {cap.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {cap.detail}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/proactive')}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Radar
                className="w-3.5 h-3.5 text-slate-800 dark:text-slate-200 shrink-0"
                strokeWidth={1.75}
              />
              <span>Decision Intel</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/documents')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload
                className="w-3.5 h-3.5 text-current shrink-0"
                strokeWidth={1.75}
              />
              <span>Upload documents</span>
            </button>
          </div>
        </div>
      </section>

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

      {/* Static Proactive & Decision Intelligence Quick Access (Monochromatic Icons) */}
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
              className="group text-left rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-900 dark:hover:border-slate-300 px-4 py-3.5 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 group-hover:bg-slate-900 group-hover:text-white group-hover:border-slate-900 dark:group-hover:bg-slate-100 dark:group-hover:text-slate-900 dark:group-hover:border-slate-100 flex items-center justify-center shrink-0 transition-colors">
                    <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.label}
                    </span>
                  </div>
                </div>
                <ArrowRight
                  className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-100 shrink-0 transition-colors"
                  strokeWidth={1.75}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums truncate">
                  {item.metric}
                </span>
                <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                  {item.index}
                </span>
              </div>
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
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Open library</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>

        {recentDocuments.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <EmptyState
              icon={<Upload className="w-5 h-5 text-slate-700 dark:text-slate-300" strokeWidth={1.75} />}
              title="No documents uploaded yet"
              description="Upload PDF, Office, spreadsheet, text, or image files in the Documents Library to activate Echo intelligence."
              action={
                <button
                  type="button"
                  onClick={() => navigate('/documents')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Upload first document</span>
                </button>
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
                        className="text-left hover:underline truncate max-w-full transition-colors cursor-pointer"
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
