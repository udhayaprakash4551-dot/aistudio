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
    },
    {
      label: 'Active workspaces',
      value: String(workspaceCount),
      detail: 'Organized knowledge spaces',
    },
    {
      label: 'Staged in queue',
      value: String(stagedCount),
      detail: 'Selected awaiting upload',
    },
    {
      label: 'Stored volume',
      value: formatFileSize(totalBytes),
      detail: 'Across uploaded files',
    },
  ];

  return (
    <section
      aria-label="Platform overview metrics"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800"
    >
      {items.map((item) => (
        <div key={item.label} className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {item.label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {item.value}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {item.detail}
          </p>
        </div>
      ))}
    </section>
  );
}
