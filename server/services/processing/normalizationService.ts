import type {
  ContentBlock,
  ExtractedDocumentContent,
  ExtractedSection,
  ExtractedTable,
  RawExtractionOutput,
} from '../../types/extraction.ts';
import type { ServerFileCategory } from '../../utils/fileValidation.ts';

/**
 * Strips null bytes and control characters while preserving Unicode, tabs, and newlines.
 */
export function cleanExtractedText(input: string): string {
  return input
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function cleanSingleLine(input: string): string {
  return cleanExtractedText(input).replace(/\s+/g, ' ').trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function tableToSearchableText(table: ExtractedTable): string {
  const lines: string[] = [];
  if (table.headers.length > 0) {
    lines.push(table.headers.join(' | '));
  }
  for (const row of table.rows) {
    lines.push(row.join(' | '));
  }
  return lines.join('\n');
}

export interface NormalizeDocumentParams {
  documentId: string;
  originalFileName: string;
  extension: string;
  category: ServerFileCategory;
  checksumSha256: string;
  processingDurationMs: number;
  raw: RawExtractionOutput;
}

export function normalizeExtractionOutput(
  params: NormalizeDocumentParams
): ExtractedDocumentContent {
  const {
    documentId,
    originalFileName,
    extension,
    category,
    checksumSha256,
    processingDurationMs,
    raw,
  } = params;

  const sections: ExtractedSection[] = [];
  const blocks: ContentBlock[] = [];
  const globalWarnings = new Set<string>(raw.warnings ?? []);

  let globalOrder = 0;
  let totalWords = 0;
  let totalChars = 0;
  let ocrUsed = false;
  const ocrConfidences: number[] = [];

  for (const rawSection of raw.sections) {
    const sectionSlug = `${rawSection.sectionType}-${rawSection.index}`;
    const sectionId = `${documentId}:${sectionSlug}`;
    const sectionBlockIds: string[] = [];
    let sectionWordCount = 0;

    if (rawSection.ocrUsed) {
      ocrUsed = true;
    }
    if (
      typeof rawSection.ocrConfidence === 'number' &&
      Number.isFinite(rawSection.ocrConfidence)
    ) {
      ocrConfidences.push(rawSection.ocrConfidence);
    }

    const sectionWarnings = (rawSection.warnings ?? []).filter(Boolean);
    for (const warning of sectionWarnings) {
      globalWarnings.add(warning);
    }

    let localBlockIndex = 0;
    for (const draft of rawSection.blocks) {
      let normalizedText = '';
      let normalizedItems: string[] | undefined;
      let normalizedTable: ExtractedTable | undefined;

      if (draft.type === 'table' && draft.table) {
        const headers = draft.table.headers.map((cell) => cleanSingleLine(cell));
        const rows = draft.table.rows.map((row) =>
          row.map((cell) => cleanSingleLine(cell))
        );
        normalizedTable = {
          headers,
          rows,
          rowCount: draft.table.rowCount,
          columnCount: draft.table.columnCount,
          ...(draft.table.truncated ? { truncated: true } : {}),
        };
        normalizedText = tableToSearchableText(normalizedTable);
      } else if (draft.type === 'list' && draft.items) {
        normalizedItems = draft.items
          .map((item) => cleanSingleLine(item))
          .filter(Boolean);
        normalizedText = normalizedItems.map((item) => `- ${item}`).join('\n');
      } else {
        normalizedText = cleanExtractedText(draft.text ?? '');
      }

      if (!normalizedText && !normalizedTable) {
        continue;
      }

      const blockId = `${sectionId}:b${localBlockIndex}`;
      const blockWords = countWords(normalizedText);

      const block: ContentBlock = {
        id: blockId,
        order: globalOrder,
        type: draft.type,
        ...(draft.level ? { level: draft.level } : {}),
        text: normalizedText,
        ...(normalizedItems ? { items: normalizedItems } : {}),
        ...(normalizedTable ? { table: normalizedTable } : {}),
        ...(typeof draft.confidence === 'number'
          ? { confidence: Math.round(draft.confidence * 10) / 10 }
          : {}),
        location: {
          sectionType: rawSection.sectionType,
          sectionIndex: rawSection.index,
          sectionLabel: cleanSingleLine(rawSection.label),
          ...(rawSection.pageNumber !== undefined
            ? { pageNumber: rawSection.pageNumber }
            : {}),
          ...(rawSection.slideNumber !== undefined
            ? { slideNumber: rawSection.slideNumber }
            : {}),
          ...(rawSection.sheetName !== undefined
            ? { sheetName: rawSection.sheetName }
            : {}),
          ...(draft.rowRange ? { rowRange: draft.rowRange } : {}),
        },
        wordCount: blockWords,
      };

      blocks.push(block);
      sectionBlockIds.push(blockId);
      sectionWordCount += blockWords;
      totalWords += blockWords;
      totalChars += normalizedText.length;
      localBlockIndex += 1;
      globalOrder += 1;
    }

    sections.push({
      id: sectionId,
      sectionType: rawSection.sectionType,
      index: rawSection.index,
      label: cleanSingleLine(rawSection.label),
      ...(rawSection.title ? { title: cleanSingleLine(rawSection.title) } : {}),
      wordCount: sectionWordCount,
      blockIds: sectionBlockIds,
      ...(rawSection.ocrUsed ? { ocrUsed: true } : {}),
      ...(typeof rawSection.ocrConfidence === 'number'
        ? { ocrConfidence: Math.round(rawSection.ocrConfidence * 10) / 10 }
        : {}),
      warnings: sectionWarnings,
    });
  }

  const ocrAverageConfidence =
    ocrConfidences.length > 0
      ? Math.round(
          (ocrConfidences.reduce((sum, val) => sum + val, 0) /
            ocrConfidences.length) *
            10
        ) / 10
      : undefined;

  return {
    documentId,
    originalFileName,
    format: extension.replace(/^\./, '').toLowerCase(),
    category,
    extractorName: raw.extractorName,
    extractedAt: new Date().toISOString(),
    processingDurationMs,
    ocrUsed,
    ...(ocrAverageConfidence !== undefined ? { ocrAverageConfidence } : {}),
    metadata: {
      ...(raw.metadata ?? {}),
      wordCount: totalWords,
      characterCount: totalChars,
      blockCount: blocks.length,
      checksumSha256,
    },
    sections,
    blocks,
    warnings: Array.from(globalWarnings),
  };
}
