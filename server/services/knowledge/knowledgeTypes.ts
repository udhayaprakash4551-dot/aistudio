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
  sourceReference: string; // e.g., "Page 3", "Slide 2", "Sheet 'Budget'", "Section 1"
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
  confidence: number; // 0..1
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
  embedding?: number[];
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

export interface DocumentKnowledgeMeta {
  documentId: string;
  ownerId: string;
  checksumSha256: string;
  extractedAt: string;
  knowledgeUnitCount: number;
  entityCount: number;
  edgeCount: number;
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

export interface KnowledgeExtractionRunResult {
  documentId: string;
  reusedCached: boolean;
  createdUnits: number;
  extendedUnits: number;
  supersededUnits: number;
  disputedUnits: number;
  pendingUnits: number;
  mergedDuplicates: number;
  entitiesResolved: number;
  edgesCreated: number;
}

export interface PersistedKnowledgeState {
  version: number;
  updatedAt: string;
  knowledgeUnits: KnowledgeUnit[];
  lineageEvents: LineageEvent[];
  entities: GraphEntity[];
  edges: GraphEdge[];
  documentMeta: DocumentKnowledgeMeta[];
}

export type PublicKnowledgeUnit = Omit<KnowledgeUnit, 'embedding'>;

export function toPublicKnowledgeUnit(unit: KnowledgeUnit): PublicKnowledgeUnit {
  const { embedding: _ignored, ...rest } = unit;
  return rest;
}
