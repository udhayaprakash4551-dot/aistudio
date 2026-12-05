import { isGeminiConfigured } from '../../config/env.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import type { ExtractedDocumentContent } from '../../types/extraction.ts';
import type {
  BuiltContextBundle,
  FallbackExtractedDocumentInput,
  GroundedDocumentContext,
} from '../ai/contextBuilder.ts';
import { knowledgeRepository } from '../documentStore.ts';
import { chunkExtractedDocument } from './chunkingService.ts';
import { embeddingService } from './embeddingService.ts';
import {
  vectorStore,
  type StoredVectorChunk,
  type VectorSearchHit,
} from './vectorStore.ts';

export interface RagIndexResult {
  documentId: string;
  chunkCount: number;
  embeddingModel: string;
  dimensions: number;
  indexedAt: string;
  reusedExisting: boolean;
}

export interface RagRetrievalMetadata {
  strategy: 'rag_semantic';
  embeddingModel: string;
  chunksSearched: number;
  chunksRetrieved: number;
  topSimilarity: number;
}

export interface RagRetrievalOutput {
  hits: VectorSearchHit[];
  contextBundle: BuiltContextBundle;
  retrievalMetadata: RagRetrievalMetadata;
}

const MAX_RAG_DOCUMENTS = 10;
const DEFAULT_TOP_K = 10;
const MIN_SIMILARITY_THRESHOLD = 0.2;

// Prevent concurrent duplicate embedding runs for the exact same document
const inFlightIndexing = new Map<string, Promise<RagIndexResult>>();

