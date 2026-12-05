import { AppError } from '../../middleware/errorHandler.ts';
import type {
  ContentBlock,
  ExtractedDocumentContent,
  ExtractedSection,
} from '../../types/extraction.ts';
import {
  knowledgeRepository,
  type ServerDocumentRecord,
} from '../documentStore.ts';

export interface FallbackExtractedDocumentInput {
  documentId: string;
  documentName: string;
  content: ExtractedDocumentContent;
}

export interface GroundedDocumentContext {
  documentId: string;
  documentName: string;
  category: string;
  format: string;
  wordCount: number;
  sectionCount: number;
  contextText: string;
  sectionLabels: string[];
  truncated: boolean;
}

export interface BuiltContextBundle {
  documents: GroundedDocumentContext[];
  combinedPromptContext: string;
  totalChars: number;
  truncatedAny: boolean;
}

const MAX_DOCUMENTS_PER_REQUEST = 10;
const MAX_TOTAL_CONTEXT_CHARS = 92_000;
const MAX_BLOCK_CHARS = 4_500;
const MAX_TABLE_ROWS_IN_CONTEXT = 40;

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'are',
  'but',
  'not',
  'you',
  'all',
  'can',
  'had',
  'her',
  'was',
  'one',
  'our',
  'out',
  'has',
  'have',
  'been',
  'were',
  'they',
  'this',
  'that',
  'with',
  'from',
  'what',
  'when',
  'where',
  'which',
  'who',
  'how',
  'why',
  'does',
  'did',
  'about',
  'into',
  'your',
  'there',
  'their',
  'will',
  'would',
  'could',
  'should',
  'please',
  'tell',
  'explain',
  'give',
  'show',
  'list',
  'summarize',
]);

