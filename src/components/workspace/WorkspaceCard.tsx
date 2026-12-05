import { ArrowUpRight, FolderKanban, Trash2 } from 'lucide-react';
import type { Workspace } from '@/src/types';
import { formatShortDate } from '@/src/utils/formatters';

interface WorkspaceCardProps {
  workspace: Workspace;
  isActive?: boolean;
  onOpen: (workspaceId: string) => void;
  onRequestDelete?: (workspace: Workspace) => void;
}

export function WorkspaceCard({
  workspace,
  isActive = false,
  onOpen,
  onRequestDelete,
}: WorkspaceCardProps) {
  return (
    <div
      className={`group rounded-xl bg-white dark:bg-slate-900 border transition-colors duration-150 p-5 flex flex-col justify-between ${
        isActive
          ? 'border-blue-500 dark:border-blue-500'
          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpen(workspace.id)}
            className="text-left flex items-center gap-2.5 min-w-0"
          >
            <FolderKanban
              className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              {workspace.name}
            </h3>
          </button>

          {onRequestDelete && (
            <button
              type="button"
              onClick={() => onRequestDelete(workspace)}
              aria-label={`Delete workspace ${workspace.name}`}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
          {workspace.description || 'No description added yet.'}
        </p>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2 tabular-nums">
          <span>
            {workspace.documentCount}{' '}
            {workspace.documentCount === 1 ? 'document' : 'documents'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {workspace.collections.length}{' '}
            {workspace.collections.length === 1 ? 'collection' : 'collections'}
          </span>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span className="hidden sm:inline">
            {formatShortDate(workspace.updatedAt)}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onOpen(workspace.id)}
          className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
        >
          <span>Open</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
