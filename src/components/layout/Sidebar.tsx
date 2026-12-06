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
          'text-rose-700 dark:text-rose-300 bg-rose-500/15 border-rose-400/35',
        Icon: FileText,
      };
    case 'docx':
    case 'doc':
      return {
        badge: 'DOCX',
        badgeClass:
          'text-[#4B2E83] dark:text-[#087CF0] bg-[#9671F6]/20 dark:bg-[#087CF0]/15 border-[#9671F6]/45 dark:border-[#087CF0]/35',
        Icon: FileText,
      };
    case 'xlsx':
    case 'xls':
      return {
        badge: 'XLSX',
        badgeClass:
          'text-emerald-700 dark:text-[#00C99A] bg-emerald-500/15 dark:bg-[#00C99A]/15 border-emerald-500/35 dark:border-[#00C99A]/35',
        Icon: FileSpreadsheet,
      };
    case 'csv':
      return {
        badge: 'CSV',
        badgeClass:
          'text-emerald-700 dark:text-[#00C99A] bg-emerald-500/15 dark:bg-[#00C99A]/15 border-emerald-500/35 dark:border-[#00C99A]/35',
        Icon: FileSpreadsheet,
      };
    case 'pptx':
    case 'ppt':
      return {
        badge: 'PPTX',
        badgeClass:
          'text-amber-700 dark:text-[#F5C477] bg-amber-500/15 dark:bg-[#F5C477]/15 border-amber-500/35 dark:border-[#F5C477]/35',
        Icon: Presentation,
      };
    case 'txt':
    case 'md':
      return {
        badge: 'TXT',
        badgeClass:
          'text-[#4B2E83] dark:text-[#A5ACCC] bg-[#9671F6]/18 dark:bg-[#4936D9]/20 border-[#9671F6]/40 dark:border-[#923CFF]/30',
        Icon: FileCode2,
      };
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'webp':
      return {
        badge: ext.toUpperCase(),
        badgeClass:
          'text-[#4B2E83] dark:text-[#E89BFF] bg-[#9671F6]/22 dark:bg-[#923CFF]/20 border-[#9671F6]/45 dark:border-[#923CFF]/35',
        Icon: FileImage,
      };
    default:
      return {
        badge: (ext || 'FILE').toUpperCase().slice(0, 4),
        badgeClass:
          'text-[#4B2E83] dark:text-[#A5ACCC] bg-[#9671F6]/18 dark:bg-[#4936D9]/20 border-[#9671F6]/40 dark:border-[#923CFF]/30',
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
    <div className="relative flex flex-col h-full border-r border-[#9671F6]/35 dark:border-[#923CFF]/28 select-none overflow-hidden text-[#4B2E83] dark:text-[#F3F4FF] bg-gradient-to-b from-[#F5F2FF] via-[#EDE6FF]/95 to-[#F5F2FF] dark:from-[#0B1030] dark:via-[#070A20] dark:to-[#050716]">
      {/* Top of expanded sidebar: normal text "Echo" WITHOUT logo */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#9671F6]/30 dark:border-[#923CFF]/22 shrink-0">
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
        className="px-3 py-3.5 space-y-1.5 shrink-0"
      >
        {PRIMARY_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ease-in-out whitespace-nowrap ${
                isActive
                  ? 'echo-btn-primary text-white dark:text-[#F3F4FF]'
                  : 'text-[#4B2E83]/85 dark:text-[#A5ACCC] hover:text-[#4B2E83] dark:hover:text-[#F3F4FF] hover:bg-[#9671F6]/18 dark:hover:bg-[#4936D9]/22 hover:translate-x-0.5 border border-transparent hover:border-[#9671F6]/35 dark:hover:border-[#923CFF]/25'
              }`
            }
          >
            {renderNavIcon(item.iconName)}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="mt-1 px-3 pt-4 border-t border-[#9671F6]/28 dark:border-[#923CFF]/20 flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between px-3 mb-2 shrink-0">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#6E589E] dark:text-[#A5ACCC]">
            History
          </span>
          <button
            type="button"
            onClick={handleOpenUploadFlow}
            aria-label="Upload new document"
            title="Upload new document"
            className="p-1 rounded-lg text-[#4B2E83] dark:text-[#A5ACCC] hover:text-[#4B2E83] dark:hover:text-[#F3F4FF] hover:bg-[#9671F6]/20 dark:hover:bg-[#4936D9]/25 transition-all duration-200 ease-in-out cursor-pointer"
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
                  className={`group w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs transition-all duration-200 ease-in-out cursor-pointer ${
                    isSelected
                      ? 'bg-[#9671F6]/25 dark:bg-[#4936D9]/35 border border-[#4B2E83]/40 dark:border-[#923CFF]/40 text-[#4B2E83] dark:text-[#F3F4FF] font-semibold shadow-[0_4px_14px_-4px_rgba(75,46,131,0.22)] dark:shadow-[0_0_16px_-4px_rgba(146,60,255,0.4)]'
                      : 'text-[#4B2E83]/85 dark:text-[#A5ACCC] hover:text-[#4B2E83] dark:hover:text-[#F3F4FF] hover:bg-[#9671F6]/16 dark:hover:bg-[#4936D9]/18 border border-transparent'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-lg border text-[10px] font-mono font-semibold shrink-0 ${meta.badgeClass}`}
                  >
                    <FileIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-[13px] leading-snug text-[#4B2E83] dark:text-[#F3F4FF]">
                        {title}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-tight text-[#6E589E] dark:text-[#A5ACCC] shrink-0">
                        {meta.badge}
                      </span>
                    </div>
                    {distinguisher && (
                      <p className="text-[10px] text-[#6E589E] dark:text-[#A5ACCC] truncate mt-0.5 font-mono">
                        {distinguisher}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
          {historyEntries.length === 0 && (
            <li className="px-3 py-3 text-xs text-[#6E589E] dark:text-[#A5ACCC]">
              No uploaded documents yet. Click + to upload a file.
            </li>
          )}
        </ul>
      </div>

      <div className="px-4 py-3.5 border-t border-[#9671F6]/30 dark:border-[#923CFF]/22 bg-white/65 dark:bg-[#050716]/60 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#4B2E83] dark:text-[#F3F4FF] truncate">
            {user.displayName}
          </p>
          <p className="text-[11px] text-[#6E589E] dark:text-[#A5ACCC] truncate">
            {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          title="Sign out"
          aria-label="Sign out"
          className="p-1.5 rounded-lg text-[#4B2E83] dark:text-[#A5ACCC] hover:text-[#4B2E83] dark:hover:text-[#F3F4FF] hover:bg-[#9671F6]/20 dark:hover:bg-[#4936D9]/25 transition-all duration-200 ease-in-out shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
