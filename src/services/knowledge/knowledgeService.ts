import { apiRequest } from '@/src/services/api/httpClient';
import type {
  ConversationTurn,
  GraphEdge,
  GraphEntity,
  GraphEntityType,
  GraphQAResponse,
  GraphRelationType,
  KnowledgeStats,
  KnowledgeStatus,
  KnowledgeUnit,
  KnowledgeUnitDetailResponse,
  LineageEvent,
} from '@/src/types';

const DEFAULT_KNOWLEDGE_STATS: KnowledgeStats = {
  totalUnits: 0,
  activeUnits: 0,
  supersededUnits: 0,
  disputedUnits: 0,
  pendingUnits: 0,
  entityCount: 0,
  edgeCount: 0,
  lineageEventCount: 0,
};

export const knowledgeService = {
  async getOverview(): Promise<{
    stats: KnowledgeStats;
    recentLineage: LineageEvent[];
  }> {
    const data = await apiRequest<{
      stats?: KnowledgeStats;
      recentLineage?: LineageEvent[];
    }>('/knowledge/overview');
    return {
      stats: { ...DEFAULT_KNOWLEDGE_STATS, ...(data?.stats ?? {}) },
      recentLineage: Array.isArray(data?.recentLineage) ? data.recentLineage : [],
    };
  },

  async listUnits(params?: {
    status?: KnowledgeStatus;
    documentId?: string;
    workspaceId?: string;
    entityId?: string;
    search?: string;
  }): Promise<{ units: KnowledgeUnit[]; stats: KnowledgeStats }> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.documentId) query.set('documentId', params.documentId);
    if (params?.workspaceId) query.set('workspaceId', params.workspaceId);
    if (params?.entityId) query.set('entityId', params.entityId);
    if (params?.search) query.set('search', params.search);
    const qs = query.toString();
    const data = await apiRequest<{
      units?: KnowledgeUnit[];
      stats?: KnowledgeStats;
    }>(`/knowledge/units${qs ? `?${qs}` : ''}`);
    return {
      units: Array.isArray(data?.units) ? data.units : [],
      stats: { ...DEFAULT_KNOWLEDGE_STATS, ...(data?.stats ?? {}) },
    };
  },

  async getUnitDetail(id: string): Promise<KnowledgeUnitDetailResponse> {
    return apiRequest(`/knowledge/units/${encodeURIComponent(id)}`);
  },

  async reviewUnit(
    id: string,
    payload: {
      action: 'approve_active' | 'approve_supersede' | 'reject' | 'mark_disputed';
      note?: string;
    }
  ): Promise<{ unit: KnowledgeUnit; lineageEvent: LineageEvent }> {
    return apiRequest(`/knowledge/units/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getGraph(params?: {
    entityType?: GraphEntityType;
    relationType?: GraphRelationType;
    documentId?: string;
    centerEntityId?: string;
    maxHops?: number;
  }): Promise<{
    entities: GraphEntity[];
    edges: GraphEdge[];
    stats: KnowledgeStats;
  }> {
    const query = new URLSearchParams();
    if (params?.entityType) query.set('entityType', params.entityType);
    if (params?.relationType) query.set('relationType', params.relationType);
    if (params?.documentId) query.set('documentId', params.documentId);
    if (params?.centerEntityId) query.set('centerEntityId', params.centerEntityId);
    if (params?.maxHops) query.set('maxHops', String(params.maxHops));
    const qs = query.toString();
    const data = await apiRequest<{
      entities?: GraphEntity[];
      edges?: GraphEdge[];
      stats?: KnowledgeStats;
    }>(`/knowledge/graph${qs ? `?${qs}` : ''}`);
    return {
      entities: Array.isArray(data?.entities) ? data.entities : [],
      edges: Array.isArray(data?.edges) ? data.edges : [],
      stats: { ...DEFAULT_KNOWLEDGE_STATS, ...(data?.stats ?? {}) },
    };
  },

  async getLineage(params?: {
    knowledgeUnitId?: string;
    documentId?: string;
    limit?: number;
  }): Promise<{ events: LineageEvent[] }> {
    const query = new URLSearchParams();
    if (params?.knowledgeUnitId) query.set('knowledgeUnitId', params.knowledgeUnitId);
    if (params?.documentId) query.set('documentId', params.documentId);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    const data = await apiRequest<{ events?: LineageEvent[] }>(
      `/knowledge/lineage${qs ? `?${qs}` : ''}`
    );
    return {
      events: Array.isArray(data?.events) ? data.events : [],
    };
  },

  async extractForDocument(
    documentId: string,
    force = false
  ): Promise<{ result: Record<string, unknown>; stats: KnowledgeStats }> {
    return apiRequest(`/knowledge/extract/${encodeURIComponent(documentId)}`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },

  async extractAllMissing(
    force = false
  ): Promise<{ processedCount: number; stats: KnowledgeStats }> {
    return apiRequest('/knowledge/extract-all', {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },

  async askGraphQuestion(payload: {
    question: string;
    documentIds?: string[];
    workspaceId?: string;
    maxHops?: number;
    history?: ConversationTurn[];
  }): Promise<GraphQAResponse> {
    return apiRequest('/knowledge/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
