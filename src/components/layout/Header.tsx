import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Upload } from 'lucide-react';
import { PRIMARY_NAV_ITEMS } from '@/src/constants/navigation';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { workspaces } = useWorkspaces();
  const { documents } = useDocuments();

  const workspaceRouteMatch = location.pathname.match(/^\/workspaces\/([^/]+)$/);
  const matchedWorkspace = workspaceRouteMatch
    ? workspaces.find((ws) => ws.id === workspaceRouteMatch[1])
    : null;

  const documentRouteMatch = location.pathname.match(/^\/documents\/([^/]+)$/);
  const matchedDocument = documentRouteMatch
    ? documents.find((doc) => doc.id === documentRouteMatch[1])
    : null;

  const activeNav =
    PRIMARY_NAV_ITEMS.find((item) =>
      item.path === '/'
        ? location.pathname === '/'
        : location.pathname.startsWith(item.path)
    ) ?? PRIMARY_NAV_ITEMS[0];

  const detailTrailLabel = matchedWorkspace?.name ?? matchedDocument?.name ?? null;

  return (
    <header className="h-16 px-4 sm:px-6 lg:px-8 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-sm min-w-0"
        >
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Echo
          </span>
          {location.pathname !== '/' && (
            <>
              <span
                aria-hidden="true"
                className="text-slate-300 dark:text-slate-700"
              >
                /
              </span>
              <span className="font-medium text-slate-600 dark:text-slate-300 truncate">
                {activeNav.breadcrumb}
              </span>
            </>
          )}
          {detailTrailLabel && (
            <>
              <span
                aria-hidden="true"
                className="text-slate-300 dark:text-slate-700"
              >
                /
              </span>
              <span className="text-slate-600 dark:text-slate-300 truncate max-w-[260px]">
                {detailTrailLabel}
              </span>
            </>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => navigate('/documents?focus=upload')}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Upload files</span>
        </button>
      </div>
    </header>
  );
}
