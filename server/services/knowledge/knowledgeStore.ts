import fs from 'fs';
import {
  ensureStorageDirectories,
  resolveSafeKnowledgePath,
  writeJsonAtomicSync,
} from '../../config/storage.ts';
import type {
  DocumentKnowledgeMeta,
  GraphEdge,
  GraphEntity,
  GraphEntityType,
  GraphRelationType,
  KnowledgeStatus,
  KnowledgeUnit,
  LineageEvent,
  PersistedKnowledgeState,
} from './knowledgeTypes.ts';

const KNOWLEDGE_STATE_FILE = 'knowledge-state.json';

export interface KnowledgeUnitQueryFilter {
  ownerId: string;
  workspaceId?: string;
  documentId?: string;
  status?: KnowledgeStatus;
  entityId?: string;
  search?: string;
}

export interface KnowledgeCleanupResult {
  removedUnits: number;
  updatedSharedUnits: number;
  removedEntities: number;
  removedEdges: number;
  removedLineageEvents: number;
}

class PersistentKnowledgeStore {
  private readonly units = new Map<string, KnowledgeUnit>();
  private readonly lineage = new Map<string, LineageEvent>();
  private readonly entities = new Map<string, GraphEntity>();
  private readonly edges = new Map<string, GraphEdge>();
  private readonly documentMeta = new Map<string, DocumentKnowledgeMeta>();
  private readonly statePath: string;

  constructor() {
    ensureStorageDirectories();
    this.statePath = resolveSafeKnowledgePath(KNOWLEDGE_STATE_FILE);
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!fs.existsSync(this.statePath)) {
      return;
    }

    try {
      const raw = fs.readFileSync(this.statePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedKnowledgeState>;

      if (Array.isArray(parsed.knowledgeUnits)) {
        for (const unit of parsed.knowledgeUnits) {
          if (unit && typeof unit.id === 'string' && typeof unit.ownerId === 'string') {
            this.units.set(unit.id, unit);
          }
        }
      }
      if (Array.isArray(parsed.lineageEvents)) {
        for (const evt of parsed.lineageEvents) {
          if (evt && typeof evt.id === 'string' && typeof evt.ownerId === 'string') {
            this.lineage.set(evt.id, evt);
          }
        }
      }
      if (Array.isArray(parsed.entities)) {
        for (const entity of parsed.entities) {
          if (entity && typeof entity.id === 'string' && typeof entity.ownerId === 'string') {
            this.entities.set(entity.id, entity);
          }
        }
      }
      if (Array.isArray(parsed.edges)) {
        for (const edge of parsed.edges) {
          if (edge && typeof edge.id === 'string' && typeof edge.ownerId === 'string') {
            this.edges.set(edge.id, edge);
          }
        }
      }
      if (Array.isArray(parsed.documentMeta)) {
        for (const meta of parsed.documentMeta) {
          if (meta && typeof meta.documentId === 'string' && typeof meta.ownerId === 'string') {
            this.documentMeta.set(meta.documentId, meta);
          }
        }
      }
    } catch (error) {
      console.error(
        '[Knowly KnowledgeStore] Failed to load persisted knowledge state:',
        error
      );
    }
  }

  public persist(): void {
    const payload: PersistedKnowledgeState = {
      version: 1,
      updatedAt: new Date().toISOString(),
      knowledgeUnits: Array.from(this.units.values()),
      lineageEvents: Array.from(this.lineage.values()),
      entities: Array.from(this.entities.values()),
      edges: Array.from(this.edges.values()),
      documentMeta: Array.from(this.documentMeta.values()),
    };
    writeJsonAtomicSync(this.statePath, payload);
  }

  public reloadFromDisk(): void {
    this.units.clear();
    this.lineage.clear();
    this.entities.clear();
    this.edges.clear();
    this.documentMeta.clear();
    this.loadFromDisk();
  }

  // ==================== Knowledge Units ====================

