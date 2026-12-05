import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import {
  DOCUMENT_LIFECYCLE_ORDER,
  DOCUMENT_STATUS_META,
} from '@/src/constants/statuses';
import type { DocumentStatus } from '@/src/types';

interface LifecycleSummaryProps {
  statusCounts: Record<DocumentStatus, number>;
}

export function LifecycleSummary({ statusCounts }: LifecycleSummaryProps) {
  return (
    <section
      aria-label="Document processing pipeline stages"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6"
    >
      <div className="mb-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Document processing lifecycle
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Every file moves transparently from local selection through upload,
          format-specific extraction or OCR, and structured block normalization.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
        {DOCUMENT_LIFECYCLE_ORDER.map((status) => (
          <div key={status} className="py-2">
            <div className="flex items-center justify-between gap-2">
              <StatusIndicator status={status} showTooltip={false} />
              <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {statusCounts[status]}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {DOCUMENT_STATUS_META[status].description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
