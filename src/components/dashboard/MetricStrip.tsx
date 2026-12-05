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
      label: 'Uploaded documents',
      value: String(documentCount),
      detail: 'Stored in library',
      icon: FileText,
    },
    {
      label: 'Active workspaces',
      value: String(workspaceCount),
      detail: 'Organized knowledge spaces',
      icon: FolderKanban,
    },
    {
      label: 'Staged in queue',
      value: String(stagedCount),
      detail: 'Selected awaiting upload',
      icon: Layers,
    },
    {
      label: 'Stored volume',
      value: formatFileSize(totalBytes),
      detail: 'Across uploaded files',
      icon: Database,
    },
  ];

  return (
    <section
      aria-label="Platform overview metrics"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.label} className="px-5 py-3.5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {item.label}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {item.value}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                {item.detail}
              </p>
            </div>
            <span className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
            </span>
          </div>
        );
      })}
    </section>
  );
}

