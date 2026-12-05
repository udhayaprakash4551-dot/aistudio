import type { NextFunction, Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  buildGroundedContext,
  sanitizeFallbackDocuments,
} from '../services/ai/contextBuilder.ts';
import { knowledgeRepository } from '../services/documentStore.ts';
import {
  geminiService,
  type ConversationTurn,
} from '../services/geminiService.ts';
import { expandKnowledgeGraphForQuery } from '../services/knowledge/graphRetrievalService.ts';
import { ragService } from '../services/rag/ragService.ts';

function sanitizeHistory(raw: unknown): ConversationTurn[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .slice(-10)
    .filter(
      (item): item is { role?: unknown; content?: unknown } =>
        Boolean(item && typeof item === 'object')
    )
    .map((item): ConversationTurn | null => {
      const role =
        item.role === 'user' || item.role === 'assistant' ? item.role : null;
      const content =
        typeof item.content === 'string' ? item.content.trim().slice(0, 2500) : '';
      if (!role || !content) {
        return null;
      }
      return { role, content };
    })
    .filter((item): item is ConversationTurn => Boolean(item));
}

export const aiController = {
  getStatus(_req: Request, res: Response): void {
    const capabilities = geminiService.getCapabilitiesStatus();
    res.json({ capabilities });
  },

  async summarize(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const length =
        req.body?.length === 'brief' ||
        req.body?.length === 'standard' ||
        req.body?.length === 'detailed'
          ? req.body.length
          : 'standard';

      const fallbackDocuments = sanitizeFallbackDocuments(
        req.body?.fallbackDocuments
      );
      const contextBundle = buildGroundedContext({
        ownerId: user.uid,
        rawDocumentIds: req.body?.documentIds,
        mode: 'full_coverage',
        fallbackDocuments,
      });

      const result = await geminiService.summarizeDocument({
        contextBundle,
        length,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  },

  async ask(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const question =
        typeof req.body?.question === 'string'
          ? req.body.question.trim().slice(0, 2000)
          : '';
      if (!question) {
        next(new AppError('Question text is required.', 400, 'EMPTY_QUESTION'));
        return;
      }

      const workspaceId =
        typeof req.body?.workspaceId === 'string'
          ? req.body.workspaceId.trim()
          : '';
      if (!workspaceId) {
        next(new AppError('workspaceId is required.', 400, 'MISSING_WORKSPACE_ID'));
        return;
      }

      const history = sanitizeHistory(req.body?.history);
      const recentQueryContext = [
        question,
        ...history.slice(-2).map((t) => t.content),
      ].join(' ');

      const fallbackDocuments = sanitizeFallbackDocuments(
        req.body?.fallbackDocuments
      );

      const ragRetrieval = await ragService.retrieveRelevantChunks({
        ownerId: user.uid,
        rawDocumentIds: req.body?.documentIds,
        queryText: recentQueryContext,
        topK: 10,
        fallbackDocuments,
      });

      const scopedDocIds = new Set(
        ragRetrieval.contextBundle.documents.map((d) => d.documentId)
      );
      const graphExpansion = await expandKnowledgeGraphForQuery({
        ownerId: user.uid,
        question,
        allowedDocumentIds: scopedDocIds,
        ragHits: ragRetrieval.hits,
        maxHops: 3,
      }).catch(() => undefined);

      const result = await geminiService.answerQuestion({
        workspaceId,
        question,
        history,
        contextBundle: ragRetrieval.contextBundle,
        retrievalHits: ragRetrieval.hits,
        retrievalMetadata: ragRetrieval.retrievalMetadata,
        graphExpansion,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  },

  async semanticSearch(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const query =
        typeof req.body?.query === 'string'
          ? req.body.query.trim().slice(0, 1000)
          : '';
      if (!query) {
        next(new AppError('Search query text is required.', 400, 'EMPTY_QUERY'));
        return;
      }

      const topK =
        typeof req.body?.topK === 'number' && Number.isFinite(req.body.topK)
          ? Math.max(1, Math.min(20, Math.round(req.body.topK)))
          : 8;

      const fallbackDocuments = sanitizeFallbackDocuments(
        req.body?.fallbackDocuments
      );
      const ragRetrieval = await ragService.retrieveRelevantChunks({
        ownerId: user.uid,
        rawDocumentIds: req.body?.documentIds,
        queryText: query,
        topK,
        fallbackDocuments,
      });

      res.json({
        query,
        retrievalMetadata: ragRetrieval.retrievalMetadata,
        results: ragRetrieval.hits.map((hit) => ({
          chunkId: hit.chunk.chunkId,
          documentId: hit.chunk.documentId,
          documentName: hit.chunk.documentName,
          citationLabel: hit.chunk.citationLabel,
          sectionType: hit.chunk.sectionType,
          pageNumber: hit.chunk.pageNumber ?? null,
          slideNumber: hit.chunk.slideNumber ?? null,
          sheetName: hit.chunk.sheetName ?? null,
          excerpt: hit.chunk.excerpt,
          text: hit.chunk.text,
          score: hit.score,
          semanticScore: hit.semanticScore,
          lexicalBoost: hit.lexicalBoost,
        })),
      });
    } catch (error) {
      next(error);
    }
  },

  async reindexDocuments(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const rawIds = req.body?.documentIds;
      if (!Array.isArray(rawIds) || rawIds.length === 0) {
        next(
          new AppError(
            'Provide at least one documentId to re-index.',
            400,
            'NO_DOCUMENTS_SELECTED'
          )
        );
        return;
      }

      const uniqueIds = Array.from(
        new Set(
          rawIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter(Boolean)
        )
      ).slice(0, 10);

      const indexed = [];
      for (const id of uniqueIds) {
        const doc = knowledgeRepository.getDocumentById(id, user.uid);
        if (!doc || doc.status !== 'processed') {
          continue;
        }
        const content = knowledgeRepository.getExtractedContent(id, user.uid);
        if (!content || content.blocks.length === 0) {
          continue;
        }
        const result = await ragService.indexDocument({
          documentId: doc.id,
          ownerId: user.uid,
          documentName: doc.name,
          content,
          forceReindex: true,
        });
        knowledgeRepository.updateRagMetadata(doc.id, {
          ragStatus: result.chunkCount > 0 ? 'indexed' : 'failed',
          ragChunkCount: result.chunkCount,
          ragIndexedAt: result.indexedAt,
          ragEmbeddingModel: result.embeddingModel,
        });
        indexed.push(result);
      }

      res.json({
        reindexedCount: indexed.length,
        documents: indexed,
      });
    } catch (error) {
      next(error);
    }
  },

  async extractTopics(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const maxTopics =
        typeof req.body?.maxTopics === 'number' && Number.isFinite(req.body.maxTopics)
          ? req.body.maxTopics
          : 8;

      const fallbackDocuments = sanitizeFallbackDocuments(
        req.body?.fallbackDocuments
      );
      const contextBundle = buildGroundedContext({
        ownerId: user.uid,
        rawDocumentIds: req.body?.documentIds,
        mode: 'full_coverage',
        fallbackDocuments,
      });

      const result = await geminiService.extractTopics({
        contextBundle,
        maxTopics,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  },

  async generateNotes(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const format =
        req.body?.format === 'outline' ||
        req.body?.format === 'study_guide' ||
        req.body?.format === 'executive_brief'
          ? req.body.format
          : 'outline';

      const fallbackDocuments = sanitizeFallbackDocuments(
        req.body?.fallbackDocuments
      );
      const contextBundle = buildGroundedContext({
        ownerId: user.uid,
        rawDocumentIds: req.body?.documentIds,
        mode: 'full_coverage',
        fallbackDocuments,
      });

      const result = await geminiService.generateStructuredNotes({
        contextBundle,
        format,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  },

  async extractDefinitions(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const maxDefinitions =
        typeof req.body?.maxDefinitions === 'number' &&
        Number.isFinite(req.body.maxDefinitions)
          ? req.body.maxDefinitions
          : 12;

      const fallbackDocuments = sanitizeFallbackDocuments(
        req.body?.fallbackDocuments
      );
      const contextBundle = buildGroundedContext({
        ownerId: user.uid,
        rawDocumentIds: req.body?.documentIds,
        mode: 'full_coverage',
        fallbackDocuments,
      });

      const result = await geminiService.extractDefinitions({
        contextBundle,
        maxDefinitions,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  },

  async generateQuiz(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const questionCount =
        typeof req.body?.questionCount === 'number' &&
        Number.isFinite(req.body.questionCount)
          ? req.body.questionCount
          : 5;

      const fallbackDocuments = sanitizeFallbackDocuments(
        req.body?.fallbackDocuments
      );
      const contextBundle = buildGroundedContext({
        ownerId: user.uid,
        rawDocumentIds: req.body?.documentIds,
        mode: 'full_coverage',
        fallbackDocuments,
      });

      const result = await geminiService.generateQuiz({
        contextBundle,
        questionCount,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  },
};
