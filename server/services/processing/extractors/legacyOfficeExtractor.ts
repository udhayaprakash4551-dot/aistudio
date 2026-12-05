import fs from 'fs';
import { parse } from 'node-html-parser';
import type {
  DocumentExtractor,
  DocumentExtractorContext,
  RawBlockDraft,
  RawExtractionOutput,
} from '../../../types/extraction.ts';
import { cleanSingleLine } from '../normalizationService.ts';
import { docxExtractor } from './docxExtractor.ts';
import { pptxExtractor } from './pptxExtractor.ts';

const OLE_METADATA_NOISE = new Set([
  'root entry',
  'worddocument',
  '1table',
  '0table',
  'data',
  'summaryinformation',
  'documentsummaryinformation',
  'compobj',
  'powerpoint document',
  'current user',
  'pictures',
  'microsoft office word',
  'microsoft office powerpoint',
  'normal.dotm',
  'normal.dot',
  'times new roman',
  'calibri',
  'arial',
  'cambria',
  'heading 1',
  'heading 2',
  'default paragraph font',
  'table normal',
  'no list',
]);

function isZipSignature(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05)
  );
}

function stripRtfToParagraphs(raw: string): string[] {
  // Remove binary/header groups like fonttbl, colortbl, stylesheet, pict
  const withoutGroups = raw
    .replace(/\{\\\*(?:[^{}]|\{[^{}]*\})*\}/g, ' ')
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|header|footer)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi, ' ');

  const decoded = withoutGroups
    .replace(/\\par\b/g, '\n')
    .replace(/\\line\b/g, '\n')
    .replace(/\\tab\b/g, '\t')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16))
    )
    .replace(/\\u(-?\d+)\??/g, (_, code: string) => {
      const num = Number.parseInt(code, 10);
      return String.fromCharCode(num < 0 ? num + 65536 : num);
    })
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '');

  return decoded
    .split(/\r?\n/)
    .map((line) => cleanSingleLine(line))
    .filter((line) => line.length >= 2);
}

