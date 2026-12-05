import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiClientError } from '@/src/services/api/httpClient';
import { geminiClientService } from '@/src/services/gemini/geminiClientService';
import type {
  AICapabilityOperation,
  AIServiceStatus,
  ChatMessage,
  ChatSession,
  ConversationTurn,
  Document,
  NotesFormatOption,
  StructuredAIResult,
  SummaryLengthOption,
} from '@/src/types';
import { createClientId } from '@/src/utils/formatters';

export interface InvokeOperationOptions {
  summaryLength?: SummaryLengthOption;
  notesFormat?: NotesFormatOption;
}

export function useChatSessions(
  workspaceId: string | null,
  workspaceDocuments: Document[] = []
) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AIServiceStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeOperationLabel, setActiveOperationLabel] = useState<string | null>(
    null
  );

  const processedDocIds = useMemo(
    () =>
      workspaceDocuments
        .filter((doc) => doc.status === 'processed')
        .map((doc) => doc.id),
    [workspaceDocuments]
  );

  useEffect(() => {
    let cancelled = false;
    setStatusLoading(true);
    geminiClientService
      .getCapabilitiesStatus()
      .then((status) => {
        if (!cancelled) {
          setAiStatus(status);
          setStatusError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setStatusError(
            error instanceof ApiClientError
              ? error.message
              : 'Unable to check AI service capabilities.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setStatusLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const workspaceSessions = useMemo(
    () =>
      workspaceId
        ? sessions.filter((session) => session.workspaceId === workspaceId)
        : sessions,
    [sessions, workspaceId]
  );

  useEffect(() => {
    if (!workspaceId) {
      return;
    }
    const existing = sessions.filter((s) => s.workspaceId === workspaceId);
    if (existing.length === 0) {
      const now = new Date().toISOString();
      const initial: ChatSession = {
        id: createClientId('session'),
        workspaceId,
        title: 'New research session',
        documentIds: processedDocIds.slice(0, 10),
        messages: [],
        createdAt: now,
        updatedAt: now,
      };
      setSessions((prev) => [initial, ...prev]);
      setActiveSessionId(initial.id);
    } else if (!existing.some((s) => s.id === activeSessionId)) {
      setActiveSessionId(existing[0].id);
    }
  }, [workspaceId, sessions, activeSessionId, processedDocIds]);

  // Keep valid document selections in sync when documents are deleted or newly processed on an empty fresh session
  useEffect(() => {
    if (!activeSessionId || workspaceDocuments.length === 0) {
      return;
    }
    const validWorkspaceIds = new Set(workspaceDocuments.map((d) => d.id));
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== activeSessionId) {
          return session;
        }
        const cleaned = session.documentIds.filter((id) =>
          validWorkspaceIds.has(id)
        );
        if (
          cleaned.length === 0 &&
          session.messages.length === 0 &&
          processedDocIds.length > 0
        ) {
          return {
            ...session,
            documentIds: processedDocIds.slice(0, 10),
          };
        }
        if (cleaned.length !== session.documentIds.length) {
          return { ...session, documentIds: cleaned };
        }
        return session;
      })
    );
  }, [activeSessionId, processedDocIds, workspaceDocuments]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const createSession = useCallback(
    (title?: string) => {
      if (!workspaceId) {
        return;
      }
      const now = new Date().toISOString();
      const next: ChatSession = {
        id: createClientId('session'),
        workspaceId,
        title: title?.trim() || `Session ${workspaceSessions.length + 1}`,
        documentIds: processedDocIds.slice(0, 10),
        messages: [],
        createdAt: now,
        updatedAt: now,
      };
      setSessions((prev) => [next, ...prev]);
      setActiveSessionId(next.id);
    },
    [processedDocIds, workspaceId, workspaceSessions.length]
  );

  const deleteSession = useCallback(
    (sessionId: string) => {
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== sessionId);
        if (activeSessionId === sessionId) {
          const nextInWorkspace = remaining.find(
            (s) => s.workspaceId === workspaceId
          );
          setActiveSessionId(nextInWorkspace?.id ?? null);
        }
        return remaining;
      });
    },
    [activeSessionId, workspaceId]
  );

  const clearSessionMessages = useCallback(() => {
    if (!activeSessionId) {
      return;
    }
    setSessions((prev) =>
      prev.map((session) =>
        session.id === activeSessionId
          ? {
              ...session,
              messages: [],
              updatedAt: new Date().toISOString(),
            }
          : session
      )
    );
  }, [activeSessionId]);

  const toggleDocumentInSession = useCallback(
    (documentId: string) => {
      if (!activeSessionId) {
        return;
      }
      setSessions((prev) =>
        prev.map((session) => {
          if (session.id !== activeSessionId) {
            return session;
          }
          const exists = session.documentIds.includes(documentId);
          return {
            ...session,
            documentIds: exists
              ? session.documentIds.filter((id) => id !== documentId)
              : [...session.documentIds, documentId],
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    [activeSessionId]
  );

  const setSessionDocuments = useCallback(
    (documentIds: string[]) => {
      if (!activeSessionId) {
        return;
      }
      setSessions((prev) =>
        prev.map((session) =>
          session.id === activeSessionId
            ? {
                ...session,
                documentIds,
                updatedAt: new Date().toISOString(),
              }
            : session
        )
      );
    },
    [activeSessionId]
  );

  const invokeOperation = useCallback(
    async (
      operation: AICapabilityOperation,
      promptText: string,
      options?: InvokeOperationOptions
    ) => {
      if (!activeSession || !workspaceId || !promptText.trim()) {
        return;
      }

      const targetSessionId = activeSession.id;
      const selectedIds = activeSession.documentIds;
      const now = new Date().toISOString();

      // Build prior conversation history for multi-turn Q&A context
      const conversationHistory: ConversationTurn[] = activeSession.messages
        .filter(
          (msg) =>
            (msg.role === 'user' || msg.role === 'assistant') &&
            msg.status !== 'error' &&
            msg.content.trim().length > 0
        )
        .slice(-10)
        .map((msg) => ({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.content,
        }));

      const userMessage: ChatMessage = {
        id: createClientId('msg'),
        sessionId: targetSessionId,
        role: 'user',
        content: promptText.trim(),
        createdAt: now,
        sources: [],
        status: 'sent',
        operation,
      };

      setSessions((prev) =>
        prev.map((session) =>
          session.id === targetSessionId
            ? {
                ...session,
                title:
                  session.messages.length === 0
                    ? promptText.trim().slice(0, 44)
                    : session.title,
                messages: [...session.messages, userMessage],
                updatedAt: now,
              }
            : session
        )
      );

      const operationLabels: Record<AICapabilityOperation, string> = {
        summarizeDocument: 'Generating summary & chapter breakdowns...',
        extractTopics: 'Extracting key topics & takeaways...',
        generateStructuredNotes: 'Building structured study notes...',
        extractDefinitions: 'Extracting key definitions & terminology...',
        generateQuiz: 'Creating grounded comprehension quiz...',
        answerQuestion: 'Searching document vectors & generating grounded answer...',
      };

      setIsSubmitting(true);
      setActiveOperationLabel(operationLabels[operation]);

      try {
        let structuredResult: StructuredAIResult;
        let responseId = createClientId('msg');
        let responseContent = '';
        let responseModel = aiStatus?.defaultModel ?? 'gemini-4-hydrogen';
        let responseSources: ChatMessage['sources'] = [];
        let responseContextMeta: ChatMessage['contextMetadata'];
        let responseTimestamp = new Date().toISOString();

        if (operation === 'summarizeDocument') {
          const res = await geminiClientService.requestSummary(
            selectedIds,
            options?.summaryLength ?? 'standard'
          );
          if (!res.data) {
            throw new Error('Summary response payload was empty.');
          }
          responseId = res.id;
          responseContent = res.content;
          responseModel = res.model;
          responseSources = res.sources ?? [];
          responseContextMeta = res.contextMetadata;
          responseTimestamp = res.generatedAt;
          structuredResult = { operation: 'summarizeDocument', data: res.data };
        } else if (operation === 'extractTopics') {
          const res = await geminiClientService.requestTopics(selectedIds, 8);
          if (!res.data) {
            throw new Error('Topic extraction payload was empty.');
          }
          responseId = res.id;
          responseContent = res.content;
          responseModel = res.model;
          responseSources = res.sources ?? [];
          responseContextMeta = res.contextMetadata;
          responseTimestamp = res.generatedAt;
          structuredResult = { operation: 'extractTopics', data: res.data };
        } else if (operation === 'generateStructuredNotes') {
          const res = await geminiClientService.requestStructuredNotes(
            selectedIds,
            options?.notesFormat ?? 'outline'
          );
          if (!res.data) {
            throw new Error('Structured notes payload was empty.');
          }
          responseId = res.id;
          responseContent = res.content;
          responseModel = res.model;
          responseSources = res.sources ?? [];
          responseContextMeta = res.contextMetadata;
          responseTimestamp = res.generatedAt;
          structuredResult = {
            operation: 'generateStructuredNotes',
            data: res.data,
          };
        } else if (operation === 'extractDefinitions') {
          const res = await geminiClientService.requestDefinitions(
            selectedIds,
            12
          );
          if (!res.data) {
            throw new Error('Definitions response payload was empty.');
          }
          responseId = res.id;
          responseContent = res.content;
          responseModel = res.model;
          responseSources = res.sources ?? [];
          responseContextMeta = res.contextMetadata;
          responseTimestamp = res.generatedAt;
          structuredResult = { operation: 'extractDefinitions', data: res.data };
        } else if (operation === 'generateQuiz') {
          const res = await geminiClientService.requestQuiz(selectedIds, 5);
          if (!res.data) {
            throw new Error('Quiz response payload was empty.');
          }
          responseId = res.id;
          responseContent = res.content;
          responseModel = res.model;
          responseSources = res.sources ?? [];
          responseContextMeta = res.contextMetadata;
          responseTimestamp = res.generatedAt;
          structuredResult = { operation: 'generateQuiz', data: res.data };
        } else {
          const res = await geminiClientService.requestAnswer(
            workspaceId,
            promptText.trim(),
            selectedIds,
            conversationHistory
          );
          if (!res.data) {
            throw new Error('Answer payload was empty.');
          }
          responseId = res.id;
          responseContent = res.data.answer;
          responseModel = res.model;
          responseSources = res.sources ?? [];
          responseContextMeta = res.contextMetadata;
          responseTimestamp = res.generatedAt;
          structuredResult = { operation: 'answerQuestion', data: res.data };
        }

        const assistantMessage: ChatMessage = {
          id: responseId,
          sessionId: targetSessionId,
          role: 'assistant',
          content: responseContent,
          createdAt: responseTimestamp,
          sources: responseSources,
          status: 'completed',
          operation,
          model: responseModel,
          structuredResult,
          contextMetadata: responseContextMeta,
        };

        setSessions((prev) =>
          prev.map((session) =>
            session.id === targetSessionId
              ? {
                  ...session,
                  messages: [...session.messages, assistantMessage],
                  updatedAt: responseTimestamp,
                }
              : session
          )
        );
      } catch (error) {
        const noticeText =
          error instanceof ApiClientError
            ? error.message
            : error instanceof Error
              ? error.message
              : 'Unable to contact the server-side Gemini service.';

        const errorMessage: ChatMessage = {
          id: createClientId('msg'),
          sessionId: targetSessionId,
          role: 'system',
          content: noticeText,
          createdAt: new Date().toISOString(),
          sources: [],
          status: 'error',
          operation,
        };

        setSessions((prev) =>
          prev.map((session) =>
            session.id === targetSessionId
              ? {
                  ...session,
                  messages: [...session.messages, errorMessage],
                  updatedAt: new Date().toISOString(),
                }
              : session
          )
        );
      } finally {
        setIsSubmitting(false);
        setActiveOperationLabel(null);
      }
    },
    [activeSession, aiStatus?.defaultModel, workspaceId]
  );

  return {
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
  };
}
