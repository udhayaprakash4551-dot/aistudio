import crypto from 'crypto';
import type {
  ContentBlock,
  ExtractedDocumentContent,
  ExtractedSection,
  SectionType,
} from '../../types/extraction.ts';

export interface DocumentChunk {
  chunkId: string;
  documentId: string;
  ownerId: string;
  documentName: string;
  format: string;
  category: string;
  chunkIndex: number;
  totalChunks: number;
  text: string;
  excerpt: string;
  wordCount: number;
  charCount: number;
  sectionType: SectionType;
  sectionIndex: number;
  sectionLabel: string;
  citationLabel: string;
  pageNumber?: number;
  slideNumber?: number;
  sheetName?: string;
  rowRange?: { start: number; end: number };
  blockIds: string[];
  contentHash: string;
}

const TARGET_CHUNK_CHARS = 1000;
const MAX_CHUNK_CHARS = 1450;
const OVERLAP_CHARS = 160;
const MAX_CHUNKS_PER_DOCUMENT = 250;

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function buildCitationLabel(params: {
  sectionType: SectionType;
  sectionLabel: string;
  sectionIndex: number;
  pageNumber?: number;
  slideNumber?: number;
  sheetName?: string;
  rowRange?: { start: number; end: number };
}): string {
  const {
    sectionType,
    sectionLabel,
    sectionIndex,
    pageNumber,
    slideNumber,
    sheetName,
    rowRange,
  } = params;

  if (sectionType === 'page') {
    const pageNum = pageNumber ?? sectionIndex;
    return sectionLabel && sectionLabel.toLowerCase().includes('page')
      ? sectionLabel
      : `Page ${pageNum}`;
  }

  if (sectionType === 'slide') {
    const slideNum = slideNumber ?? sectionIndex;
    return sectionLabel && sectionLabel.toLowerCase().includes('slide')
      ? sectionLabel
      : `Slide ${slideNum}`;
  }

  if (sectionType === 'worksheet') {
    const name = sheetName || sectionLabel || `Sheet ${sectionIndex}`;
    const base = name.toLowerCase().startsWith('sheet')
      ? name
      : `Sheet "${name}"`;
    return rowRange ? `${base} (Rows ${rowRange.start}–${rowRange.end})` : base;
  }

  if (sectionType === 'image') {
    return sectionLabel || 'Scanned Image (OCR)';
  }

  return sectionLabel || `Section ${sectionIndex}`;
}

function splitLongTextWithOverlap(
  text: string,
  maxChars: number,
  overlapChars: number
): string[] {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return cleaned ? [cleaned] : [];
  }

  // Split by sentence boundaries first so chunks remain grammatically intact
  const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  const pushSlice = (piece: string) => {
    const trimmed = piece.trim();
    if (trimmed) {
      chunks.push(trimmed);
    }
  };

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        pushSlice(current);
        current = '';
      }
      // Hard word-boundary split for very long unbroken sentences/lines
      let offset = 0;
      while (offset < sentence.length) {
        let end = Math.min(sentence.length, offset + maxChars);
        if (end < sentence.length) {
          const lastSpace = sentence.lastIndexOf(' ', end);
          if (lastSpace > offset + Math.floor(maxChars * 0.5)) {
            end = lastSpace;
          }
        }
        pushSlice(sentence.slice(offset, end));
        if (end >= sentence.length) {
          break;
        }
        offset = Math.max(offset + 1, end - overlapChars);
      }
      continue;
    }

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChars) {
      current = `${current} ${sentence}`;
    } else {
      pushSlice(current);
      const tail = current.slice(-overlapChars).trim();
      const tailSpace = tail.indexOf(' ');
      const cleanOverlap =
        tailSpace > 0 && tailSpace < tail.length - 12
          ? tail.slice(tailSpace + 1)
          : '';
      current = cleanOverlap ? `${cleanOverlap} ${sentence}` : sentence;
    }
  }

  if (current) {
    pushSlice(current);
  }

  return chunks;
}

interface DraftChunk {
  text: string;
  sectionType: SectionType;
  sectionIndex: number;
  sectionLabel: string;
  pageNumber?: number;
  slideNumber?: number;
  sheetName?: string;
  rowRange?: { start: number; end: number };
  blockIds: string[];
}