function extractReadableStringsFromOleBinary(buffer: Buffer): string[] {
  const candidates: string[] = [];

  // 1. Scan UTF-16LE runs (used natively by Word 97-2003 and PowerPoint 97-2003 Unicode text atoms)
  const utf16Text = buffer.toString('utf16le');
  const utf16Runs = utf16Text.match(/[\u0020-\u007e\u00a0-\u024f\n\r\t]{8,}/g) ?? [];
  for (const run of utf16Runs) {
    for (const piece of run.split(/[\r\n]+/)) {
      const cleaned = cleanSingleLine(piece);
      if (isMeaningfulTextLine(cleaned)) {
        candidates.push(cleaned);
      }
    }
  }

  // 2. Scan printable ASCII / Latin-1 runs (used by older BIFF/DOC/PPT ANSI text blocks)
  const latinText = buffer.toString('latin1');
  const asciiRuns = latinText.match(/[A-Za-z0-9 ,.;:!?'"()\-/&$%@#+=]{10,}/g) ?? [];
  for (const run of asciiRuns) {
    const cleaned = cleanSingleLine(run);
    if (isMeaningfulTextLine(cleaned)) {
      candidates.push(cleaned);
    }
  }

  // Deduplicate while preserving order
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const line of candidates) {
    const key = line.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(line);
    if (unique.length >= 400) {
      break;
    }
  }

  return unique;
}

function isMeaningfulTextLine(line: string): boolean {
  if (line.length < 4) {
    return false;
  }
  const lower = line.toLowerCase();
  if (OLE_METADATA_NOISE.has(lower)) {
    return false;
  }
  if (/^(mso|ole|bjbj|word\.document|powerpoint\.show|xml|urn:schemas)/i.test(lower)) {
    return false;
  }
  const alphaCount = (line.match(/[A-Za-z]/g) ?? []).length;
  if (alphaCount < 3 || alphaCount / line.length < 0.35) {
    return false;
  }
  // Reject dense repeated garbage characters
  if (/(.)\1{6,}/.test(line)) {
    return false;
  }
  return true;
}

/**
 * Extracts structured content from legacy Microsoft Office formats (.doc, .ppt)
 * across OpenXML-renamed, RTF, HTML-exported, and binary OLE2/CFBF files so
 * valid Office uploads never return null content.
 */
export const legacyOfficeExtractor: DocumentExtractor = {
  name: 'legacy-office-extractor',
  supportedExtensions: ['.doc', '.ppt'],

  async extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput> {
    const ext = ctx.extension.toLowerCase();
    ctx.onProgress(18, `Inspecting ${ext.toUpperCase()} document structure`);
    const buffer = await fs.promises.readFile(ctx.filePath);

    // Case 1: Modern OpenXML ZIP file saved with legacy .doc/.ppt extension
    if (isZipSignature(buffer)) {
      const delegate = ext === '.doc' ? docxExtractor : pptxExtractor;
      const result = await delegate.extract(ctx);
      return {
        ...result,
        extractorName: `${this.name}->${result.extractorName}`,
        warnings: [
          ...(result.warnings ?? []),
          `Detected modern OpenXML structure inside ${ext.toUpperCase()} file and extracted using ${result.extractorName}.`,
        ],
      };
    }

    const headText = buffer.subarray(0, 1024).toString('utf8').trimStart();
    const blocks: RawBlockDraft[] = [];
    const warnings: string[] = [];

    // Case 2: RTF saved as .doc
    if (headText.startsWith('{\\rtf')) {
      ctx.onProgress(55, 'Parsing RTF content inside legacy DOC file');
      const paragraphs = stripRtfToParagraphs(buffer.toString('latin1'));
      for (const p of paragraphs) {
        blocks.push({ type: 'paragraph', text: p });
      }
      warnings.push('Extracted content from RTF-formatted .DOC document.');
    }
    // Case 3: HTML saved as .doc or .ppt
    else if (
      /^<!doctype\s+html/i.test(headText) ||
      /^<html/i.test(headText) ||
      headText.toLowerCase().includes('<body')
    ) {
      ctx.onProgress(55, 'Parsing HTML-formatted legacy Office file');
      const root = parse(buffer.toString('utf8'));
      const textNodes = root.querySelectorAll('h1, h2, h3, h4, p, li, tr');
      for (const el of textNodes) {
        const text = cleanSingleLine(el.textContent ?? '');
        if (!text) {
          continue;
        }
        const tag = el.tagName?.toLowerCase();
        if (tag && /^h[1-4]$/.test(tag)) {
          blocks.push({
            type: 'heading',
            level: Number.parseInt(tag.slice(1), 10),
            text,
          });
        } else {
          blocks.push({ type: 'paragraph', text });
        }
      }
      if (blocks.length === 0) {
        const fallback = cleanSingleLine(root.textContent ?? '');
        if (fallback) {
          blocks.push({ type: 'paragraph', text: fallback });
        }
      }
      warnings.push(`Extracted content from HTML-encoded ${ext.toUpperCase()} file.`);
    }
    // Case 4: Binary OLE2 / CFBF or plain text legacy .doc / .ppt
    else {
      ctx.onProgress(55, `Extracting text runs from legacy ${ext.toUpperCase()} binary`);
      const lines = extractReadableStringsFromOleBinary(buffer);
      for (const line of lines) {
        blocks.push({ type: 'paragraph', text: line });
      }
      warnings.push(
        `Extracted readable text from legacy binary ${ext.toUpperCase()} format. Convert to ${ext === '.doc' ? '.DOCX' : '.PPTX'} for full layout and table fidelity.`
      );
    }

    if (blocks.length === 0) {
      warnings.push(
        `No readable text runs were found in this ${ext.toUpperCase()} file. Convert to ${ext === '.doc' ? '.DOCX' : '.PPTX'} if the file is encrypted or image-only.`
      );
    }

    const sectionType = ext === '.ppt' ? 'slide' : 'document';
    const title = blocks[0]?.text?.slice(0, 120);

    return {
      extractorName: this.name,
      metadata: {
        title,
        ...(ext === '.ppt' ? { slideCount: 1 } : {}),
      },
      sections: [
        {
          sectionType,
          index: 1,
          label: ext === '.ppt' ? 'Presentation Content' : 'Document Body',
          title,
          ...(ext === '.ppt' ? { slideNumber: 1 } : {}),
          warnings,
          blocks,
        },
      ],
      warnings,
    };
  },
};
