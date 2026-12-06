import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#4B2E83]/15 via-[#9671F6]/20 to-[#F5F2FF] dark:from-[#4936D9]/25 dark:via-[#923CFF]/20 dark:to-[#087CF0]/20 border border-[#9671F6]/40 dark:border-[#923CFF]/30 text-[#4B2E83] dark:text-[#F3F4FF] shadow-[0_6px_20px_-6px_rgba(150,113,246,0.35)] dark:shadow-[0_0_24px_-6px_rgba(146,60,255,0.4)] flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#4B2E83] dark:text-[#F3F4FF]">
        {title}
      </h3>
      <p className="mt-1.5 text-sm text-[#6E589E] dark:text-[#A5ACCC] max-w-md leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
