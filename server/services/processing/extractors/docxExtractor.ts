import fs from 'fs';
import mammoth from 'mammoth';
import { parse, type HTMLElement } from 'node-html-parser';
import type {
  DocumentExtractor,
  DocumentExtractorContext,
  RawBlockDraft,
  RawExtractionOutput,
} from '../../../types/extraction.ts';
import { cleanSingleLine } from '../normalizationService.ts';
import { loadSafeZipArchive } from '../validationService.ts';

function extractTableFromHtmlElement(tableEl: HTMLElement): RawBlockDraft | null {
  const rowElements = tableEl.querySelectorAll('tr');
  if (rowElements.length === 0) {
    return null;
  }

  const matrix: string[][] = [];
  let maxCols = 0;

  for (const tr of rowElements) {
    const cells = tr
      .querySelectorAll('th, td')
      .map((cell) => cleanSingleLine(cell.textContent ?? ''));
    if (cells.length > 0) {
      maxCols = Math.max(maxCols, cells.length);
      matrix.push(cells);
    }
  }

  if (matrix.length === 0 || maxCols === 0) {
    return null;
  }

  const padded = matrix.map((row) =>
    Array.from({ length: maxCols }, (_, idx) => row[idx] ?? '')
  );

  const firstRowHasTh = rowElements[0].querySelectorAll('th').length > 0;
  const headers =
    firstRowHasTh || padded.length > 1
      ? padded[0]
      : Array.from({ length: maxCols }, (_, idx) => `Column ${idx + 1}`);
  const rows = firstRowHasTh || padded.length > 1 ? padded.slice(1) : padded;

  return {
    type: 'table',
    table: {
      headers,
      rows,
      rowCount: rows.length,
      columnCount: maxCols,
    },
  };
}

function walkNodeIntoBlocks(
  element: HTMLElement,
  blocks: RawBlockDraft[]
): void {
  const tag = element.tagName?.toLowerCase();

  if (tag && /^h[1-6]$/.test(tag)) {
    const text = cleanSingleLine(element.textContent ?? '');
    if (text) {
      blocks.push({
        type: 'heading',
        level: Number.parseInt(tag.slice(1), 10),
        text,
      });
    }
    return;
  }

  if (tag === 'p') {
    const text = cleanSingleLine(element.textContent ?? '');
    if (text) {
      blocks.push({
        type: 'paragraph',
        text,
      });
    }
    return;
  }

  if (tag === 'ul' || tag === 'ol') {
    const items = element
      .querySelectorAll(':scope > li')
      .map((li) => cleanSingleLine(li.textContent ?? ''))
      .filter(Boolean);
    if (items.length > 0) {
      blocks.push({
        type: 'list',
        items,
      });
    }
    return;
  }

  if (tag === 'table') {
    const tableBlock = extractTableFromHtmlElement(element);
    if (tableBlock) {
      blocks.push(tableBlock);
    }
    return;
  }

  for (const child of element.childNodes) {
    if (child.nodeType === 1) {
      walkNodeIntoBlocks(child as HTMLElement, blocks);
    }
  }
}

export const docxExtractor: DocumentExtractor = {
  name: 'mammoth',
  supportedExtensions: ['.docx'],

  async extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput> {
    ctx.onProgress(20, 'Validating DOCX archive integrity');
    const buffer = await fs.promises.readFile(ctx.filePath);
    const zip = await loadSafeZipArchive(buffer);

    ctx.onProgress(50, 'Extracting DOCX headings, paragraphs, and tables');
    const blocks: RawBlockDraft[] = [];
    const warnings: string[] = [];

    try {
      const result = await mammoth.convertToHtml({ buffer });
      const root = parse(result.value || '');
      for (const child of root.childNodes) {
        if (child.nodeType === 1) {
          walkNodeIntoBlocks(child as HTMLElement, blocks);
        }
      }
      for (const msg of result.messages) {
        if (msg.type === 'warning' || msg.type === 'error') {
          warnings.push(msg.message);
        }
      }
    } catch (mammothErr) {
      warnings.push(
        `Mammoth HTML parser fallback triggered: ${mammothErr instanceof Error ? mammothErr.message : 'parse error'}`
      );
    }

    // Fallback: directly extract <w:p> / <w:t> from word/document.xml (covers text boxes & minimal OpenXML docs)
    if (blocks.length === 0) {
      const docXmlEntry =
        zip.file('word/document.xml') ??
        zip.file(
          Object.keys(zip.files).find((n) => n.toLowerCase() === 'word/document.xml') ??
            ''
        );
      if (docXmlEntry) {
        const rawXml = await docXmlEntry.async('string');
        const paraMatches = rawXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
        for (const paraXml of paraMatches) {
          const textRuns = Array.from(paraXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g))
            .map((m) => m[1])
            .join('');
          const decoded = cleanSingleLine(
            textRuns
              .replace(/&amp;/g, '&')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&quot;/g, '"')
              .replace(/&apos;/g, "'")
          );
          if (decoded) {
            blocks.push({ type: 'paragraph', text: decoded });
          }
        }
      }
    }

    if (blocks.length === 0) {
      warnings.push('No text, headings, or tables were found in this DOCX file.');
    }

    const firstHeading =
      blocks.find((b) => b.type === 'heading')?.text ?? blocks[0]?.text?.slice(0, 120);

    return {
      extractorName: this.name,
      metadata: {
        title: firstHeading,
      },
      sections: [
        {
          sectionType: 'document',
          index: 1,
          label: 'Document Body',
          title: firstHeading,
          warnings,
          blocks,
        },
      ],
      warnings,
    };
  },
};
