import { NavLink, useNavigate } from 'react-router-dom';
import {
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Network,
  Plus,
  Radar,
  Settings,
} from 'lucide-react';
import { PRIMARY_NAV_ITEMS, type NavRouteItem } from '@/src/constants/navigation';
import { useAppContext } from '@/src/contexts/AppContext';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';

interface SidebarProps {
  onNavigate?: () => void;
  onOpenCreateWorkspace: () => void;
}

function renderNavIcon(iconName: NavRouteItem['iconName']) {
  const cls = 'w-4 h-4 shrink-0';
  switch (iconName) {
    case 'dashboard':
      return <LayoutDashboard className={cls} aria-hidden="true" />;
    case 'documents':
      return <FileText className={cls} aria-hidden="true" />;
    case 'workspace':
      return <FolderKanban className={cls} aria-hidden="true" />;
    case 'knowledge':
      return <Network className={cls} aria-hidden="true" />;
    case 'proactive':
      return <Radar className={cls} aria-hidden="true" />;
    case 'assistant':
      return <MessageSquareText className={cls} aria-hidden="true" />;
    case 'settings':
      return <Settings className={cls} aria-hidden="true" />;
  }
}

export function Sidebar({ onNavigate, onOpenCreateWorkspace }: SidebarProps) {
  const navigate = useNavigate();
  const { user, signOut } = useAppContext();
  const { workspaces, activeWorkspaceId, setActiveWorkspaceId } =
    useWorkspaces();

  const handleSelectWorkspace = (workspaceId: string) => {
    setActiveWorkspaceId(workspaceId);
    navigate(`/workspaces/${workspaceId}`);
    onNavigate?.();
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-5 flex items-center border-b border-slate-200 dark:border-slate-800 shrink-0">
        <NavLink
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-blue-600 dark:text-blue-500 shrink-0"
          >
            <rect
              x="3"
              y="3"
              width="18"
              height="18"
              rx="4"
              stroke="currentColor"
              strokeWidth="1.75"
            />
            <path
              d="M8 8.5H16M8 12H13.5M8 15.5H11.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-bold text-base tracking-tight">
            Echo
          </span>
        </NavLink>
      </div>

      <nav
        aria-label="Primary navigation"
        className="px-3 py-4 space-y-1 shrink-0"
      >
        {PRIMARY_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                isActive
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
              }`
            }
          >
            {renderNavIcon(item.iconName)}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="mt-2 px-3 pt-4 border-t border-slate-200 dark:border-slate-800 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between px-3 mb-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Workspaces
          </span>
          <button
            type="button"
            onClick={() => {
              onOpenCreateWorkspace();
              onNavigate?.();
            }}
            aria-label="Create new workspace"
            title="Create new workspace"
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <ul className="space-y-0.5">
          {workspaces.map((workspace) => {
            const isSelected = workspace.id === activeWorkspaceId;
            return (
              <li key={workspace.id}>
                <button
                  type="button"
                  onClick={() => handleSelectWorkspace(workspace.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-sm transition-colors duration-150 ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900 font-medium dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span className="truncate">{workspace.name}</span>
                  <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                    {workspace.documentCount}
                  </span>
                </button>
              </li>
            );
          })}
          {workspaces.length === 0 && (
            <li className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
              No workspaces yet
            </li>
          )}
        </ul>
      </div>

      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
            {user.displayName}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          title="Sign out"
          aria-label="Sign out"
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