function chunkTableBlock(
  block: ContentBlock,
  sectionMeta: {
    sectionType: SectionType;
    sectionIndex: number;
    sectionLabel: string;
    pageNumber?: number;
    slideNumber?: number;
    sheetName?: string;
  }
): DraftChunk[] {
  const table = block.table;
  if (!table) {
    return [];
  }

  const headerLine = table.headers.join(' | ');
  const results: DraftChunk[] = [];
  const startOffset = block.location.rowRange?.start ?? 1;

  if (table.rows.length === 0) {
    if (headerLine.trim()) {
      results.push({
        text: `Table Headers: ${headerLine}`,
        ...sectionMeta,
        rowRange: { start: startOffset, end: startOffset },
        blockIds: [block.id],
      });
    }
    return results;
  }

  let currentLines: string[] = [`Table Columns: ${headerLine}`];
  let currentChars = currentLines[0].length;
  let chunkStartRow = 1;

  for (let i = 0; i < table.rows.length; i += 1) {
    const rowNum = i + 1;
    const rowStr = `Row ${rowNum}: ${table.rows[i].join(' | ')}`;

    if (
      currentLines.length > 1 &&
      currentChars + 1 + rowStr.length > TARGET_CHUNK_CHARS
    ) {
      results.push({
        text: currentLines.join('\n'),
        ...sectionMeta,
        rowRange: {
          start: startOffset + chunkStartRow - 1,
          end: startOffset + rowNum - 2,
        },
        blockIds: [block.id],
      });
      currentLines = [`Table Columns: ${headerLine}`, rowStr];
      currentChars = currentLines[0].length + 1 + rowStr.length;
      chunkStartRow = rowNum;
    } else {
      currentLines.push(rowStr);
      currentChars += 1 + rowStr.length;
    }
  }

  if (currentLines.length > 1) {
    results.push({
      text: currentLines.join('\n'),
      ...sectionMeta,
      rowRange: {
        start: startOffset + chunkStartRow - 1,
        end: startOffset + table.rows.length - 1,
      },
      blockIds: [block.id],
    });
  }

  return results;
}

function formatBlockSegment(block: ContentBlock): string {
  if (block.type === 'heading') {
    const hashes = '#'.repeat(Math.max(1, Math.min(4, block.level ?? 2)));
    return `${hashes} ${block.text}`;
  }
  if (block.type === 'list' && Array.isArray(block.items) && block.items.length > 0) {
    return block.items.map((item) => `- ${item}`).join('\n');
  }
  return block.text;
}

/**
 * Splits structured ExtractedDocumentContent into meaningful, overlapping, citation-preserving
 * chunks suitable for Gemini embeddings and semantic vector retrieval.
 */
