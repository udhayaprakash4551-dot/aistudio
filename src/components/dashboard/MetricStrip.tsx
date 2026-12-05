import { Database, FileText, FolderKanban, Layers } from 'lucide-react';
import { formatFileSize } from '@/src/utils/fileValidation';

interface MetricStripProps {
  workspaceCount: number;
  documentCount: number;
  stagedCount: number;
  totalBytes: number;
}

export function MetricStrip({
  workspaceCount,
  documentCount,
  stagedCount,
  totalBytes,
}: MetricStripProps) {
  const items = [
    {
      label: 'Uploaded Documents',
      value: String(documentCount),
      detail: 'Stored in library',
      icon: FileText,
      topColor: '#9333EA', // Purple
      hoverShadowClass:
        'hover:shadow-[0_14px_32px_-10px_rgba(147,51,234,0.24),0_4px_12px_-2px_rgba(147,51,234,0.10)]',
      iconBadgeClass:
        'border-purple-200/80 dark:border-purple-800/60 bg-purple-50/70 dark:bg-purple-950/40 text-[#9333EA] dark:text-purple-300',
    },
    {
      label: 'Active Workspaces',
      value: String(workspaceCount),
      detail: 'Organized knowledge spaces',
      icon: FolderKanban,
      topColor: '#2196F3', // Blue
      hoverShadowClass:
        'hover:shadow-[0_14px_32px_-10px_rgba(33,150,243,0.24),0_4px_12px_-2px_rgba(33,150,243,0.10)]',
      iconBadgeClass:
        'border-blue-200/80 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/40 text-[#2196F3] dark:text-blue-300',
    },
    {
      label: 'Staged in Queue',
      value: String(stagedCount),
      detail: 'Selected awaiting upload',
      icon: Layers,
      topColor: '#EC4899', // Pink
      hoverShadowClass:
        'hover:shadow-[0_14px_32px_-10px_rgba(236,72,153,0.24),0_4px_12px_-2px_rgba(236,72,153,0.10)]',
      iconBadgeClass:
        'border-pink-200/80 dark:border-pink-800/60 bg-pink-50/70 dark:bg-pink-950/40 text-[#EC4899] dark:text-pink-300',
    },
    {
      label: 'Stored Sources',
      value: formatFileSize(totalBytes),
      detail: 'Across uploaded files',
      icon: Database,
      topColor: '#10B981', // Green
      hoverShadowClass:
        'hover:shadow-[0_14px_32px_-10px_rgba(16,185,129,0.24),0_4px_12px_-2px_rgba(16,185,129,0.10)]',
      iconBadgeClass:
        'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-[#10B981] dark:text-emerald-300',
    },
  ] as const;

  return (
    <section
      aria-label="Platform overview metrics"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            style={{
              borderTopWidth: '5.5px',
              borderTopStyle: 'solid',
              borderTopColor: item.topColor,
            }}
            className={`group relative rounded-2xl echo-glass-card px-5 py-4 flex items-start justify-between gap-3 transition-all duration-200 ease-in-out hover:-translate-y-0.5 ${item.hoverShadowClass}`}
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                {item.label}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {item.value}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                {item.detail}
              </p>
            </div>
            <span
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-200 ease-in-out group-hover:scale-105 ${item.iconBadgeClass}`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.85} />
            </span>
          </div>
        );
      })}
    </section>
  );
}