export const ragService = {
  /**
   * Splits extracted document content into semantic chunks, generates Gemini embeddings,
   * and atomically replaces any existing vectors for that document (preventing duplicates).
   */
  async indexDocument(params: {
    documentId: string;
    ownerId: string;
    documentName: string;
    content: ExtractedDocumentContent;
    forceReindex?: boolean;
  }): Promise<RagIndexResult> {
    const { documentId, ownerId, documentName, content, forceReindex = false } =
      params;

    if (!isGeminiConfigured()) {
      throw new AppError(
        'Gemini API key is not configured for embedding generation.',
        503,
        'GEMINI_NOT_CONFIGURED'
      );
    }

    const model = embeddingService.getModelName();
    const checksum = content.metadata?.checksumSha256 ?? '';

    if (
      !forceReindex &&
      vectorStore.hasFreshIndex(documentId, ownerId, model, checksum)
    ) {
      const info = vectorStore.getDocumentIndexInfo(documentId, ownerId)!;
      return {
        documentId,
        chunkCount: info.chunkCount,
        embeddingModel: info.embeddingModel,
        dimensions: info.dimensions,
        indexedAt: info.indexedAt,
        reusedExisting: true,
      };
    }

    const existingPromise = inFlightIndexing.get(documentId);
    if (existingPromise && !forceReindex) {
      return existingPromise;
    }

    const runPromise = (async (): Promise<RagIndexResult> => {
      const chunks = chunkExtractedDocument({
        ownerId,
        documentName,
        content,
      });

      if (chunks.length === 0) {
        await vectorStore.deleteDocumentVectors(documentId, ownerId);
        return {
          documentId,
          chunkCount: 0,
          embeddingModel: model,
          dimensions: embeddingService.getDimensions(),
          indexedAt: new Date().toISOString(),
          reusedExisting: false,
        };
      }

      // Include document name & citation label in embedded text for richer semantic matching
      const textsToEmbed = chunks.map(
        (chunk) =>
          `Document: ${chunk.documentName}\nLocation: ${chunk.citationLabel}\n${chunk.text}`
      );
      const vectors = await embeddingService.embedDocumentChunks(textsToEmbed);

      const storedChunks: StoredVectorChunk[] = chunks.map((chunk, idx) => ({
        ...chunk,
        vector: vectors[idx],
      }));

      const indexedAt = new Date().toISOString();
      vectorStore.upsertDocumentVectors({
        version: 1,
        documentId,
        ownerId,
        documentName,
        checksumSha256: checksum,
        embeddingModel: model,
        dimensions: vectors[0]?.length ?? embeddingService.getDimensions(),
        indexedAt,
        chunks: storedChunks,
      });

      console.info('[Knowly RAG] Indexed document vectors', {
        documentId,
        chunkCount: storedChunks.length,
        embeddingModel: model,
        dimensions: vectors[0]?.length ?? embeddingService.getDimensions(),
      });

      return {
        documentId,
        chunkCount: storedChunks.length,
        embeddingModel: model,
        dimensions: vectors[0]?.length ?? embeddingService.getDimensions(),
        indexedAt,
        reusedExisting: false,
      };
    })();

    inFlightIndexing.set(documentId, runPromise);
    try {
      return await runPromise;
    } finally {
      if (inFlightIndexing.get(documentId) === runPromise) {
        inFlightIndexing.delete(documentId);
      }
    }
  },

  /**
   * Permanently removes all chunks and vector embeddings associated with a document.
   */
  async deleteDocumentIndex(
    documentId: string,
    ownerId?: string
  ): Promise<number> {
    return vectorStore.deleteDocumentVectors(documentId, ownerId);
  },

  /**
   * Performs semantic RAG retrieval across one or more selected documents:
   * 1. Validates ownership & availability of selected documents
   * 2. Lazily indexes any processed/fallback document missing from the vector store
   * 3. Embeds the query using Gemini embeddings
   * 4. Runs cosine similarity search and builds citation-rich retrieved context
   */
  async retrieveRelevantChunks(params: {
    ownerId: string;
    rawDocumentIds: unknown;
    queryText: string;
    topK?: number;
    fallbackDocuments?: Map<string, FallbackExtractedDocumentInput>;
  }): Promise<RagRetrievalOutput> {
    const {
      ownerId,
      rawDocumentIds,
      queryText,
      topK = DEFAULT_TOP_K,
      fallbackDocuments,
    } = params;

    if (!Array.isArray(rawDocumentIds) || rawDocumentIds.length === 0) {
      throw new AppError(
        'Select at least one processed document to run semantic search.',
        400,
        'NO_DOCUMENTS_SELECTED'
      );
    }

    const uniqueIds = Array.from(
      new Set(
        rawDocumentIds
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter(Boolean)
      )
    ).slice(0, MAX_RAG_DOCUMENTS);

    if (uniqueIds.length === 0) {
      throw new AppError(
        'Select at least one valid document to continue.',
        400,
        'NO_DOCUMENTS_SELECTED'
      );
    }

    const processingNames: string[] = [];
    const failedNames: string[] = [];
    const emptyNames: string[] = [];
    const missingIds: string[] = [];
    const eligibleDocs: Array<{
      documentId: string;
      documentName: string;
      content: ExtractedDocumentContent;
    }> = [];

    for (const id of uniqueIds) {
      const serverDoc = knowledgeRepository.getDocumentById(id, ownerId);
      if (serverDoc) {
        if (serverDoc.status === 'processing' || serverDoc.status === 'uploading') {
          processingNames.push(serverDoc.name);
          continue;
        }
        if (serverDoc.status === 'failed') {
          failedNames.push(serverDoc.name);
          continue;
        }
        const content = knowledgeRepository.getExtractedContent(id, ownerId);
        if (!content || content.blocks.length === 0) {
          emptyNames.push(serverDoc.name);
          continue;
        }
        eligibleDocs.push({
          documentId: serverDoc.id,
          documentName: serverDoc.name,
          content,
        });
        continue;
      }

      const fallback = fallbackDocuments?.get(id);
      if (fallback) {
        if (!fallback.content.blocks || fallback.content.blocks.length === 0) {
          emptyNames.push(fallback.documentName);
          continue;
        }
        eligibleDocs.push({
          documentId: fallback.documentId,
          documentName: fallback.documentName,
          content: fallback.content,
        });
        continue;
      }

      missingIds.push(id);
    }

    if (eligibleDocs.length === 0) {
      if (processingNames.length > 0) {
        throw new AppError(
          `Selected document(s) are still being processed (${processingNames.join(', ')}). Wait for extraction and indexing to finish.`,
          409,
          'DOCUMENTS_STILL_PROCESSING'
        );
      }
      if (failedNames.length > 0) {
        throw new AppError(
          `Extraction failed for selected document(s) (${failedNames.join(', ')}). Retry extraction first.`,
          422,
          'DOCUMENTS_EXTRACTION_FAILED'
        );
      }
      if (emptyNames.length > 0) {
        throw new AppError(
          `No readable text content was extracted from ${emptyNames.join(', ')}.`,
          422,
          'EMPTY_EXTRACTED_CONTENT'
        );
      }
      throw new AppError(
        'Extracted content for the selected document(s) was not found on the server.',
        404,
        'DOCUMENT_CONTENT_UNAVAILABLE',
        { missingIds }
      );
    }

    // Ensure every eligible document has up-to-date vector embeddings (auto-indexing any legacy/fallback docs)
    for (const entry of eligibleDocs) {
      const result = await this.indexDocument({
        documentId: entry.documentId,
        ownerId,
        documentName: entry.documentName,
        content: entry.content,
      });

      // Keep server document metadata updated if present
      if (!result.reusedExisting && knowledgeRepository.getDocumentById(entry.documentId, ownerId)) {
        knowledgeRepository.updateRagMetadata(entry.documentId, {
          ragStatus: result.chunkCount > 0 ? 'indexed' : 'failed',
          ragChunkCount: result.chunkCount,
          ragIndexedAt: result.indexedAt,
          ragEmbeddingModel: result.embeddingModel,
        });
      }
    }

    const queryVector = await embeddingService.embedQuery(queryText);
    const searchResult = vectorStore.search({
      ownerId,
      documentIds: eligibleDocs.map((d) => d.documentId),
      queryVector,
      queryText,
      topK,
      minScore: MIN_SIMILARITY_THRESHOLD,
    });

    // Build grounded context bundle from retrieved chunks grouped cleanly with exact citations
    const hitsByDoc = new Map<string, VectorSearchHit[]>();
    for (const hit of searchResult.hits) {
      const list = hitsByDoc.get(hit.chunk.documentId) ?? [];
      list.push(hit);
      hitsByDoc.set(hit.chunk.documentId, list);
    }

    const groundedDocs: GroundedDocumentContext[] = [];
    const promptBlocks: string[] = [];
    let totalChars = 0;

    for (let i = 0; i < eligibleDocs.length; i += 1) {
      const entry = eligibleDocs[i];
      const docHits = hitsByDoc.get(entry.documentId) ?? [];
      const sectionLabels = Array.from(
        new Set(docHits.map((h) => h.chunk.citationLabel))
      );

      const chunksText = docHits
        .map((hit, rank) => {
          const pct = Math.round(hit.score * 100);
          return [
            `<retrieved_chunk rank="${rank + 1}" chunkId="${hit.chunk.chunkId}" location="${hit.chunk.citationLabel.replace(/"/g, "'")}" similarity="${pct}%">`,
            hit.chunk.text,
            `</retrieved_chunk>`,
          ].join('\n');
        })
        .join('\n\n');

      groundedDocs.push({
        documentId: entry.documentId,
        documentName: entry.documentName,
        category: entry.content.category,
        format: entry.content.format,
        wordCount: entry.content.metadata?.wordCount ?? 0,
        sectionCount: entry.content.sections?.length ?? 0,
        contextText: chunksText,
        sectionLabels,
        truncated: searchResult.chunksSearched > searchResult.hits.length,
      });

      if (chunksText) {
        const xmlDoc = [
          `<document index="${i + 1}" id="${entry.documentId}" name="${entry.documentName.replace(/"/g, "'")}" format="${entry.content.format}" retrievedChunks="${docHits.length}">`,
          chunksText,
          `</document>`,
        ].join('\n');
        promptBlocks.push(xmlDoc);
        totalChars += xmlDoc.length;
      }
    }

    const combinedPromptContext =
      promptBlocks.length > 0
        ? promptBlocks.join('\n\n')
        : '<document_retrieval status="no_relevant_chunks">No semantically relevant chunks were found for this question in the selected documents.</document_retrieval>';

    return {
      hits: searchResult.hits,
      contextBundle: {
        documents: groundedDocs,
        combinedPromptContext,
        totalChars,
        truncatedAny: searchResult.chunksSearched > searchResult.hits.length,
      },
      retrievalMetadata: {
        strategy: 'rag_semantic',
        embeddingModel: embeddingService.getModelName(),
        chunksSearched: searchResult.chunksSearched,
        chunksRetrieved: searchResult.hits.length,
        topSimilarity: searchResult.hits[0]?.score ?? 0,
      },
    };
  },

  getVectorStats(ownerId?: string) {
    return vectorStore.getStats(ownerId);
  },
};