export function chunkExtractedDocument(params: {
  ownerId: string;
  documentName: string;
  content: ExtractedDocumentContent;
}): DocumentChunk[] {
  const { ownerId, documentName, content } = params;
  const blocksById = new Map<string, ContentBlock>(
    content.blocks.map((block) => [block.id, block])
  );

  const drafts: DraftChunk[] = [];

  const sectionsToProcess: Array<{
    section: ExtractedSection;
    blocks: ContentBlock[];
  }> = [];

  if (Array.isArray(content.sections) && content.sections.length > 0) {
    for (const section of content.sections) {
      const sectionBlocks = section.blockIds
        .map((id) => blocksById.get(id))
        .filter((b): b is ContentBlock => Boolean(b));
      if (sectionBlocks.length > 0) {
        sectionsToProcess.push({ section, blocks: sectionBlocks });
      }
    }
  }

  if (sectionsToProcess.length === 0 && content.blocks.length > 0) {
    sectionsToProcess.push({
      section: {
        id: `${content.documentId}:doc-1`,
        sectionType: 'document',
        index: 1,
        label: 'Document Body',
        wordCount: content.metadata.wordCount,
        blockIds: content.blocks.map((b) => b.id),
        warnings: [],
      },
      blocks: content.blocks,
    });
  }

  for (const { section, blocks } of sectionsToProcess) {
    const firstBlockLoc = blocks[0]?.location;
    const sectionMeta = {
      sectionType: section.sectionType,
      sectionIndex: section.index,
      sectionLabel: section.label,
      pageNumber: firstBlockLoc?.pageNumber,
      slideNumber: firstBlockLoc?.slideNumber,
      sheetName: firstBlockLoc?.sheetName,
    };

    let activeHeading = section.title || '';
    let bufferTexts: string[] = [];
    let bufferBlockIds: string[] = [];
    let bufferChars = 0;

    const flushBuffer = () => {
      if (bufferTexts.length === 0) {
        return;
      }
      const combined = bufferTexts.join('\n\n').trim();
      if (combined) {
        drafts.push({
          text: combined,
          ...sectionMeta,
          blockIds: [...bufferBlockIds],
        });
      }
      bufferTexts = [];
      bufferBlockIds = [];
      bufferChars = 0;
    };

    for (const block of blocks) {
      if (drafts.length >= MAX_CHUNKS_PER_DOCUMENT) {
        break;
      }

      if (block.type === 'table' && block.table) {
        flushBuffer();
        const tableChunks = chunkTableBlock(block, sectionMeta);
        for (const tc of tableChunks) {
          if (drafts.length >= MAX_CHUNKS_PER_DOCUMENT) {
            break;
          }
          const prefixed = activeHeading
            ? `${activeHeading}\n${tc.text}`
            : tc.text;
          drafts.push({ ...tc, text: prefixed });
        }
        continue;
      }

      if (block.type === 'heading' && block.text.trim()) {
        // Start a fresh semantic chunk on top-level headings if current buffer already has substantial text
        if (bufferChars >= Math.floor(TARGET_CHUNK_CHARS * 0.45)) {
          flushBuffer();
        }
        activeHeading = block.text.trim();
      }

      const segment = formatBlockSegment(block).trim();
      if (!segment) {
        continue;
      }

      if (segment.length > MAX_CHUNK_CHARS) {
        flushBuffer();
        const pieces = splitLongTextWithOverlap(
          segment,
          TARGET_CHUNK_CHARS,
          OVERLAP_CHARS
        );
        for (const piece of pieces) {
          if (drafts.length >= MAX_CHUNKS_PER_DOCUMENT) {
            break;
          }
          const withHeading =
            activeHeading && !piece.startsWith('#') && !piece.startsWith(activeHeading)
              ? `${activeHeading}\n${piece}`
              : piece;
          drafts.push({
            text: withHeading,
            ...sectionMeta,
            blockIds: [block.id],
          });
        }
        continue;
      }

      if (
        bufferTexts.length > 0 &&
        bufferChars + 2 + segment.length > TARGET_CHUNK_CHARS
      ) {
        // Preserve brief tail overlap across adjacent narrative chunks in the same section
        const previousCombined = bufferTexts.join('\n\n');
        flushBuffer();
        const overlapTail = previousCombined.slice(-OVERLAP_CHARS).trim();
        const boundaryIdx = overlapTail.indexOf(' ');
        const cleanOverlap =
          boundaryIdx > 0 && boundaryIdx < overlapTail.length - 16
            ? overlapTail.slice(boundaryIdx + 1)
            : '';
        if (cleanOverlap) {
          bufferTexts.push(cleanOverlap);
          bufferChars += cleanOverlap.length;
        }
      }

      bufferTexts.push(segment);
      bufferBlockIds.push(block.id);
      bufferChars += segment.length + 2;
    }

    flushBuffer();
    if (drafts.length >= MAX_CHUNKS_PER_DOCUMENT) {
      break;
    }
  }

  const totalChunks = drafts.length;
  return drafts.map((draft, idx) => {
    const citationLabel = buildCitationLabel({
      sectionType: draft.sectionType,
      sectionLabel: draft.sectionLabel,
      sectionIndex: draft.sectionIndex,
      pageNumber: draft.pageNumber,
      slideNumber: draft.slideNumber,
      sheetName: draft.sheetName,
      rowRange: draft.rowRange,
    });

    const cleanExcerpt = draft.text
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);

    const contentHash = crypto
      .createHash('sha256')
      .update(`${content.documentId}|${idx}|${citationLabel}|${draft.text}`)
      .digest('hex')
      .slice(0, 24);

    return {
      chunkId: `${content.documentId}:c${idx}`,
      documentId: content.documentId,
      ownerId,
      documentName,
      format: content.format,
      category: content.category,
      chunkIndex: idx,
      totalChunks,
      text: draft.text,
      excerpt: cleanExcerpt,
      wordCount: countWords(draft.text),
      charCount: draft.text.length,
      sectionType: draft.sectionType,
      sectionIndex: draft.sectionIndex,
      sectionLabel: draft.sectionLabel,
      citationLabel,
      ...(draft.pageNumber !== undefined ? { pageNumber: draft.pageNumber } : {}),
      ...(draft.slideNumber !== undefined ? { slideNumber: draft.slideNumber } : {}),
      ...(draft.sheetName !== undefined ? { sheetName: draft.sheetName } : {}),
      ...(draft.rowRange !== undefined ? { rowRange: draft.rowRange } : {}),
      blockIds: draft.blockIds,
      contentHash,
    };
  });
}
