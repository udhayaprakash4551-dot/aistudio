import { MessageSquarePlus, Trash2 } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { StatusIndicator } from '@/src/components/common/StatusIndicator';
import type { ChatSession, Document } from '@/src/types';

interface ChatSessionSidebarProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  workspaceDocuments: Document[];
  selectedDocumentIds: string[];
  onSelectSession: (sessionId: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (sessionId: string) => void;
  onToggleDocument: (documentId: string) => void;
  onSetSelectedDocuments?: (documentIds: string[]) => void;
}

export function ChatSessionSidebar({
  sessions,
  activeSessionId,
  workspaceDocuments,
  selectedDocumentIds,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  onToggleDocument,
  onSetSelectedDocuments,
}: ChatSessionSidebarProps) {
  const processedDocIds = workspaceDocuments
    .filter((doc) => doc.status === 'processed')
    .map((doc) => doc.id);

  return (
    <aside className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col divide-y divide-slate-200 dark:divide-slate-800">
      <div className="p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Sessions
          </h2>
          <Button
            variant="secondary"
            size="sm"
            icon={<MessageSquarePlus className="w-3.5 h-3.5" />}
            onClick={onCreateSession}
          >
            New session
          </Button>
        </div>

        <ul className="space-y-1">
          {sessions.map((session) => {
            const active = session.id === activeSessionId;
            return (
              <li key={session.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectSession(session.id)}
                  className={`flex-1 min-w-0 text-left px-3 py-2 rounded-lg text-sm truncate transition-colors ${
                    active
                      ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {session.title}
                </button>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteSession(session.id)}
                    aria-label={`Delete session ${session.title}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="p-4">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Workspace sources
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {selectedDocumentIds.length}/{workspaceDocuments.length}
          </span>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-2.5 leading-relaxed">
          Select one or more processed documents to ground AI chat and analysis.
        </p>

        {onSetSelectedDocuments && workspaceDocuments.length > 0 && (
          <div className="flex items-center gap-3 mb-2.5 text-xs">
            <button
              type="button"
              onClick={() => onSetSelectedDocuments(processedDocIds.slice(0, 10))}
              disabled={processedDocIds.length === 0}
              className="text-blue-600 hover:text-blue-700 dark:text-blue-400 font-medium disabled:opacity-40"
            >
              Select processed ({processedDocIds.length})
            </button>
            {selectedDocumentIds.length > 0 && (
              <button
                type="button"
                onClick={() => onSetSelectedDocuments([])}
                className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {workspaceDocuments.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
            No documents uploaded to this workspace yet.
          </p>
        ) : (
          <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {workspaceDocuments.map((doc) => {
              const checked = selectedDocumentIds.includes(doc.id);
              const isProcessed = doc.status === 'processed';
              return (
                <li key={doc.id}>
                  <label
                    className={`flex items-start gap-2.5 p-2 rounded-lg transition-colors ${
                      isProcessed
                        ? 'hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer'
                        : 'opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!isProcessed}
                      onChange={() => onToggleDocument(doc.id)}
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {doc.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <StatusIndicator
                          status={doc.status}
                          showTooltip={false}
                        />
                        {doc.wordCount !== null && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            {doc.wordCount.toLocaleString()}w
                          </span>
                        )}
                      </div>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