function normalizeForDedup(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function tokenizeQuery(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
  const unique = new Set<string>();
  for (const token of matches) {
    if (!STOP_WORDS.has(token)) {
      unique.add(token);
    }
  }
  return Array.from(unique);
}

function formatBlockForPrompt(block: ContentBlock): string {
  const loc = block.location?.sectionLabel
    ? `[${block.location.sectionLabel}] `
    : '';

  if (block.type === 'table' && block.table) {
    const headers = block.table.headers.join(' | ');
    const rows = block.table.rows
      .slice(0, MAX_TABLE_ROWS_IN_CONTEXT)
      .map((row) => row.join(' | '))
      .join('\n');
    const omitted =
      block.table.rows.length > MAX_TABLE_ROWS_IN_CONTEXT
        ? `\n... (${block.table.rows.length - MAX_TABLE_ROWS_IN_CONTEXT} additional rows omitted)`
        : '';
    const tableStr = `${loc}Table:\n${headers}\n${rows}${omitted}`;
    return tableStr.slice(0, MAX_BLOCK_CHARS);
  }

  if (block.type === 'list' && Array.isArray(block.items) && block.items.length > 0) {
    const listText = block.items
      .slice(0, 60)
      .map((item) => `- ${item}`)
      .join('\n');
    return `${loc}${listText}`.slice(0, MAX_BLOCK_CHARS);
  }

  if (block.type === 'heading') {
    const prefix = '#'.repeat(Math.max(1, Math.min(4, block.level ?? 2)));
    return `${loc}${prefix} ${block.text}`.slice(0, MAX_BLOCK_CHARS);
  }

  return `${loc}${block.text}`.slice(0, MAX_BLOCK_CHARS);
}

interface SectionRenderUnit {
  sectionLabel: string;
  sectionIndex: number;
  title?: string;
  text: string;
  relevanceScore: number;
}

function buildSectionUnits(
  content: ExtractedDocumentContent,
  queryTokens: string[],
  rawQueryLower: string
): SectionRenderUnit[] {
  const blocksById = new Map<string, ContentBlock>(
    content.blocks.map((block) => [block.id, block])
  );
  const seenBlockHashes = new Set<string>();

  const renderBlocks = (blocks: ContentBlock[]): string => {
    const lines: string[] = [];
    for (const block of blocks) {
      const formatted = formatBlockForPrompt(block).trim();
      if (!formatted) {
        continue;
      }
      const dedupKey = normalizeForDedup(formatted);
      if (dedupKey.length > 24 && seenBlockHashes.has(dedupKey)) {
        continue;
      }
      seenBlockHashes.add(dedupKey);
      lines.push(formatted);
    }
    return lines.join('\n\n');
  };

  const scoreText = (text: string, title?: string): number => {
    if (queryTokens.length === 0) {
      return 1;
    }
    const lower = text.toLowerCase();
    const titleLower = (title ?? '').toLowerCase();
    let score = 0;

    if (rawQueryLower.length >= 6 && lower.includes(rawQueryLower)) {
      score += 12;
    }

    for (const token of queryTokens) {
      if (titleLower.includes(token)) {
        score += 5;
      }
      let idx = lower.indexOf(token);
      let hits = 0;
      while (idx !== -1 && hits < 6) {
        hits += 1;
        idx = lower.indexOf(token, idx + token.length);
      }
      score += hits * 2;
    }

    return score;
  };

  if (Array.isArray(content.sections) && content.sections.length > 0) {
    const units: SectionRenderUnit[] = [];
    for (const section of content.sections as ExtractedSection[]) {
      const sectionBlocks = section.blockIds
        .map((id) => blocksById.get(id))
        .filter((b): b is ContentBlock => Boolean(b));

      const body = renderBlocks(sectionBlocks);
      if (!body) {
        continue;
      }

      const header = section.title
        ? `--- ${section.label}: ${section.title} ---`
        : `--- ${section.label} ---`;
      const combined = `${header}\n${body}`;

      units.push({
        sectionLabel: section.label,
        sectionIndex: section.index,
        title: section.title,
        text: combined,
        relevanceScore: scoreText(combined, section.title),
      });
    }
    if (units.length > 0) {
      return units;
    }
  }

  // Fallback if blocks exist without sections
  const body = renderBlocks(content.blocks);
  if (!body) {
    return [];
  }
  return [
    {
      sectionLabel: 'Document',
      sectionIndex: 1,
      text: `--- Document ---\n${body}`,
      relevanceScore: scoreText(body),
    },
  ];
}

function fitUnitsWithinBudget(
  units: SectionRenderUnit[],
  charBudget: number,
  mode: 'full_coverage' | 'query_focused'
): { text: string; sectionLabels: string[]; truncated: boolean } {
  const fullJoined = units.map((u) => u.text).join('\n\n');
  if (fullJoined.length <= charBudget) {
    return {
      text: fullJoined,
      sectionLabels: units.map((u) => u.sectionLabel),
      truncated: false,
    };
  }

  if (mode === 'query_focused') {
    // Select highest-scoring sections first, then restore document reading order
    const ranked = [...units].sort((a, b) => {
      if (b.relevanceScore !== a.relevanceScore) {
        return b.relevanceScore - a.relevanceScore;
      }
      return a.sectionIndex - b.sectionIndex;
    });

    const chosen: SectionRenderUnit[] = [];
    let used = 0;

    // Always include opening section for document framing if budget allows
    const firstUnit = units[0];
    if (firstUnit && firstUnit.text.length <= Math.floor(charBudget * 0.35)) {
      chosen.push(firstUnit);
      used += firstUnit.text.length + 2;
    }

    for (const unit of ranked) {
      if (chosen.some((c) => c.sectionIndex === unit.sectionIndex)) {
        continue;
      }
      if (used + unit.text.length + 2 <= charBudget) {
        chosen.push(unit);
        used += unit.text.length + 2;
      } else if (chosen.length === 0) {
        chosen.push({
          ...unit,
          text: `${unit.text.slice(0, Math.max(500, charBudget - 60))}\n[... section truncated to fit context budget]`,
        });
        break;
      }
    }

    chosen.sort((a, b) => a.sectionIndex - b.sectionIndex);
    return {
      text: chosen.map((c) => c.text).join('\n\n'),
      sectionLabels: chosen.map((c) => c.sectionLabel),
      truncated: true,
    };
  }

  // Full coverage mode (summarization / notes / topics / definitions):
  // Distribute budget across all sections so every chapter/page/slide gets representation.
  const perSectionBudget = Math.max(
    600,
    Math.floor((charBudget - units.length * 40) / Math.max(1, units.length))
  );
  const rendered: string[] = [];
  const labels: string[] = [];
  let used = 0;

  for (const unit of units) {
    const remaining = charBudget - used;
    if (remaining < 250) {
      break;
    }
    const sliceLimit = Math.min(perSectionBudget, remaining);
    const snippet =
      unit.text.length <= sliceLimit
        ? unit.text
        : `${unit.text.slice(0, sliceLimit - 45)}\n[... section excerpt truncated]`;
    rendered.push(snippet);
    labels.push(unit.sectionLabel);
    used += snippet.length + 2;
  }

  return {
    text: rendered.join('\n\n'),
    sectionLabels: labels,
    truncated: true,
  };
}

export function sanitizeFallbackDocuments(
  raw: unknown
): Map<string, FallbackExtractedDocumentInput> {
  const map = new Map<string, FallbackExtractedDocumentInput>();
  if (!Array.isArray(raw)) {
    return map;
  }

  for (const entry of raw.slice(0, MAX_DOCUMENTS_PER_REQUEST)) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const candidate = entry as Partial<FallbackExtractedDocumentInput>;
    if (
      typeof candidate.documentId === 'string' &&
      typeof candidate.documentName === 'string' &&
      candidate.content &&
      typeof candidate.content === 'object' &&
      Array.isArray(candidate.content.blocks)
    ) {
      map.set(candidate.documentId, {
        documentId: candidate.documentId.trim(),
        documentName: candidate.documentName.trim().slice(0, 180),
        content: candidate.content,
      });
    }
  }
  return map;
}

/**
 * Resolves owner-scoped extracted document content, deduplicates document IDs,
 * validates non-empty extracted text, and applies token-safe context budgeting.
 */
