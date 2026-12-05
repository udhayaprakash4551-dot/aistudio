export type AICapabilityOperation =
  | 'summarizeDocument'
  | 'answerQuestion'
  | 'extractTopics'
  | 'generateStructuredNotes'
  | 'extractDefinitions'
  | 'generateQuiz';

export type SummaryLengthOption = 'brief' | 'standard' | 'detailed';
export type NotesFormatOption = 'outline' | 'study_guide' | 'executive_brief';

export interface SourceReference {
  documentId: string;
  documentName: string;
  excerpt: string;
  pageOrSection?: string;
  chunkId?: string;
  relevanceScore?: number;
}

export interface RagRetrievalMetadata {
  strategy: 'rag_semantic';
  embeddingModel: string;
  chunksSearched: number;
  chunksRetrieved: number;
  topSimilarity: number;
}

export interface AIContextMetadata {
  documentCount: number;
  documentNames: string[];
  totalContextChars: number;
  truncated: boolean;
  retrieval?: RagRetrievalMetadata;
}

export interface SemanticSearchHit {
  chunkId: string;
  documentId: string;
  documentName: string;
  citationLabel: string;
  sectionType: string;
  pageNumber: number | null;
  slideNumber: number | null;
  sheetName: string | null;
  excerpt: string;
  text: string;
  score: number;
  semanticScore: number;
  lexicalBoost: number;
}

export interface SemanticSearchResponse {
  query: string;
  retrievalMetadata: RagRetrievalMetadata;
  results: SemanticSearchHit[];
}

export interface ChapterSummaryItem {
  sectionLabel: string;
  title: string;
  summary: string;
  documentName: string;
}

export interface SummarizeDocumentData {
  overview: string;
  keyPoints: string[];
  chapterSummaries: ChapterSummaryItem[];
}

export interface ExtractedTopicItem {
  title: string;
  summary: string;
  keywords: string[];
  importance: 'high' | 'medium' | 'supporting';
  documentNames: string[];
}

export interface ExtractTopicsData {
  topics: ExtractedTopicItem[];
  keyPoints: string[];
}

export interface DefinitionItem {
  term: string;
  definition: string;
  context: string;
  documentName: string;
  sectionLabel?: string;
}

export interface StructuredNoteSection {
  heading: string;
  summary: string;
  bullets: string[];
  sourceRef: string;
}

export interface StructuredNotesData {
  title: string;
  format: NotesFormatOption;
  sections: StructuredNoteSection[];
  keyTakeaways: string[];
  definitions: DefinitionItem[];
}

export interface ExtractDefinitionsData {
  definitions: DefinitionItem[];
}

export interface QuizQuestionItem {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceRef: string;
}

export interface GenerateQuizData {
  questions: QuizQuestionItem[];
}

export interface AnswerQuestionData {
  answer: string;
  answeredFromDocuments: boolean;
  missingInfoNote: string | null;
  keyPoints: string[];
  graphPaths?: Array<{
    id: string;
    hops: number;
    score: number;
    summary: string;
    steps: Array<{
      edgeId: string;
      fromEntityName: string;
      fromEntityType: string;
      relationType: string;
      toEntityName: string;
      toEntityType: string;
      evidence: string;
      sourceDocumentName: string;
      sourceReference: string;
    }>;
  }>;
  graphCitations?: Array<{
    edgeId: string;
    fromEntity: string;
    fromType: string;
    relation: string;
    toEntity: string;
    toType: string;
    evidence: string;
    sourceDocumentName: string;
    sourceReference: string;
    confidence: number;
  }>;
}

export type StructuredAIResult =
  | { operation: 'summarizeDocument'; data: SummarizeDocumentData }
  | { operation: 'extractTopics'; data: ExtractTopicsData }
  | { operation: 'generateStructuredNotes'; data: StructuredNotesData }
  | { operation: 'extractDefinitions'; data: ExtractDefinitionsData }
  | { operation: 'generateQuiz'; data: GenerateQuizData }
  | { operation: 'answerQuestion'; data: AnswerQuestionData };

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AIResponse<TData = unknown> {
  id: string;
  operation: AICapabilityOperation;
  model: string;
  content: string;
  data?: TData;
  sources: SourceReference[];
  generatedAt: string;
  status: 'completed' | 'not_implemented' | 'error';
  contextMetadata?: AIContextMetadata;
  errorMessage?: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
  sources: SourceReference[];
  status: 'sent' | 'completed' | 'pending_phase2' | 'error';
  operation?: AICapabilityOperation;
  model?: string;
  structuredResult?: StructuredAIResult;
  contextMetadata?: AIContextMetadata;
}

export interface ChatSession {
  id: string;
  workspaceId: string;
  title: string;
  documentIds: string[];
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface PlannedAIOperation {
  operation: AICapabilityOperation;
  label: string;
  description: string;
  status: 'active' | 'planned';
}

export interface AIServiceStatus {
  sdkReady: boolean;
  apiKeyConfigured: boolean;
  ragPipelineImplemented: boolean;
  defaultModel: string;
  reasoningModel: string;
  embeddingModel?: string;
  embeddingDimensions?: number;
  plannedOperations: PlannedAIOperation[];
}
