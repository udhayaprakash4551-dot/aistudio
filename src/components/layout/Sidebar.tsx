import { useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Network,
  Plus,
  Presentation,
  Radar,
  Settings,
} from 'lucide-react';
import { EchoBrand } from '@/src/components/common/EchoBrand';
import { PRIMARY_NAV_ITEMS, type NavRouteItem } from '@/src/constants/navigation';
import { useAppContext } from '@/src/contexts/AppContext';
import { useDocuments } from '@/src/hooks/useDocuments';
import type { Document as KnowledgeDocument } from '@/src/types/document';

interface SidebarProps {
  onNavigate?: () => void;
  onOpenCreateWorkspace?: () => void;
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

function getDocumentFileMeta(doc: KnowledgeDocument): {
  badge: string;
  badgeClass: string;
  Icon: typeof FileText;
} {
  const ext = (doc.extension || '').toLowerCase().replace('.', '');
  switch (ext) {
    case 'pdf':
      return {
        badge: 'PDF',
        badgeClass:
          'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-200/80 dark:border-red-900/50',
        Icon: FileText,
      };
    case 'docx':
    case 'doc':
      return {
        badge: 'DOCX',
        badgeClass:
          'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border-blue-200/80 dark:border-blue-900/50',
        Icon: FileText,
      };
    case 'xlsx':
    case 'xls':
      return {
        badge: 'XLSX',
        badgeClass:
          'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-900/50',
        Icon: FileSpreadsheet,
      };
    case 'csv':
      return {
        badge: 'CSV',
        badgeClass:
          'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-900/50',
        Icon: FileSpreadsheet,
      };
    case 'pptx':
    case 'ppt':
      return {
        badge: 'PPTX',
        badgeClass:
          'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-900/50',
        Icon: Presentation,
      };
    case 'txt':
    case 'md':
      return {
        badge: 'TXT',
        badgeClass:
          'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
        Icon: FileCode2,
      };
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'webp':
      return {
        badge: ext.toUpperCase(),
        badgeClass:
          'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 border-purple-200/80 dark:border-purple-900/50',
        Icon: FileImage,
      };
    default:
      return {
        badge: (ext || 'FILE').toUpperCase().slice(0, 4),
        badgeClass:
          'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
        Icon: FileText,
      };
  }
}

function formatHistoryDistinguisher(uploadedAt: string, id: string): string {
  const parsed = new Date(uploadedAt);
  if (Number.isNaN(parsed.getTime())) {
    return `#${id.slice(-4)}`;
  }
  const datePart = parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  const timePart = parsed.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart}, ${timePart}`;
}

export function Sidebar({ onNavigate }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAppContext();
  const { documents } = useDocuments();

  // Build deduplicated, most-recent-first document history with duplicate filename detection
  const historyEntries = useMemo(() => {
    const seenIds = new Set<string>();
    const uniqueDocs: KnowledgeDocument[] = [];

    const sorted = [...documents].sort((a, b) => {
      const timeA = new Date(a.uploadedAt).getTime() || 0;
      const timeB = new Date(b.uploadedAt).getTime() || 0;
      return timeB - timeA;
    });

    for (const doc of sorted) {
      if (!doc?.id || seenIds.has(doc.id)) {
        continue;
      }
      seenIds.add(doc.id);
      uniqueDocs.push(doc);
    }

    const nameCounts = new Map<string, number>();
    for (const doc of uniqueDocs) {
      const rawTitle = (doc.originalFileName || doc.name || 'Untitled').trim();
      const key = rawTitle.toLowerCase();
      nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
    }

    const labelOccurrences = new Map<string, number>();

    return uniqueDocs.map((doc) => {
      const baseTitle = (doc.originalFileName || doc.name || 'Untitled').trim();
      const isDuplicateName = (nameCounts.get(baseTitle.toLowerCase()) ?? 0) > 1;
      let distinguisher: string | null = null;

      if (isDuplicateName) {
        const candidate = formatHistoryDistinguisher(doc.uploadedAt, doc.id);
        const comboKey = `${baseTitle.toLowerCase()}::${candidate}`;
        const seenComboCount = (labelOccurrences.get(comboKey) ?? 0) + 1;
        labelOccurrences.set(comboKey, seenComboCount);
        distinguisher =
          seenComboCount > 1
            ? `${candidate} · #${doc.id.slice(-4)}`
            : candidate;
      }

      return {
        doc,
        title: baseTitle,
        distinguisher,
        meta: getDocumentFileMeta(doc),
      };
    });
  }, [documents]);

  const handleSelectHistoryDocument = (documentId: string) => {
    navigate(`/documents/${documentId}`);
    onNavigate?.();
  };

  const handleOpenUploadFlow = () => {
    navigate(`/documents?focus=upload&t=${Date.now()}`);
    onNavigate?.();
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
      {/* Top of expanded sidebar: normal text "Echo" WITHOUT logo */}
      <div className="h-14 px-5 flex items-center border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <NavLink
          to="/"
          onClick={onNavigate}
          className="inline-flex items-center transition-opacity duration-200 hover:opacity-90"
        >
          <EchoBrand variant="textOnly" />
        </NavLink>
      </div>

      <nav
        aria-label="Primary navigation"
        className="px-3 py-3.5 space-y-1 shrink-0"
      >
        {PRIMARY_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ease-in-out whitespace-nowrap ${
                isActive
                  ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 hover:translate-x-0.5 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
              }`
            }
          >
            {renderNavIcon(item.iconName)}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="mt-1 px-3 pt-4 border-t border-slate-200 dark:border-slate-800 flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between px-3 mb-2 shrink-0">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            History
          </span>
          <button
            type="button"
            onClick={handleOpenUploadFlow}
            aria-label="Upload new document"
            title="Upload new document"
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-all duration-200 ease-in-out cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <ul
          aria-label="Uploaded document history"
          className="space-y-1 overflow-y-auto flex-1 pr-0.5 pb-3"
        >
          {historyEntries.map(({ doc, title, distinguisher, meta }) => {
            const isSelected = location.pathname === `/documents/${doc.id}`;
            const FileIcon = meta.Icon;

            return (
              <li key={doc.id}>
                <button
                  type="button"
                  onClick={() => handleSelectHistoryDocument(doc.id)}
                  title={
                    distinguisher ? `${title} (${distinguisher})` : title
                  }
                  className={`group w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-all duration-200 ease-in-out cursor-pointer ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900 font-medium dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-md border text-[10px] font-mono font-semibold shrink-0 ${meta.badgeClass}`}
                  >
                    <FileIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-[13px] leading-snug">
                        {title}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-tight text-slate-400 dark:text-slate-500 shrink-0">
                        {meta.badge}
                      </span>
                    </div>
                    {distinguisher && (
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5 font-mono">
                        {distinguisher}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
          {historyEntries.length === 0 && (
            <li className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
              No uploaded documents yet. Click + to upload a file.
            </li>
          )}
        </ul>
      </div>

      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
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
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-all duration-200 ease-in-out shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
