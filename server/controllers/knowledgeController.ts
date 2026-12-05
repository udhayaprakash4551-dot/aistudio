import type { NextFunction, Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { knowledgeRepository } from '../services/documentStore.ts';
import { graphRetrievalService } from '../services/knowledge/graphRetrievalService.ts';
import { knowledgeEvolutionService } from '../services/knowledge/knowledgeEvolutionService.ts';
import { knowledgeStore } from '../services/knowledge/knowledgeStore.ts';
import {
  toPublicKnowledgeUnit,
  type GraphEntityType,
  type GraphRelationType,
  type KnowledgeStatus,
} from '../services/knowledge/knowledgeTypes.ts';
import type { ConversationTurn } from '../services/geminiService.ts';

const VALID_STATUSES = new Set<KnowledgeStatus>([
  'ACTIVE',
  'SUPERSEDED',
  'DISPUTED',
  'PENDING',
]);

const VALID_ENTITY_TYPES = new Set<GraphEntityType>([
  'PERSON',
  'PROJECT',
  'MEETING',
  'DECISION',
  'TECHNICAL_ISSUE',
  'POLICY',
  'DOCUMENT',
  'EVENT',
]);

const VALID_RELATION_TYPES = new Set<GraphRelationType>([
  'MADE_DECISION',
  'BASED_ON',
  'DISCUSSED_IN',
  'RELATED_TO',
  'SUPERSEDES',
  'CONTRADICTS',
]);

function sanitizeHistory(raw: unknown): ConversationTurn[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .slice(-8)
    .filter((item): item is { role?: unknown; content?: unknown } =>
      Boolean(item && typeof item === 'object')
    )
    .map((item): ConversationTurn | null => {
      const role =
        item.role === 'user' || item.role === 'assistant' ? item.role : null;
      const content =
        typeof item.content === 'string' ? item.content.trim().slice(0, 1800) : '';
      return role && content ? { role, content } : null;
    })
    .filter((item): item is ConversationTurn => Boolean(item));
}

export const knowledgeController = {
  getOverview(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const stats = knowledgeStore.getOwnerStats(user.uid);
      const recentLineage = knowledgeStore.listLineageEvents({
        ownerId: user.uid,
        limit: 12,
      });
      res.json({ stats, recentLineage });
    } catch (error) {
      next(error);
    }
  },

  listUnits(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const rawStatus =
        typeof req.query.status === 'string'
          ? (req.query.status.trim().toUpperCase() as KnowledgeStatus)
          : undefined;
      const status =
        rawStatus && VALID_STATUSES.has(rawStatus) ? rawStatus : undefined;
      const workspaceId =
        typeof req.query.workspaceId === 'string' && req.query.workspaceId.trim()
          ? req.query.workspaceId.trim()
          : undefined;
      const documentId =
        typeof req.query.documentId === 'string' && req.query.documentId.trim()
          ? req.query.documentId.trim()
          : undefined;
      const entityId =
        typeof req.query.entityId === 'string' && req.query.entityId.trim()
          ? req.query.entityId.trim()
          : undefined;
      const search =
        typeof req.query.search === 'string' && req.query.search.trim()
          ? req.query.search.trim().slice(0, 200)
          : undefined;

      const units = knowledgeStore
        .listKnowledgeUnits({
          ownerId: user.uid,
          workspaceId,
          documentId,
          status,
          entityId,
          search,
        })
        .map(toPublicKnowledgeUnit);

      const stats = knowledgeStore.getOwnerStats(user.uid);
      res.json({ units, stats });
    } catch (error) {
      next(error);
    }
  },

  getUnitDetail(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '').trim();
      const unit = knowledgeStore.getKnowledgeUnit(id, user.uid);
      if (!unit) {
        next(
          new AppError(
            'Knowledge unit not found.',
            404,
            'KNOWLEDGE_UNIT_NOT_FOUND'
          )
        );
        return;
      }

      const entities = unit.entityIds
        .map((eid) => knowledgeStore.getEntity(eid, user.uid))
        .filter((e): e is NonNullable<typeof e> => Boolean(e));

      const edges = knowledgeStore
        .listEdges({ ownerId: user.uid })
        .filter(
          (edge) =>
            edge.knowledgeUnitId === unit.id ||
            unit.relationshipIds.includes(edge.id) ||
            (unit.entityIds.includes(edge.sourceEntityId) &&
              unit.entityIds.includes(edge.targetEntityId))
        );

      const lineage = knowledgeStore.listLineageEvents({
        ownerId: user.uid,
        knowledgeUnitId: unit.id,
      });

      const relatedIds = Array.from(
        new Set(
          [
            unit.supersedesId,
            unit.supersededById,
            unit.candidateTargetId,
            ...unit.contradictsIds,
          ].filter((x): x is string => Boolean(x))
        )
      );
      const relatedUnits = relatedIds
        .map((rid) => knowledgeStore.getKnowledgeUnit(rid, user.uid))
        .filter((u): u is NonNullable<typeof u> => Boolean(u))
        .map(toPublicKnowledgeUnit);

      res.json({
        unit: toPublicKnowledgeUnit(unit),
        entities,
        edges,
        lineage,
        relatedUnits,
      });
    } catch (error) {
      next(error);
    }
  },

  reviewUnit(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '').trim();
      const action = req.body?.action;
      if (
        action !== 'approve_active' &&
        action !== 'approve_supersede' &&
        action !== 'reject' &&
        action !== 'mark_disputed'
      ) {
        next(
          new AppError(
            'Invalid review action. Expected approve_active, approve_supersede, reject, or mark_disputed.',
            400,
            'INVALID_REVIEW_ACTION'
          )
        );
        return;
      }

      const note =
        typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : undefined;

      const result = knowledgeEvolutionService.reviewKnowledgeUnit({
        ownerId: user.uid,
        knowledgeUnitId: id,
        action,
        note,
      });

      if (!result) {
        next(
          new AppError(
            'Knowledge unit not found.',
            404,
            'KNOWLEDGE_UNIT_NOT_FOUND'
          )
        );
        return;
      }

      res.json({
        unit: toPublicKnowledgeUnit(result.unit),
        lineageEvent: result.lineageEvent,
      });
    } catch (error) {
      next(error);
    }
  },

  getGraph(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const rawEntityType =
        typeof req.query.entityType === 'string'
          ? (req.query.entityType.trim().toUpperCase() as GraphEntityType)
          : undefined;
      const entityType =
        rawEntityType && VALID_ENTITY_TYPES.has(rawEntityType)
          ? rawEntityType
          : undefined;

      const rawRelationType =
        typeof req.query.relationType === 'string'
          ? (req.query.relationType.trim().toUpperCase() as GraphRelationType)
          : undefined;
      const relationType =
        rawRelationType && VALID_RELATION_TYPES.has(rawRelationType)
          ? rawRelationType
          : undefined;

      const documentId =
        typeof req.query.documentId === 'string' && req.query.documentId.trim()
          ? req.query.documentId.trim()
          : undefined;

      const centerEntityId =
        typeof req.query.centerEntityId === 'string' &&
        req.query.centerEntityId.trim()
          ? req.query.centerEntityId.trim()
          : undefined;

      const maxHops =
        typeof req.query.maxHops === 'string' && Number.isFinite(Number(req.query.maxHops))
          ? Math.max(1, Math.min(3, Math.round(Number(req.query.maxHops))))
          : 2;

      let entities = knowledgeStore.listEntities({
        ownerId: user.uid,
        type: entityType,
        documentId,
      });
      let edges = knowledgeStore.listEdges({
        ownerId: user.uid,
        type: relationType,
        documentId,
      });

      // Optional neighborhood subgraph filter (1..3 hops around centerEntityId)
      if (centerEntityId) {
        const allEntitiesMap = new Map(
          knowledgeStore.listEntities({ ownerId: user.uid }).map((e) => [e.id, e])
        );
        if (allEntitiesMap.has(centerEntityId)) {
          const visited = new Set<string>([centerEntityId]);
          let frontier = new Set<string>([centerEntityId]);
          for (let hop = 0; hop < maxHops; hop += 1) {
            const nextFrontier = new Set<string>();
            for (const edge of edges) {
              if (frontier.has(edge.sourceEntityId) && !visited.has(edge.targetEntityId)) {
                visited.add(edge.targetEntityId);
                nextFrontier.add(edge.targetEntityId);
              }
              if (frontier.has(edge.targetEntityId) && !visited.has(edge.sourceEntityId)) {
                visited.add(edge.sourceEntityId);
                nextFrontier.add(edge.sourceEntityId);
              }
            }
            frontier = nextFrontier;
            if (frontier.size === 0) {
              break;
            }
          }
          entities = Array.from(visited)
            .map((id) => allEntitiesMap.get(id))
            .filter((e): e is NonNullable<typeof e> => Boolean(e));
        }
      }

      const entityIdSet = new Set(entities.map((e) => e.id));
      edges = edges.filter(
        (e) => entityIdSet.has(e.sourceEntityId) && entityIdSet.has(e.targetEntityId)
      );

      const stats = knowledgeStore.getOwnerStats(user.uid);
      res.json({ entities, edges, stats });
    } catch (error) {
      next(error);
    }
  },

  getLineage(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const knowledgeUnitId =
        typeof req.query.knowledgeUnitId === 'string' &&
        req.query.knowledgeUnitId.trim()
          ? req.query.knowledgeUnitId.trim()
          : undefined;
      const documentId =
        typeof req.query.documentId === 'string' && req.query.documentId.trim()
          ? req.query.documentId.trim()
          : undefined;
      const limit =
        typeof req.query.limit === 'string' && Number.isFinite(Number(req.query.limit))
          ? Math.max(1, Math.min(200, Math.round(Number(req.query.limit))))
          : 100;

      const events = knowledgeStore.listLineageEvents({
        ownerId: user.uid,
        knowledgeUnitId,
        documentId,
        limit,
      });

      res.json({ events });
    } catch (error) {
      next(error);
    }
  },

  async extractForDocument(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const documentId = String(req.params.documentId ?? '').trim();
      const doc = knowledgeRepository.getDocumentById(documentId, user.uid);
      if (!doc) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }
      if (doc.status !== 'processed') {
        next(
          new AppError(
            'Document must finish extraction before building structured knowledge.',
            409,
            'DOCUMENT_NOT_PROCESSED'
          )
        );
        return;
      }

      const content = knowledgeRepository.getExtractedContent(documentId, user.uid);
      if (!content || content.blocks.length === 0) {
        next(
          new AppError(
            'No extracted text content is available for this document.',
            422,
            'EMPTY_EXTRACTED_CONTENT'
          )
        );
        return;
      }

      const force = req.body?.force === true;
      const result = await knowledgeEvolutionService.ingestDocumentKnowledge({
        ownerId: user.uid,
        workspaceId: doc.workspaceId,
        documentId: doc.id,
        documentName: doc.name,
        checksumSha256: doc.checksumSha256,
        content,
        force,
      });

      res.json({ result, stats: knowledgeStore.getOwnerStats(user.uid) });
    } catch (error) {
      next(error);
    }
  },

  async extractAllMissing(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const force = req.body?.force === true;
      const docs = knowledgeRepository
        .listDocuments(user.uid)
        .filter((d) => d.status === 'processed')
        .slice(0, 12);

      const results = [];
      for (const doc of docs) {
        const content = knowledgeRepository.getExtractedContent(doc.id, user.uid);
        if (!content || content.blocks.length === 0) {
          continue;
        }
        const run = await knowledgeEvolutionService.ingestDocumentKnowledge({
          ownerId: user.uid,
          workspaceId: doc.workspaceId,
          documentId: doc.id,
          documentName: doc.name,
          checksumSha256: doc.checksumSha256,
          content,
          force,
        });
        results.push(run);
      }

      res.json({
        processedCount: results.length,
        results,
        stats: knowledgeStore.getOwnerStats(user.uid),
      });
    } catch (error) {
      next(error);
    }
  },

  async askGraphQuestion(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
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

      const documentIds = Array.isArray(req.body?.documentIds)
        ? req.body.documentIds
            .filter((id: unknown): id is string => typeof id === 'string')
            .map((id: string) => id.trim())
            .filter(Boolean)
            .slice(0, 10)
        : undefined;

      const workspaceId =
        typeof req.body?.workspaceId === 'string' && req.body.workspaceId.trim()
          ? req.body.workspaceId.trim()
          : undefined;

      const maxHops =
        typeof req.body?.maxHops === 'number' && Number.isFinite(req.body.maxHops)
          ? Math.max(1, Math.min(3, Math.round(req.body.maxHops)))
          : 3;

      const history = sanitizeHistory(req.body?.history);

      const response = await graphRetrievalService.answerGraphSteeredQuestion({
        ownerId: user.uid,
        question,
        documentIds,
        workspaceId,
        maxHops,
        history,
      });

      res.json(response);
    } catch (error) {
      next(error);
    }
  },
};
