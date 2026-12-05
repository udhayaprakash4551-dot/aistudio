import type { SourceReference } from './chat';

export type KnowledgeStatus = 'ACTIVE' | 'SUPERSEDED' | 'DISPUTED' | 'PENDING';

export type KnowledgeCategory =
  | 'DECISION'
  | 'POLICY'
  | 'TECHNICAL_ISSUE'
  | 'MEETING_OUTCOME'
  | 'PROJECT_FACT'
  | 'EVENT'
  | 'REQUIREMENT'
  | 'FACT';

export type GraphEntityType =
  | 'PERSON'
  | 'PROJECT'
  | 'MEETING'
  | 'DECISION'
  | 'TECHNICAL_ISSUE'
  | 'POLICY'
  | 'DOCUMENT'
  | 'EVENT';

export type GraphRelationType =
  | 'MADE_DECISION'
  | 'BASED_ON'
  | 'DISCUSSED_IN'
  | 'RELATED_TO'
  | 'SUPERSEDES'
  | 'CONTRADICTS';

export type LineageChangeType =
  | 'CREATED'
  | 'DUPLICATE_MERGED'
  | 'EXTENDED'
  | 'SUPERSEDED'
  | 'CONTRADICTED'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISPUTE_RESOLVED';

export interface KnowledgeSourceProvenance {
  documentId: string;
  documentName: string;
  sourceReference: string;
  addedAt: string;
}

export interface KnowledgeVersionSnapshot {
  version: number;
  title: string;
  content: string;
  summary: string;
  status: KnowledgeStatus;
  confidence: number;
  sourceDocumentId: string;
  sourceDocumentName: string;
  sourceReference: string;
  changeReason: string;
  capturedAt: string;
}

export interface KnowledgeValidity {
  validFrom: string;
  validUntil: string | null;
  confidence: number;
  reviewStatus: 'AUTO_VERIFIED' | 'PENDING_REVIEW' | 'HUMAN_APPROVED' | 'HUMAN_REJECTED';
  reviewReason: string | null;
}

export interface KnowledgeUnit {
  id: string;
  ownerId: string;
  workspaceId: string | null;
  title: string;
  content: string;
  summary: string;
  category: KnowledgeCategory;
  sourceDocumentId: string;
  sourceDocumentName: string;
  sourceReference: string;
  provenance: KnowledgeSourceProvenance[];
  entityIds: string[];
  entityNames: string[];
  relationshipIds: string[];
  status: KnowledgeStatus;
  version: number;
  versionHistory: KnowledgeVersionSnapshot[];
  supersedesId: string | null;
  supersededById: string | null;
  candidateTargetId: string | null;
  contradictsIds: string[];
  validity: KnowledgeValidity;
  contentHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface LineageEvent {
  id: string;
  ownerId: string;
  knowledgeUnitId: string;
  knowledgeUnitTitle: string;
  relatedKnowledgeUnitId: string | null;
  relatedKnowledgeUnitTitle: string | null;
  changeType: LineageChangeType;
  previousStatus: KnowledgeStatus | null;
  newStatus: KnowledgeStatus;
  fromVersion: number | null;
  toVersion: number;
  reason: string;
  evidence: string;
  confidence: number;
  sourceDocumentId: string;
  sourceDocumentName: string;
  sourceReference: string;
  actor: 'system' | 'user';
  timestamp: string;
}

export interface GraphEntity {
  id: string;
  ownerId: string;
  type: GraphEntityType;
  canonicalName: string;
  normalizedKey: string;
  aliases: string[];
  description: string;
  sourceDocumentIds: string[];
  knowledgeUnitIds: string[];
  mentionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface GraphEdge {
  id: string;
  ownerId: string;
  type: GraphRelationType;
  sourceEntityId: string;
  targetEntityId: string;
  label: string;
  evidence: string;
  confidence: number;
  sourceDocumentId: string;
  sourceDocumentName: string;
  sourceReference: string;
  knowledgeUnitId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeStats {
  totalUnits: number;
  activeUnits: number;
  supersededUnits: number;
  disputedUnits: number;
  pendingUnits: number;
  entityCount: number;
  edgeCount: number;
  lineageEventCount: number;
}

export interface GraphPathStep {
  edgeId: string;
  fromEntityId: string;
  fromEntityName: string;
  fromEntityType: GraphEntityType;
  relationType: GraphRelationType;
  toEntityId: string;
  toEntityName: string;
  toEntityType: GraphEntityType;
  evidence: string;
  sourceDocumentId: string;
  sourceDocumentName: string;
  sourceReference: string;
  confidence: number;
}

export interface RankedGraphPath {
  id: string;
  hops: number;
  score: number;
  summary: string;
  steps: GraphPathStep[];
}

export interface GraphCitationReference {
  edgeId: string;
  fromEntity: string;
  fromType: GraphEntityType;
  relation: GraphRelationType;
  toEntity: string;
  toType: GraphEntityType;
  evidence: string;
  sourceDocumentName: string;
  sourceReference: string;
  confidence: number;
}

export interface GraphQAResponse {
  id: string;
  model: string;
  generatedAt: string;
  question: string;
  answer: string;
  answeredFromKnowledge: boolean;
  missingInfoNote: string | null;
  reasoningSummary: string;
  keyPoints: string[];
  sources: SourceReference[];
  graphCitations: GraphCitationReference[];
  graphPaths: RankedGraphPath[];
  relatedKnowledgeUnits: KnowledgeUnit[];
  retrievalMetadata: {
    strategy: 'graph_steered_rag';
    maxHops: number;
    seedEntitiesCount: number;
    pathsEvaluated: number;
    knowledgeUnitsUsed: number;
  };
}

export interface KnowledgeUnitDetailResponse {
  unit: KnowledgeUnit;
  entities: GraphEntity[];
  edges: GraphEdge[];
  lineage: LineageEvent[];
  relatedUnits: KnowledgeUnit[];
}