  public listKnowledgeUnits(filter: KnowledgeUnitQueryFilter): KnowledgeUnit[] {
    const searchLower = filter.search?.trim().toLowerCase() ?? '';
    return Array.from(this.units.values())
      .filter((unit) => {
        if (unit.ownerId !== filter.ownerId) {
          return false;
        }
        if (filter.workspaceId && unit.workspaceId !== filter.workspaceId) {
          return false;
        }
        if (
          filter.documentId &&
          unit.sourceDocumentId !== filter.documentId &&
          !unit.provenance.some((p) => p.documentId === filter.documentId)
        ) {
          return false;
        }
        if (filter.status && unit.status !== filter.status) {
          return false;
        }
        if (filter.entityId && !unit.entityIds.includes(filter.entityId)) {
          return false;
        }
        if (searchLower) {
          const haystack = [
            unit.title,
            unit.content,
            unit.summary,
            unit.sourceDocumentName,
            unit.sourceReference,
            unit.category,
            ...unit.entityNames,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(searchLower)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getKnowledgeUnit(id: string, ownerId: string): KnowledgeUnit | undefined {
    const unit = this.units.get(id);
    if (!unit || unit.ownerId !== ownerId) {
      return undefined;
    }
    return unit;
  }

  public upsertKnowledgeUnit(unit: KnowledgeUnit, skipPersist = false): KnowledgeUnit {
    this.units.set(unit.id, unit);
    if (!skipPersist) {
      this.persist();
    }
    return unit;
  }

  // ==================== Lineage Events ====================

  public addLineageEvent(event: LineageEvent, skipPersist = false): LineageEvent {
    this.lineage.set(event.id, event);
    if (!skipPersist) {
      this.persist();
    }
    return event;
  }

  public listLineageEvents(params: {
    ownerId: string;
    knowledgeUnitId?: string;
    documentId?: string;
    limit?: number;
  }): LineageEvent[] {
    const items = Array.from(this.lineage.values())
      .filter((evt) => {
        if (evt.ownerId !== params.ownerId) {
          return false;
        }
        if (
          params.knowledgeUnitId &&
          evt.knowledgeUnitId !== params.knowledgeUnitId &&
          evt.relatedKnowledgeUnitId !== params.knowledgeUnitId
        ) {
          return false;
        }
        if (params.documentId && evt.sourceDocumentId !== params.documentId) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return params.limit ? items.slice(0, params.limit) : items;
  }

  // ==================== Graph Entities & Edges ====================

  public listEntities(params: {
    ownerId: string;
    type?: GraphEntityType;
    documentId?: string;
  }): GraphEntity[] {
    return Array.from(this.entities.values())
      .filter((entity) => {
        if (entity.ownerId !== params.ownerId) {
          return false;
        }
        if (params.type && entity.type !== params.type) {
          return false;
        }
        if (
          params.documentId &&
          !entity.sourceDocumentIds.includes(params.documentId)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.mentionCount - a.mentionCount || a.canonicalName.localeCompare(b.canonicalName));
  }

  public getEntity(id: string, ownerId: string): GraphEntity | undefined {
    const entity = this.entities.get(id);
    if (!entity || entity.ownerId !== ownerId) {
      return undefined;
    }
    return entity;
  }

  public upsertEntity(entity: GraphEntity, skipPersist = false): GraphEntity {
    this.entities.set(entity.id, entity);
    if (!skipPersist) {
      this.persist();
    }
    return entity;
  }

  public listEdges(params: {
    ownerId: string;
    type?: GraphRelationType;
    documentId?: string;
    entityId?: string;
  }): GraphEdge[] {
    return Array.from(this.edges.values())
      .filter((edge) => {
        if (edge.ownerId !== params.ownerId) {
          return false;
        }
        if (params.type && edge.type !== params.type) {
          return false;
        }
        if (params.documentId && edge.sourceDocumentId !== params.documentId) {
          return false;
        }
        if (
          params.entityId &&
          edge.sourceEntityId !== params.entityId &&
          edge.targetEntityId !== params.entityId
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public upsertEdge(edge: GraphEdge, skipPersist = false): GraphEdge {
    // Deduplicate identical directed typed edge from the same source document
    for (const existing of this.edges.values()) {
      if (
        existing.ownerId === edge.ownerId &&
        existing.type === edge.type &&
        existing.sourceEntityId === edge.sourceEntityId &&
        existing.targetEntityId === edge.targetEntityId &&
        existing.sourceDocumentId === edge.sourceDocumentId
      ) {
        const merged: GraphEdge = {
          ...existing,
          evidence:
            edge.evidence.length > existing.evidence.length
              ? edge.evidence
              : existing.evidence,
          confidence: Math.max(existing.confidence, edge.confidence),
          knowledgeUnitId: existing.knowledgeUnitId ?? edge.knowledgeUnitId,
          updatedAt: new Date().toISOString(),
        };
        this.edges.set(existing.id, merged);
        if (!skipPersist) {
          this.persist();
        }
        return merged;
      }
    }

    this.edges.set(edge.id, edge);
    if (!skipPersist) {
      this.persist();
    }
    return edge;
  }

  // ==================== Document Extraction Metadata ====================

  public getDocumentMeta(
    documentId: string,
    ownerId: string
  ): DocumentKnowledgeMeta | undefined {
    const meta = this.documentMeta.get(documentId);
    if (!meta || meta.ownerId !== ownerId) {
      return undefined;
    }
    return meta;
  }

  public setDocumentMeta(
    meta: DocumentKnowledgeMeta,
    skipPersist = false
  ): void {
    this.documentMeta.set(meta.documentId, meta);
    if (!skipPersist) {
      this.persist();
    }
  }

  // ==================== Stats ====================

  public getOwnerStats(ownerId: string) {
    const units = this.listKnowledgeUnits({ ownerId });
    const entities = this.listEntities({ ownerId });
    const edges = this.listEdges({ ownerId });
    const lineage = this.listLineageEvents({ ownerId });

    return {
      totalUnits: units.length,
      activeUnits: units.filter((u) => u.status === 'ACTIVE').length,
      supersededUnits: units.filter((u) => u.status === 'SUPERSEDED').length,
      disputedUnits: units.filter((u) => u.status === 'DISPUTED').length,
      pendingUnits: units.filter((u) => u.status === 'PENDING').length,
      entityCount: entities.length,
      edgeCount: edges.length,
      lineageEventCount: lineage.length,
    };
  }

  // ==================== Cascading Document Cleanup ====================

  /**
   * Atomically cleans up all Knowledge Units, lineage entries, and Knowledge Graph
   * nodes/edges owned by `ownerId` that originate from `documentId`.
   * Shared entities and multi-source Knowledge Units keep provenance from remaining documents.
   */
  public deleteByDocumentId(
    documentId: string,
    ownerId: string
  ): KnowledgeCleanupResult {
    const removedUnitIds = new Set<string>();
    let updatedSharedUnits = 0;
    let removedEntities = 0;
    let removedEdges = 0;
    let removedLineageEvents = 0;

    // 1. Clean Knowledge Units
    for (const [unitId, unit] of Array.from(this.units.entries())) {
      if (unit.ownerId !== ownerId) {
        continue;
      }

      const remainingProvenance = unit.provenance.filter(
        (p) => p.documentId !== documentId
      );

      if (unit.sourceDocumentId === documentId && remainingProvenance.length === 0) {
        this.units.delete(unitId);
        removedUnitIds.add(unitId);
      } else if (
        unit.sourceDocumentId === documentId ||
        remainingProvenance.length !== unit.provenance.length
      ) {
        const nextPrimary = remainingProvenance[0];
        this.units.set(unitId, {
          ...unit,
          sourceDocumentId: nextPrimary
            ? nextPrimary.documentId
            : unit.sourceDocumentId,
          sourceDocumentName: nextPrimary
            ? nextPrimary.documentName
            : unit.sourceDocumentName,
          sourceReference: nextPrimary
            ? nextPrimary.sourceReference
            : unit.sourceReference,
          provenance: remainingProvenance,
          updatedAt: new Date().toISOString(),
        });
        updatedSharedUnits += 1;
      }
    }

    // 2. Clean dangling cross-references on remaining KUs
    if (removedUnitIds.size > 0) {
      for (const [unitId, unit] of Array.from(this.units.entries())) {
        if (unit.ownerId !== ownerId) {
          continue;
        }
        let changed = false;
        let nextStatus = unit.status;
        const nextContradicts = unit.contradictsIds.filter(
          (id) => !removedUnitIds.has(id)
        );
        if (nextContradicts.length !== unit.contradictsIds.length) {
          changed = true;
          if (nextStatus === 'DISPUTED' && nextContradicts.length === 0) {
            nextStatus = 'ACTIVE';
          }
        }
        const nextSupersededBy =
          unit.supersededById && removedUnitIds.has(unit.supersededById)
            ? null
            : unit.supersededById;
        if (nextSupersededBy !== unit.supersededById) {
          changed = true;
          if (nextStatus === 'SUPERSEDED' && !nextSupersededBy) {
            nextStatus = 'ACTIVE';
          }
        }
        const nextSupersedes =
          unit.supersedesId && removedUnitIds.has(unit.supersedesId)
            ? null
            : unit.supersedesId;
        if (nextSupersedes !== unit.supersedesId) {
          changed = true;
        }
        const nextCandidate =
          unit.candidateTargetId && removedUnitIds.has(unit.candidateTargetId)
            ? null
            : unit.candidateTargetId;
        if (nextCandidate !== unit.candidateTargetId) {
          changed = true;
        }

        if (changed) {
          this.units.set(unitId, {
            ...unit,
            status: nextStatus,
            contradictsIds: nextContradicts,
            supersededById: nextSupersededBy,
            supersedesId: nextSupersedes,
            candidateTargetId: nextCandidate,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }

    // 3. Remove edges sourced from deleted document or pointing to removed KUs
    const removedEdgeIds = new Set<string>();
    for (const [edgeId, edge] of Array.from(this.edges.entries())) {
      if (edge.ownerId !== ownerId) {
        continue;
      }
      if (
        edge.sourceDocumentId === documentId ||
        (edge.knowledgeUnitId && removedUnitIds.has(edge.knowledgeUnitId))
      ) {
        this.edges.delete(edgeId);
        removedEdgeIds.add(edgeId);
        removedEdges += 1;
      }
    }

    // 4. Prune document provenance from entities and delete orphaned entities
    const removedEntityIds = new Set<string>();
    for (const [entityId, entity] of Array.from(this.entities.entries())) {
      if (entity.ownerId !== ownerId) {
        continue;
      }
      const nextDocIds = entity.sourceDocumentIds.filter((id) => id !== documentId);
      const nextKuIds = entity.knowledgeUnitIds.filter(
        (id) => !removedUnitIds.has(id)
      );

      const isDeletedDocumentNode =
        entity.type === 'DOCUMENT' &&
        entity.sourceDocumentIds.includes(documentId) &&
        nextDocIds.length === 0;

      if (
        isDeletedDocumentNode ||
        (nextDocIds.length === 0 && nextKuIds.length === 0)
      ) {
        this.entities.delete(entityId);
        removedEntityIds.add(entityId);
        removedEntities += 1;
      } else if (
        nextDocIds.length !== entity.sourceDocumentIds.length ||
        nextKuIds.length !== entity.knowledgeUnitIds.length
      ) {
        this.entities.set(entityId, {
          ...entity,
          sourceDocumentIds: nextDocIds,
          knowledgeUnitIds: nextKuIds,
          mentionCount: Math.max(1, nextDocIds.length + nextKuIds.length),
          updatedAt: new Date().toISOString(),
        });
      }
    }

    // 5. Remove any remaining edges whose endpoints were pruned
    if (removedEntityIds.size > 0) {
      for (const [edgeId, edge] of Array.from(this.edges.entries())) {
        if (edge.ownerId !== ownerId) {
          continue;
        }
        if (
          removedEntityIds.has(edge.sourceEntityId) ||
          removedEntityIds.has(edge.targetEntityId)
        ) {
          this.edges.delete(edgeId);
          removedEdgeIds.add(edgeId);
          removedEdges += 1;
        }
      }
    }

    // 6. Clean deleted entity/edge IDs from remaining KUs
    if (removedEntityIds.size > 0 || removedEdgeIds.size > 0) {
      for (const [unitId, unit] of Array.from(this.units.entries())) {
        if (unit.ownerId !== ownerId) {
          continue;
        }
        const nextEntityIds = unit.entityIds.filter(
          (id) => !removedEntityIds.has(id)
        );
        const nextRelIds = unit.relationshipIds.filter(
          (id) => !removedEdgeIds.has(id)
        );
        if (
          nextEntityIds.length !== unit.entityIds.length ||
          nextRelIds.length !== unit.relationshipIds.length
        ) {
          this.units.set(unitId, {
            ...unit,
            entityIds: nextEntityIds,
            relationshipIds: nextRelIds,
          });
        }
      }
    }

    // 7. Remove lineage events tied exclusively to deleted KUs or deleted document
    for (const [eventId, event] of Array.from(this.lineage.entries())) {
      if (event.ownerId !== ownerId) {
        continue;
      }
      if (
        removedUnitIds.has(event.knowledgeUnitId) ||
        (event.sourceDocumentId === documentId &&
          !this.units.has(event.knowledgeUnitId))
      ) {
        this.lineage.delete(eventId);
        removedLineageEvents += 1;
      }
    }

    // 8. Clear document extraction cache metadata
    const meta = this.documentMeta.get(documentId);
    if (meta && meta.ownerId === ownerId) {
      this.documentMeta.delete(documentId);
    }

    this.persist();

    return {
      removedUnits: removedUnitIds.size,
      updatedSharedUnits,
      removedEntities,
      removedEdges,
      removedLineageEvents,
    };
  }
}

export const knowledgeStore = new PersistentKnowledgeStore();
