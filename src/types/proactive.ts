export type EchoCategory = 'DECISION' | 'IDEA' | 'SOLUTION' | 'LESSON' | 'POLICY';

export interface ForgottenEchoItem {
  id: string;
  ownerId: string;
  queryContext: string;
  title: string;
  insight: string;
  whyUseful: string;
  category: EchoCategory;
  relevanceScore: number;
  documentAgeDays: number;
  sourceDocumentId: string;
  sourceDocumentName: string;
  sourceReference: string;
  sourceUploadedAt: string;
  excerpt: string;
  knowledgeUnitId: string | null;
  fingerprint: string;
  createdAt: string;
}

export type DejaVuOutcome = 'REJECTED' | 'DEFERRED' | 'SUPERSEDED' | 'EXPLORED';
export type StillRelevantVerdict = 'YES' | 'PARTIALLY' | 'NO' | 'UNCERTAIN';
export type DejaVuReviewState = 'OPEN' | 'RECONSIDERED' | 'KEPT_REJECTED' | 'DISMISSED';

export interface DejaVuMatch {
  id: string;
  ownerId: string;
  proposalSummary: string;
  matchedTitle: string;
  matchedContent: string;
  previousOutcome: DejaVuOutcome;
  rejectionReason: string | null;
  stillRelevant: StillRelevantVerdict;
  relevancyAssessment: string;
  similarityScore: number;
  sourceDocumentId: string;
  sourceDocumentName: string;
  sourceReference: string;
  sourceUploadedAt: string;
  triggerDocumentId: string | null;
  triggerDocumentName: string | null;
  knowledgeUnitId: string | null;
  reviewState: DejaVuReviewState;
  reviewNote: string | null;
  reviewedAt: string | null;
  fingerprint: string;
  createdAt: string;
  updatedAt: string;
}

export type PremiseStatus = 'VALID' | 'BROKEN' | 'UNVERIFIABLE' | 'NEEDS_REVIEW';

export interface PremiseEvidenceItem {
  documentId: string;
  documentName: string;
  sourceReference: string;
  excerpt: string;
  stance: 'SUPPORTS' | 'CONTRADICTS' | 'CONTEXT';
}

export interface PremiseRecord {
  id: string;
  ownerId: string;
  decisionTitle: string;
  decisionKnowledgeUnitId: string | null;
  premiseStatement: string;
  status: PremiseStatus;
  statusExplanation: string;
  confidence: number;
  supportingEvidence: PremiseEvidenceItem[];
  sourceDocumentId: string;
  sourceDocumentName: string;
  sourceReference: string;
  fingerprint: string;
  lastCheckedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type PremiseAlertSeverity = 'HIGH' | 'MEDIUM' | 'LOW';
export type PremiseAlertStatus = 'OPEN' | 'REVIEWED' | 'RESOLVED' | 'IGNORED';

export interface PremiseAlert {
  id: string;
  ownerId: string;
  premiseId: string;
  premiseStatement: string;
  affectedDecisionTitle: string;
  affectedDecisionUnitId: string | null;
  previousPremiseStatus: PremiseStatus;
  suggestedPremiseStatus: PremiseStatus;
  severity: PremiseAlertSeverity;
  changeSummary: string;
  evidenceExcerpt: string;
  triggerDocumentId: string;
  triggerDocumentName: string;
  triggerSourceReference: string;
  status: PremiseAlertStatus;
  resolutionNote: string | null;
  fingerprint: string;
  createdAt: string;
  updatedAt: string;
}

export interface DecisionBriefOption {
  name: string;
  summary: string;
  pros: string[];
  cons: string[];
  status: 'SELECTED' | 'CONSIDERED' | 'REJECTED';
}

export interface DecisionBriefRejectedAlternative {
  option: string;
  reason: string;
  sourceCitation: string;
}

export interface DecisionBriefEvidence {
  claim: string;
  documentId: string;
  documentName: string;
  sourceReference: string;
  excerpt: string;
}

export interface DecisionBriefAssumption {
  statement: string;
  status: PremiseStatus;
  explanation: string;
  sourceCitation: string;
}

export interface DecisionBriefRisk {
  risk: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  mitigation: string;
}

export interface DecisionBriefNextStep {
  step: string;
  ownerHint: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface DecisionBrief {
  id: string;
  ownerId: string;
  title: string;
  topic: string;
  executiveSummary: string;
  background: string;
  availableOptions: DecisionBriefOption[];
  rejectedAlternatives: DecisionBriefRejectedAlternative[];
  supportingEvidence: DecisionBriefEvidence[];
  assumptions: DecisionBriefAssumption[];
  risks: DecisionBriefRisk[];
  nextSteps: DecisionBriefNextStep[];
  sourceDocumentIds: string[];
  model: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProactiveOverviewStats {
  echoCount: number;
  totalDejaVuCount: number;
  openDejaVuCount: number;
  premiseCount: number;
  validPremises: number;
  brokenPremises: number;
  unverifiablePremises: number;
  needsReviewPremises: number;
  openAlertCount: number;
  totalAlertCount: number;
  briefCount: number;
}

export interface ProactiveOverviewResponse {
  stats: ProactiveOverviewStats;
  echoes: ForgottenEchoItem[];
  dejaVu: DejaVuMatch[];
  premises: PremiseRecord[];
  alerts: PremiseAlert[];
  briefs: DecisionBrief[];
}
