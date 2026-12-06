import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  Eraser,
  HelpCircle,
  ListTree,
  Loader2,
  Send,
  Sparkles,
  Tags,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import type { InvokeOperationOptions } from '@/src/hooks/useChatSessions';
import type {
  AICapabilityOperation,
  AIServiceStatus,
  ChatSession,
  NotesFormatOption,
  SummaryLengthOption,
} from '@/src/types';
import { formatDateTime } from '@/src/utils/formatters';
import { StructuredAIOutput } from './StructuredAIOutput';

interface AssistantPlaceholderViewProps {
  session: ChatSession | null;
  aiStatus: AIServiceStatus | null;
  statusLoading: boolean;
  statusError: string | null;
  isSubmitting: boolean;
  activeOperationLabel: string | null;
  onInvokeOperation: (
    operation: AICapabilityOperation,
    promptText: string,
    options?: InvokeOperationOptions
  ) => Promise<void>;
  onClearMessages: () => void;
}

const OPERATION_ACTIONS: Array<{
  operation: AICapabilityOperation;
  label: string;
  description: string;
  defaultPrompt: string;
}> = [
  {
    operation: 'summarizeDocument',
    label: 'Summarize & chapters',
    description: 'Overview, key points, and chapter-wise summaries',
    defaultPrompt:
      'Summarize the selected documents with key points and chapter-wise summaries.',
  },
  {
    operation: 'extractTopics',
    label: 'Extract topics',
    description: 'Main themes, keywords, and priority insights',
    defaultPrompt:
      'Extract the important topics, keywords, and key points from the selected documents.',
  },
  {
    operation: 'generateStructuredNotes',
    label: 'Structured notes',
    description: 'Organized sections, takeaways, and definitions',
    defaultPrompt:
      'Generate structured study notes from the selected documents.',
  },
  {
    operation: 'extractDefinitions',
    label: 'Key definitions',
    description: 'Extract domain terminology and exact context',
    defaultPrompt:
      'Extract important definitions and core terms from the selected documents.',
  },
  {
    operation: 'generateQuiz',
    label: 'Comprehension quiz',
    description: 'Source-grounded questions with explanations',
    defaultPrompt:
      'Generate comprehension quiz questions from the selected documents.',
  },
];

function renderOperationIcon(operation: AICapabilityOperation) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  switch (operation) {
    case 'summarizeDocument':
      return <BookOpen className={cls} aria-hidden="true" />;
    case 'extractTopics':
      return <Tags className={cls} aria-hidden="true" />;
    case 'generateStructuredNotes':
      return <ListTree className={cls} aria-hidden="true" />;
    case 'extractDefinitions':
      return <BookMarked className={cls} aria-hidden="true" />;
    case 'generateQuiz':
      return <HelpCircle className={cls} aria-hidden="true" />;
    default:
      return <Sparkles className={cls} aria-hidden="true" />;
  }
}