export function buildGroundedContext(options: {
  ownerId: string;
  rawDocumentIds: unknown;
  queryText?: string;
  mode: 'full_coverage' | 'query_focused';
  fallbackDocuments?: Map<string, FallbackExtractedDocumentInput>;
}): BuiltContextBundle {
  const { ownerId, rawDocumentIds, queryText = '', mode, fallbackDocuments } =
    options;

  if (!Array.isArray(rawDocumentIds) || rawDocumentIds.length === 0) {
    throw new AppError(
      'Select at least one processed document to run AI analysis.',
      400,
      'NO_DOCUMENTS_SELECTED'
    );
  }

  // Deduplicate document IDs preserving selection order
  const uniqueIds = Array.from(
    new Set(
      rawDocumentIds
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter(Boolean)
    )
  ).slice(0, MAX_DOCUMENTS_PER_REQUEST);

  if (uniqueIds.length === 0) {
    throw new AppError(
      'Select at least one valid document to continue.',
      400,
      'NO_DOCUMENTS_SELECTED'
    );
  }

  interface ResolvedDocEntry {
    documentId: string;
    documentName: string;
    content: ExtractedDocumentContent;
    serverDoc?: ServerDocumentRecord;
  }

  const resolved: ResolvedDocEntry[] = [];
  const processingNames: string[] = [];
  const failedNames: string[] = [];
  const missingIds: string[] = [];
  const emptyNames: string[] = [];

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
      resolved.push({
        documentId: serverDoc.id,
        documentName: serverDoc.name,
        content,
        serverDoc,
      });
      continue;
    }

    // Fallback for documents persisted in Firestore when backend disk cache was reset
    const fallback = fallbackDocuments?.get(id);
    if (fallback) {
      if (!fallback.content.blocks || fallback.content.blocks.length === 0) {
        emptyNames.push(fallback.documentName);
        continue;
      }
      resolved.push({
        documentId: fallback.documentId,
        documentName: fallback.documentName,
        content: fallback.content,
      });
      continue;
    }

    missingIds.push(id);
  }

  if (resolved.length === 0) {
    if (processingNames.length > 0) {
      throw new AppError(
        `Selected document(s) are still being processed (${processingNames.join(', ')}). Wait for extraction to finish and try again.`,
        409,
        'DOCUMENTS_STILL_PROCESSING'
      );
    }
    if (failedNames.length > 0) {
      throw new AppError(
        `Extraction failed for selected document(s) (${failedNames.join(', ')}). Retry extraction before running AI analysis.`,
        422,
        'DOCUMENTS_EXTRACTION_FAILED'
      );
    }
    if (emptyNames.length > 0) {
      throw new AppError(
        `No readable text content was extracted from ${emptyNames.join(', ')}. Upload a document containing text or legible scan content.`,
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

  const queryTokens = tokenizeQuery(queryText);
  const rawQueryLower = queryText.trim().toLowerCase();

  // Dedup identical document checksums across selected docs so duplicate uploads aren't sent twice
  const seenChecksums = new Set<string>();
  const dedupedResolved: ResolvedDocEntry[] = [];
  for (const item of resolved) {
    const checksum = item.content.metadata?.checksumSha256;
    if (checksum && seenChecksums.has(checksum)) {
      continue;
    }
    if (checksum) {
      seenChecksums.add(checksum);
    }
    dedupedResolved.push(item);
  }

  const perDocBudget = Math.max(
    4_000,
    Math.floor(MAX_TOTAL_CONTEXT_CHARS / dedupedResolved.length)
  );

  const groundedDocs: GroundedDocumentContext[] = [];
  const promptBlocks: string[] = [];
  let totalChars = 0;
  let truncatedAny = false;

  for (let i = 0; i < dedupedResolved.length; i += 1) {
    const entry = dedupedResolved[i];
    const units = buildSectionUnits(entry.content, queryTokens, rawQueryLower);
    if (units.length === 0) {
      continue;
    }

    const fitted = fitUnitsWithinBudget(units, perDocBudget, mode);
    if (fitted.truncated) {
      truncatedAny = true;
    }

    const docContext: GroundedDocumentContext = {
      documentId: entry.documentId,
      documentName: entry.documentName,
      category: entry.content.category,
      format: entry.content.format,
      wordCount: entry.content.metadata?.wordCount ?? 0,
      sectionCount: entry.content.sections?.length ?? units.length,
      contextText: fitted.text,
      sectionLabels: fitted.sectionLabels,
      truncated: fitted.truncated,
    };

    const xmlBlock = [
      `<document index="${i + 1}" id="${docContext.documentId}" name="${docContext.documentName.replace(/"/g, "'")}" format="${docContext.format}" sections="${docContext.sectionCount}" truncated="${docContext.truncated}">`,
      docContext.contextText,
      `</document>`,
    ].join('\n');

    groundedDocs.push(docContext);
    promptBlocks.push(xmlBlock);
    totalChars += xmlBlock.length;
  }

  if (groundedDocs.length === 0) {
    throw new AppError(
      'Selected documents contain no extractable text content for AI analysis.',
      422,
      'EMPTY_EXTRACTED_CONTENT'
    );
  }

  return {
    documents: groundedDocs,
    combinedPromptContext: promptBlocks.join('\n\n'),
    totalChars,
    truncatedAny,
  };
}
