import { isGeminiConfigured } from '../../config/env.ts';
import {
  removeExtractedContentFile,
  resolveSafeUploadPath,
} from '../../config/storage.ts';
import type {
  DocumentExtractor,
  ExtractedDocumentContent,
} from '../../types/extraction.ts';
import { knowledgeRepository } from '../documentStore.ts';
import { knowledgeEvolutionService } from '../knowledge/knowledgeEvolutionService.ts';
import { knowledgeStore } from '../knowledge/knowledgeStore.ts';
import { proactiveIntelligenceService } from '../proactive/proactiveIntelligenceService.ts';
import { proactiveStore } from '../proactive/proactiveStore.ts';
import { ragService } from '../rag/ragService.ts';
import { vectorStore } from '../rag/vectorStore.ts';
import { csvExtractor } from './extractors/csvExtractor.ts';
import { docxExtractor } from './extractors/docxExtractor.ts';
import { imageExtractor } from './extractors/imageExtractor.ts';
import { legacyOfficeExtractor } from './extractors/legacyOfficeExtractor.ts';
import { pdfExtractor } from './extractors/pdfExtractor.ts';
import { pptxExtractor } from './extractors/pptxExtractor.ts';
import { spreadsheetExtractor } from './extractors/spreadsheetExtractor.ts';
import { txtExtractor } from './extractors/txtExtractor.ts';
import { normalizeExtractionOutput } from './normalizationService.ts';
import { validateUploadedFileIntegrity } from './validationService.ts';

const REGISTERED_EXTRACTORS: readonly DocumentExtractor[] = [
  pdfExtractor,
  docxExtractor,
  pptxExtractor,
  spreadsheetExtractor,
  csvExtractor,
  txtExtractor,
  imageExtractor,
  legacyOfficeExtractor,
];

export function resolveExtractorForExtension(
  extension: string
): DocumentExtractor | undefined {
  const normalized = extension.toLowerCase();
  return REGISTERED_EXTRACTORS.find((extractor) =>
    extractor.supportedExtensions.includes(normalized)
  );
}

function isDocumentStillPresent(documentId: string, ownerId: string): boolean {
  return Boolean(knowledgeRepository.getDocumentById(documentId, ownerId));
}

async function cleanupDeletedDocumentArtifacts(
  documentId: string,
  ownerId: string
): Promise<void> {
  await Promise.all([
    removeExtractedContentFile(documentId).catch(() => undefined),
    vectorStore.deleteDocumentVectors(documentId, ownerId).catch(() => undefined),
  ]);
  knowledgeStore.deleteByDocumentId(documentId, ownerId);
  proactiveStore.deleteByDocumentId(documentId, ownerId);
}

/**
 * Runs the full modular processing pipeline for a stored document:
 * 1. Integrity & magic-byte validation
 * 2. Format-specific extraction (with progress updates)
 * 3. Unified content block normalization (stable block IDs & locations)
 * 4. Repository persistence of processed status or structured failure error
 */