export function AssistantPlaceholderView({
  session,
  aiStatus,
  statusLoading,
  statusError,
  isSubmitting,
  activeOperationLabel,
  onInvokeOperation,
  onClearMessages,
}: AssistantPlaceholderViewProps) {
  const [prompt, setPrompt] = useState('');
  const [summaryLength, setSummaryLength] =
    useState<SummaryLengthOption>('standard');
  const [notesFormat, setNotesFormat] = useState<NotesFormatOption>('outline');
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const previousSessionIdRef = useRef<string | null>(session?.id ?? null);
  const previousMessageCountRef = useRef<number>(session?.messages.length ?? 0);

  const selectedCount = session?.documentIds.length ?? 0;

  useEffect(() => {
    const currentSessionId = session?.id ?? null;
    const currentMessageCount = session?.messages.length ?? 0;

    const isSameSession = previousSessionIdRef.current === currentSessionId;
    const hasNewMessageAppended =
      isSameSession &&
      currentMessageCount > 0 &&
      (currentMessageCount > previousMessageCountRef.current || isSubmitting);

    previousSessionIdRef.current = currentSessionId;
    previousMessageCountRef.current = currentMessageCount;

    if (hasNewMessageAppended && messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [session?.id, session?.messages.length, isSubmitting]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isSubmitting) {
      return;
    }
    setPrompt('');
    await onInvokeOperation('answerQuestion', trimmed);
  };

  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-h-[600px]">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {session?.title ?? 'AI Assistant'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {session
              ? `${selectedCount} source${selectedCount === 1 ? '' : 's'} selected`
              : 'No session'}
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {statusLoading
              ? 'Checking Gemini service...'
              : statusError
                ? statusError
                : aiStatus
                  ? aiStatus.apiKeyConfigured
                    ? `${aiStatus.ragPipelineImplemented ? 'Gemini RAG active' : 'Gemini active'} · ${aiStatus.defaultModel}`
                    : 'AI service currently unavailable'
                  : 'Gemini service ready'}
          </span>

          {session && session.messages.length > 0 && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClearMessages}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50"
            >
              <Eraser className="w-3 h-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <div
        ref={messagesContainerRef}
        className="flex-1 p-5 sm:p-6 overflow-y-auto space-y-5 max-h-[680px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span>Summary depth:</span>
              <select
                value={summaryLength}
                onChange={(e) =>
                  setSummaryLength(e.target.value as SummaryLengthOption)
                }
                disabled={isSubmitting}
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="brief">Brief</option>
                <option value="standard">Standard</option>
                <option value="detailed">Detailed</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span>Notes style:</span>
              <select
                value={notesFormat}
                onChange={(e) =>
                  setNotesFormat(e.target.value as NotesFormatOption)
                }
                disabled={isSubmitting}
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="outline">Outline</option>
                <option value="study_guide">Study guide</option>
                <option value="executive_brief">Executive brief</option>
              </select>
            </label>
          </div>

          {selectedCount === 0 && (
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              Select at least one processed document in Workspace sources
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {OPERATION_ACTIONS.map((action) => (
            <button
              key={action.operation}
              type="button"
              disabled={isSubmitting || !session || selectedCount === 0}
              onClick={() =>
                void onInvokeOperation(action.operation, action.defaultPrompt, {
                  summaryLength,
                  notesFormat,
                })
              }
              className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                {renderOperationIcon(action.operation)}
                <span>{action.label}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {action.description}
              </p>
            </button>
          ))}
        </div>

        {session && session.messages.length === 0 && !isSubmitting && (
          <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-5 py-8 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Ask a question or run a structured analysis on your selected documents
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Answers are grounded strictly in the extracted content of your
              selected files. If the documents do not contain an answer, Echo
              will state that clearly instead of guessing.
            </p>
          </div>
        )}

        {session && session.messages.length > 0 && (
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            {session.messages.map((message) => {
              const isUser = message.role === 'user';
              const isError = message.status === 'error';

              return (
                <div
                  key={message.id}
                  className={`rounded-lg px-4 py-3.5 text-sm ${
                    isUser
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-slate-900 dark:text-slate-100 ml-8'
                      : isError
                        ? 'bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300 mr-4'
                        : 'bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 mr-4'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <span className="font-medium flex items-center gap-1.5">
                      {isError && (
                        <AlertCircle
                          className="w-3.5 h-3.5 text-red-600 dark:text-red-400"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {isUser
                          ? 'You'
                          : isError
                            ? 'AI Request Error'
                            : 'Echo'}
                      </span>
                      {message.model && !isUser && !isError && (
                        <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                          · {message.model}
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums">
                      {formatDateTime(message.createdAt)}
                    </span>
                  </div>

                  {message.structuredResult ? (
                    <StructuredAIOutput
                      result={message.structuredResult}
                      sources={message.sources}
                      contextMetadata={message.contextMetadata}
                    />
                  ) : (
                    <p className="leading-relaxed whitespace-pre-wrap">
                      {message.content}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {isSubmitting && (
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 px-4 py-3.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 mr-4">
            <Loader2
              className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400 shrink-0"
              aria-hidden="true"
            />
            <span>{activeOperationLabel ?? 'Generating grounded response...'}</span>
          </div>
        )}

      </div>

      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3"
      >
        <input
          type="text"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          disabled={isSubmitting || !session || selectedCount === 0}
          placeholder={
            selectedCount === 0
              ? 'Select one or more processed documents on the left to ask questions...'
              : 'Ask a question grounded in your selected documents...'
          }
          aria-label="Ask a question about selected documents"
          className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 disabled:opacity-60"
        />
        <Button
          type="submit"
          variant="primary"
          disabled={
            isSubmitting || !prompt.trim() || !session || selectedCount === 0
          }
          icon={
            isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )
          }
        >
          {isSubmitting ? 'Thinking...' : 'Ask'}
        </Button>
      </form>
    </div>
  );
}
