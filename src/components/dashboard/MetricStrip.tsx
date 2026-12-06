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
      topColor: '#9671F6', // Lavender / Electric Violet
      hoverShadowClass:
        'hover:shadow-[0_18px_36px_-10px_rgba(75,46,131,0.24),0_4px_14px_-2px_rgba(150,113,246,0.20)] dark:hover:shadow-[0_18px_40px_-10px_rgba(146,60,255,0.34),0_4px_14px_-2px_rgba(146,60,255,0.18)]',
      iconBadgeClass:
        'border-[#9671F6]/45 dark:border-[#923CFF]/45 bg-[#F5F2FF] dark:bg-[#923CFF]/18 text-[#4B2E83] dark:text-[#E89BFF] shadow-[0_2px_10px_rgba(150,113,246,0.22)] dark:shadow-[0_0_16px_rgba(146,60,255,0.28)]',
    },
    {
      label: 'Active Workspaces',
      value: String(workspaceCount),
      detail: 'Organized knowledge spaces',
      icon: FolderKanban,
      topColor: '#2196F3', // Blue
      hoverShadowClass:
        'hover:shadow-[0_18px_36px_-10px_rgba(33,150,243,0.24),0_4px_14px_-2px_rgba(33,150,243,0.14)] dark:hover:shadow-[0_18px_40px_-10px_rgba(8,124,240,0.34),0_4px_14px_-2px_rgba(8,124,240,0.18)]',
      iconBadgeClass:
        'border-blue-300/70 dark:border-[#087CF0]/45 bg-blue-50/80 dark:bg-[#087CF0]/18 text-[#2196F3] dark:text-[#7AD2FF] shadow-[0_2px_10px_rgba(33,150,243,0.18)] dark:shadow-[0_0_16px_rgba(8,124,240,0.28)]',
    },
    {
      label: 'Staged in Queue',
      value: String(stagedCount),
      detail: 'Selected awaiting upload',
      icon: Layers,
      topColor: '#EC4899', // Pink
      hoverShadowClass:
        'hover:shadow-[0_18px_36px_-10px_rgba(236,72,153,0.24),0_4px_14px_-2px_rgba(236,72,153,0.14)] dark:hover:shadow-[0_18px_40px_-10px_rgba(245,196,119,0.28),0_4px_14px_-2px_rgba(245,196,119,0.15)]',
      iconBadgeClass:
        'border-pink-300/70 dark:border-[#F5C477]/45 bg-pink-50/80 dark:bg-[#F5C477]/16 text-[#EC4899] dark:text-[#F5C477] shadow-[0_2px_10px_rgba(236,72,153,0.18)] dark:shadow-[0_0_16px_rgba(245,196,119,0.24)]',
    },
    {
      label: 'Stored Sources',
      value: formatFileSize(totalBytes),
      detail: 'Across uploaded files',
      icon: Database,
      topColor: '#10B981', // Emerald Green
      hoverShadowClass:
        'hover:shadow-[0_18px_36px_-10px_rgba(16,185,129,0.24),0_4px_14px_-2px_rgba(16,185,129,0.14)] dark:hover:shadow-[0_18px_40px_-10px_rgba(0,201,154,0.32),0_4px_14px_-2px_rgba(0,201,154,0.16)]',
      iconBadgeClass:
        'border-emerald-300/70 dark:border-[#00C99A]/45 bg-emerald-50/80 dark:bg-[#00C99A]/16 text-[#10B981] dark:text-[#00C99A] shadow-[0_2px_10px_rgba(16,185,129,0.18)] dark:shadow-[0_0_16px_rgba(0,201,154,0.26)]',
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
              <p className="text-xs font-medium text-[#6E589E] dark:text-[#A5ACCC] truncate">
                {item.label}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight font-mono tabular-nums text-[#4B2E83] dark:text-[#F3F4FF]">
                {item.value}
              </p>
              <p className="mt-0.5 text-xs text-[#6E589E]/90 dark:text-[#A5ACCC]/80 truncate">
                {item.detail}
              </p>
            </div>
            <span
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 ease-in-out group-hover:scale-105 ${item.iconBadgeClass}`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.85} />
            </span>
          </div>
        );
      })}
    </section>
  );
}
