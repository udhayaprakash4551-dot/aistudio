import { ApiClientError, apiRequest } from '@/src/services/api/httpClient';
import { authService } from '@/src/services/firebase/authService';
import { firestoreRepository } from '@/src/services/firebase/firestoreRepository';
import type {
  AIResponse,
  AIServiceStatus,
  AnswerQuestionData,
  ConversationTurn,
  ExtractDefinitionsData,
  ExtractTopicsData,
  GenerateQuizData,
  NotesFormatOption,
  SemanticSearchResponse,
  StructuredNotesData,
  SummarizeDocumentData,
  SummaryLengthOption,
} from '@/src/types';

async function loadFirestoreFallbackDocuments(documentIds: string[]) {
  const uid = authService.getCurrentUser()?.uid;
  if (!uid || documentIds.length === 0) {
    return [];
  }

  const results = await Promise.all(
    documentIds.slice(0, 10).map(async (documentId) => {
      try {
        const [docRecord, content] = await Promise.all([
          firestoreRepository.getDocument(documentId),
          firestoreRepository.getExtractedContent(uid, documentId),
        ]);
        if (!docRecord || !content) {
          return null;
        }
        return {
          documentId: docRecord.id,
          documentName: docRecord.name,
          content,
        };
      } catch {
        return null;
      }
    })
  );

  return results.filter((item): item is NonNullable<typeof item> => Boolean(item));
}

/**
 * Calls a backend AI endpoint with documentIds only; if the backend reports
 * DOCUMENT_CONTENT_UNAVAILABLE (e.g. after container disk recycle), transparently
 * retries once with the authenticated user's persisted Firestore extracted content.
 */
async function postWithFirestoreFallback<TData>(
  endpoint: string,
  body: Record<string, unknown>,
  documentIds: string[]
): Promise<AIResponse<TData>> {
  try {
    return await apiRequest<AIResponse<TData>>(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    if (
      error instanceof ApiClientError &&
      error.code === 'DOCUMENT_CONTENT_UNAVAILABLE'
    ) {
      const fallbackDocuments = await loadFirestoreFallbackDocuments(documentIds);
      if (fallbackDocuments.length > 0) {
        return apiRequest<AIResponse<TData>>(endpoint, {
          method: 'POST',
          body: JSON.stringify({ ...body, fallbackDocuments }),
        });
      }
    }
    throw error;
  }
}

/**
 * Frontend client for Knowly AI's server-side Gemini endpoints.
 * All Gemini SDK initialization and API keys remain strictly on the server.
 */
export const geminiClientService = {
  async getCapabilitiesStatus(): Promise<AIServiceStatus> {
    const data = await apiRequest<{ capabilities: AIServiceStatus }>('/ai/status');
    return data.capabilities;
  },

  async requestSummary(
    documentIds: string[],
    length: SummaryLengthOption = 'standard'
  ): Promise<AIResponse<SummarizeDocumentData>> {
    return postWithFirestoreFallback<SummarizeDocumentData>(
      '/ai/summarize',
      { documentIds, length },
      documentIds
    );
  },

  async requestAnswer(
    workspaceId: string,
    question: string,
    documentIds: string[],
    history: ConversationTurn[] = []
  ): Promise<AIResponse<AnswerQuestionData>> {
    return postWithFirestoreFallback<AnswerQuestionData>(
      '/ai/ask',
      { workspaceId, question, documentIds, history },
      documentIds
    );
  },

  async requestTopics(
    documentIds: string[],
    maxTopics = 8
  ): Promise<AIResponse<ExtractTopicsData>> {
    return postWithFirestoreFallback<ExtractTopicsData>(
      '/ai/topics',
      { documentIds, maxTopics },
      documentIds
    );
  },

  async requestStructuredNotes(
    documentIds: string[],
    format: NotesFormatOption = 'outline'
  ): Promise<AIResponse<StructuredNotesData>> {
    return postWithFirestoreFallback<StructuredNotesData>(
      '/ai/notes',
      { documentIds, format },
      documentIds
    );
  },

  async requestDefinitions(
    documentIds: string[],
    maxDefinitions = 12
  ): Promise<AIResponse<ExtractDefinitionsData>> {
    return postWithFirestoreFallback<ExtractDefinitionsData>(
      '/ai/definitions',
      { documentIds, maxDefinitions },
      documentIds
    );
  },

  async requestQuiz(
    documentIds: string[],
    questionCount = 5
  ): Promise<AIResponse<GenerateQuizData>> {
    return postWithFirestoreFallback<GenerateQuizData>(
      '/ai/quiz',
      { documentIds, questionCount },
      documentIds
    );
  },

  async semanticSearch(
    query: string,
    documentIds: string[],
    topK = 8
  ): Promise<SemanticSearchResponse> {
    try {
      return await apiRequest<SemanticSearchResponse>('/ai/search', {
        method: 'POST',
        body: JSON.stringify({ query, documentIds, topK }),
      });
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        error.code === 'DOCUMENT_CONTENT_UNAVAILABLE'
      ) {
        const fallbackDocuments = await loadFirestoreFallbackDocuments(documentIds);
        if (fallbackDocuments.length > 0) {
          return apiRequest<SemanticSearchResponse>('/ai/search', {
            method: 'POST',
            body: JSON.stringify({ query, documentIds, topK, fallbackDocuments }),
          });
        }
      }
      throw error;
    }
  },

  async reindexDocuments(
    documentIds: string[]
  ): Promise<{ reindexedCount: number }> {
    return apiRequest<{ reindexedCount: number }>('/ai/reindex', {
      method: 'POST',
      body: JSON.stringify({ documentIds }),
    });
  },
};
