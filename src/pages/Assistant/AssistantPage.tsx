import { useNavigate } from 'react-router-dom';
import { FolderPlus } from 'lucide-react';
import { AssistantPlaceholderView } from '@/src/components/chat/AssistantPlaceholderView';
import { ChatSessionSidebar } from '@/src/components/chat/ChatSessionSidebar';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { useChatSessions } from '@/src/hooks/useChatSessions';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';

export function AssistantPage() {
  const navigate = useNavigate();
  const {
    workspaces,
    activeWorkspaceId,
    activeWorkspace,
    workspaceDocuments,
    setActiveWorkspaceId,
  } = useWorkspaces();

  const {
    aiStatus,
    statusLoading,
    statusError,
    workspaceSessions,
    activeSession,
    activeSessionId,
    setActiveSessionId,
    createSession,
    deleteSession,
    clearSessionMessages,
    toggleDocumentInSession,
    setSessionDocuments,
    invokeOperation,
    isSubmitting,
    activeOperationLabel,
  } = useChatSessions(activeWorkspaceId, workspaceDocuments);

  if (!activeWorkspace) {
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <EmptyState
          icon={<FolderPlus className="w-5 h-5" />}
          title="Select or create a workspace first"
          description="AI Assistant sessions are scoped to a workspace so you can select which uploaded documents ground answers and analysis."
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/workspaces')}
            >
              Go to workspaces
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            AI Assistant
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Ask grounded questions across single or multiple uploaded documents,
            or generate structured summaries, topics, study notes, definitions,
            and comprehension quizzes powered by Gemini.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label
            htmlFor="assistant-workspace-select"
            className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
          >
            Workspace
          </label>
          <select
            id="assistant-workspace-select"
            value={activeWorkspace.id}
            onChange={(event) => setActiveWorkspaceId(event.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.documentCount})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4">
          <ChatSessionSidebar
            sessions={workspaceSessions}
            activeSessionId={activeSessionId}
            workspaceDocuments={workspaceDocuments}
            selectedDocumentIds={activeSession?.documentIds ?? []}
            onSelectSession={setActiveSessionId}
            onCreateSession={() => createSession()}
            onDeleteSession={deleteSession}
            onToggleDocument={toggleDocumentInSession}
            onSetSelectedDocuments={setSessionDocuments}
          />
        </div>

        <div className="lg:col-span-8">
          <AssistantPlaceholderView
            workspaceName={activeWorkspace.name}
            session={activeSession}
            aiStatus={aiStatus}
            statusLoading={statusLoading}
            statusError={statusError}
            isSubmitting={isSubmitting}
            activeOperationLabel={activeOperationLabel}
            onInvokeOperation={invokeOperation}
            onClearMessages={clearSessionMessages}
          />
        </div>
      </div>
    </div>
  );
}
