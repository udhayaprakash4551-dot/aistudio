import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppContext } from '@/src/contexts/AppContext';

export function ToastContainer() {
  const { notices, dismissNotice } = useAppContext();

  if (notices.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none"
    >
      {notices.map((notice) => {
        const icon =
          notice.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : notice.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          );

        return (
          <div
            key={notice.id}
            className="pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md text-sm text-slate-800 dark:text-slate-100"
          >
            {icon}
            <p className="flex-1 leading-snug">{notice.message}</p>
            <button
              type="button"
              onClick={() => dismissNotice(notice.id)}
              aria-label="Dismiss notification"
              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