export async function processDocumentById(
  documentId: string,
  expectedOwnerId?: string
): Promise<ExtractedDocumentContent | null> {
  const doc = knowledgeRepository.getDocumentById(documentId, expectedOwnerId);
  if (!doc) {
    console.warn('[Knowly Processing] Skipped job: document not found for owner', {
      documentId,
      ownerMatched: false,
    });
    return null;
  }

  const startedAt = Date.now();
  const reportProgress = (progress: number, stage: string) => {
    if (!isDocumentStillPresent(documentId, doc.ownerId)) {
      return;
    }
    knowledgeRepository.updateProcessingState(documentId, {
      status: 'processing',
      processingProgress: Math.max(0, Math.min(99, Math.round(progress))),
      processingStage: stage,
      errorMessage: null,
    });
  };

  reportProgress(5, 'Validating file signature and integrity');

  try {
    const filePath = resolveSafeUploadPath(doc.storedFileName);
    const integrity = await validateUploadedFileIntegrity(
      filePath,
      doc.extension
    );

    if (!integrity.valid) {
      throw new Error(
        integrity.error ?? 'Uploaded file failed integrity validation.'
      );
    }

    const extractor = resolveExtractorForExtension(doc.extension);
    if (!extractor) {
      throw new Error(
        `No content extractor is registered for "${doc.extension}" files.`
      );
    }

    const rawOutput = await extractor.extract({
      documentId: doc.id,
      filePath,
      originalFileName: doc.originalFileName,
      extension: doc.extension,
      mimeType: doc.mimeType,
      onProgress: reportProgress,
    });

    if (!isDocumentStillPresent(documentId, doc.ownerId)) {
      await cleanupDeletedDocumentArtifacts(documentId, doc.ownerId);
      return null;
    }

    reportProgress(92, 'Normalizing structured content blocks');

    const durationMs = Math.max(1, Date.now() - startedAt);
    const normalized = normalizeExtractionOutput({
      documentId: doc.id,
      originalFileName: doc.originalFileName,
      extension: doc.extension,
      category: doc.category,
      checksumSha256: integrity.checksumSha256,
      processingDurationMs: durationMs,
      raw: rawOutput,
    });

    if (!isDocumentStillPresent(documentId, doc.ownerId)) {
      await cleanupDeletedDocumentArtifacts(documentId, doc.ownerId);
      return null;
    }

    const saved = knowledgeRepository.saveExtractedContent(documentId, normalized);
    console.info('[Knowly Processing] Document processed and saved', {
      documentId,
      ownerPreserved: Boolean(saved && saved.ownerId === doc.ownerId),
      extension: doc.extension,
      wordCount: normalized.metadata.wordCount,
      blockCount: normalized.blocks.length,
      durationMs,
    });

    // Generate & persist semantic RAG embeddings automatically after extraction
    if (isGeminiConfigured() && normalized.blocks.length > 0) {
      knowledgeRepository.updateRagMetadata(documentId, {
        ragStatus: 'indexing',
      });
      try {
        const indexResult = await ragService.indexDocument({
          documentId: doc.id,
          ownerId: doc.ownerId,
          documentName: doc.name,
          content: normalized,
          forceReindex: true,
        });
        if (!isDocumentStillPresent(documentId, doc.ownerId)) {
          await cleanupDeletedDocumentArtifacts(documentId, doc.ownerId);
          return null;
        }
        knowledgeRepository.updateRagMetadata(documentId, {
          ragStatus: indexResult.chunkCount > 0 ? 'indexed' : 'failed',
          ragChunkCount: indexResult.chunkCount,
          ragIndexedAt: indexResult.indexedAt,
          ragEmbeddingModel: indexResult.embeddingModel,
        });
      } catch (ragError) {
        const ragMessage =
          ragError instanceof Error ? ragError.message : String(ragError);
        console.warn('[Knowly RAG] Background vector indexing deferred:', {
          documentId,
          error: ragMessage,
        });
        if (isDocumentStillPresent(documentId, doc.ownerId)) {
          knowledgeRepository.updateRagMetadata(documentId, {
            ragStatus: 'failed',
          });
        }
      }

      if (!isDocumentStillPresent(documentId, doc.ownerId)) {
        await cleanupDeletedDocumentArtifacts(documentId, doc.ownerId);
        return null;
      }

      // Extract structured Knowledge Units, Entities, Relationships & Lineage automatically
      try {
        const kiResult = await knowledgeEvolutionService.ingestDocumentKnowledge({
          ownerId: doc.ownerId,
          workspaceId: doc.workspaceId,
          documentId: doc.id,
          documentName: doc.name,
          checksumSha256: integrity.checksumSha256,
          content: normalized,
          force: false,
        });
        if (!isDocumentStillPresent(documentId, doc.ownerId)) {
          await cleanupDeletedDocumentArtifacts(documentId, doc.ownerId);
          return null;
        }
        console.info('[Knowly Knowledge] Structured knowledge ingested', kiResult);
      } catch (kiError) {
        const kiMessage =
          kiError instanceof Error ? kiError.message : String(kiError);
        console.warn('[Echo Knowledge] Background knowledge extraction deferred:', {
          documentId,
          error: kiMessage,
        });
      }

      if (!isDocumentStillPresent(documentId, doc.ownerId)) {
        await cleanupDeletedDocumentArtifacts(documentId, doc.ownerId);
        return null;
      }

      // Automatically monitor newly uploaded document for changes affecting existing premises
      try {
        const watchResult =
          await proactiveIntelligenceService.watchDocumentForPremiseChanges({
            ownerId: doc.ownerId,
            documentId: doc.id,
            force: false,
          });
        if (!isDocumentStillPresent(documentId, doc.ownerId)) {
          await cleanupDeletedDocumentArtifacts(documentId, doc.ownerId);
          return null;
        }
        if (watchResult.alertsCreated.length > 0) {
          console.info('[Echo PremiseWatch] Raised premise change alerts', {
            documentId,
            alertsCreated: watchResult.alertsCreated.length,
          });
        }
      } catch (watchError) {
        const watchMessage =
          watchError instanceof Error ? watchError.message : String(watchError);
        console.warn('[Echo PremiseWatch] Automatic premise watch deferred:', {
          documentId,
          error: watchMessage,
        });
      }
    } else if (isDocumentStillPresent(documentId, doc.ownerId)) {
      knowledgeRepository.updateRagMetadata(documentId, {
        ragStatus: 'pending',
        ragChunkCount: 0,
      });
    }

    return normalized;
  } catch (error) {
    if (!isDocumentStillPresent(documentId, doc.ownerId)) {
      await cleanupDeletedDocumentArtifacts(documentId, doc.ownerId);
      return null;
    }

    const message =
      error instanceof Error && error.message
        ? error.message
        : 'An unexpected error occurred while extracting document content.';

    console.warn('[Knowly Processing] Document extraction failed', {
      documentId,
      extension: doc.extension,
      error: message,
    });

    knowledgeRepository.updateProcessingState(documentId, {
      status: 'failed',
      processingProgress: 0,
      processingStage: 'Processing failed',
      errorMessage: message,
      extractionNotes: message,
    });
    return null;
  }
}

export function enqueueDocumentProcessing(
  documentId: string,
  ownerId?: string
): void {
  setImmediate(() => {
    void processDocumentById(documentId, ownerId);
  });
}
