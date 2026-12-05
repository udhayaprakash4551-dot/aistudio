import fs from 'fs';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type {
  DocumentExtractor,
  DocumentExtractorContext,
  RawBlockDraft,
  RawExtractionOutput,
  RawSectionDraft,
} from '../../../types/extraction.ts';
import { cleanSingleLine } from '../normalizationService.ts';
import { encodeRawImageToPng, recognizeImageBuffer } from '../ocrService.ts';

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  fontSize: number;
  hasEOL: boolean;
}

interface PdfImageObject {
  width?: number;
  height?: number;
  data?: Uint8Array | Uint8ClampedArray;
  kind?: number;
}

function reconstructLinesFromItems(
  rawItems: unknown[]
): Array<{ text: string; fontSize: number; y: number }> {
  const positioned: PositionedTextItem[] = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object' || !('str' in item)) {
      continue;
    }
    const candidate = item as {
      str?: unknown;
      transform?: unknown;
      height?: unknown;
      hasEOL?: unknown;
    };
    if (typeof candidate.str !== 'string') {
      continue;
    }
    const transform = Array.isArray(candidate.transform)
      ? candidate.transform
      : [1, 0, 0, 12, 0, 0];
    const x = typeof transform[4] === 'number' ? transform[4] : 0;
    const y = typeof transform[5] === 'number' ? transform[5] : 0;
    const fontSize =
      typeof candidate.height === 'number' && candidate.height > 0
        ? candidate.height
        : Math.hypot(
            typeof transform[0] === 'number' ? transform[0] : 12,
            typeof transform[1] === 'number' ? transform[1] : 0
          ) || 12;

    if (!candidate.str.trim() && !candidate.hasEOL) {
      continue;
    }

    positioned.push({
      str: candidate.str,
      x,
      y,
      fontSize,
      hasEOL: Boolean(candidate.hasEOL),
    });
  }

  if (positioned.length === 0) {
    return [];
  }

  // Group items into visual lines by Y proximity (descending Y = top to bottom in PDF coords)
  positioned.sort((a, b) => {
    if (Math.abs(b.y - a.y) > Math.max(a.fontSize, b.fontSize) * 0.45) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  const lines: Array<{
    y: number;
    fontSize: number;
    parts: Array<{ x: number; text: string }>;
  }> = [];

  for (const item of positioned) {
    const currentLine = lines[lines.length - 1];
    const tolerance = Math.max(item.fontSize * 0.45, 3);
    if (currentLine && Math.abs(currentLine.y - item.y) <= tolerance) {
      currentLine.parts.push({ x: item.x, text: item.str });
      currentLine.fontSize = Math.max(currentLine.fontSize, item.fontSize);
    } else {
      lines.push({
        y: item.y,
        fontSize: item.fontSize,
        parts: [{ x: item.x, text: item.str }],
      });
    }
  }

  return lines
    .map((line) => {
      line.parts.sort((a, b) => a.x - b.x);
      const joined = line.parts
        .map((p) => p.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      return { text: joined, fontSize: line.fontSize, y: line.y };
    })
    .filter((line) => line.text.length > 0);
}

function buildBlocksFromPdfLines(
  lines: Array<{ text: string; fontSize: number; y: number }>
): RawBlockDraft[] {
  if (lines.length === 0) {
    return [];
  }

  const fontSizes = lines.map((l) => l.fontSize).sort((a, b) => a - b);
  const medianFont = fontSizes[Math.floor(fontSizes.length / 2)] || 12;

  const blocks: RawBlockDraft[] = [];
  let paragraphLines: string[] = [];
  let listItems: string[] = [];
  let previousY: number | null = null;

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({
        type: 'paragraph',
        text: paragraphLines.join(' ').trim(),
      });
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({
        type: 'list',
        items: [...listItems],
      });
      listItems = [];
    }
  };

  for (const line of lines) {
    const cleaned = cleanSingleLine(line.text);
    if (!cleaned) {
      continue;
    }

    const isHeading =
      line.fontSize >= medianFont * 1.25 &&
      cleaned.length <= 140 &&
      !/[.!?]$/.test(cleaned);
    const bulletMatch = cleaned.match(/^(?:[•◦▪\-*]|\d+[.)])\s+(.+)$/);

    if (isHeading) {
      flushParagraph();
      flushList();
      const level = line.fontSize >= medianFont * 1.6 ? 1 : 2;
      blocks.push({
        type: 'heading',
        level,
        text: cleaned,
      });
      previousY = line.y;
      continue;
    }

    if (bulletMatch) {
      flushParagraph();
      listItems.push(bulletMatch[1].trim());
      previousY = line.y;
      continue;
    }

    flushList();
    if (
      previousY !== null &&
      Math.abs(previousY - line.y) > medianFont * 1.9 &&
      paragraphLines.length > 0
    ) {
      flushParagraph();
    }
    paragraphLines.push(cleaned);
    previousY = line.y;
  }

  flushParagraph();
  flushList();

  return blocks;
}

async function resolvePdfObj(
  objs: { get: (name: string, cb?: (data: unknown) => void) => unknown; has?: (name: string) => boolean },
  name: string
): Promise<PdfImageObject | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 1500);
    try {
      if (objs.has && objs.has(name)) {
        clearTimeout(timer);
        resolve((objs.get(name) as PdfImageObject) ?? null);
        return;
      }
      objs.get(name, (data: unknown) => {
        clearTimeout(timer);
        resolve((data as PdfImageObject) ?? null);
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

async function extractEmbeddedImagesFromPdfPage(page: {
  getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }>;
  objs: { get: (name: string, cb?: (data: unknown) => void) => unknown; has?: (name: string) => boolean };
}): Promise<Buffer[]> {
  const pngBuffers: Buffer[] = [];
  const opList = await page.getOperatorList();
  const seenNames = new Set<string>();

  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];

    if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintImageXObjectRepeat
    ) {
      const objName = typeof args?.[0] === 'string' ? args[0] : null;
      if (!objName || seenNames.has(objName)) {
        continue;
      }
      seenNames.add(objName);

      const imgObj = await resolvePdfObj(page.objs, objName);
      if (
        imgObj &&
        imgObj.width &&
        imgObj.height &&
        imgObj.data &&
        imgObj.width >= 32 &&
        imgObj.height >= 32
      ) {
        try {
          const png = encodeRawImageToPng(
            imgObj.width,
            imgObj.height,
            imgObj.data,
            imgObj.kind ?? 2
          );
          pngBuffers.push(png);
        } catch {
          // Skip unsupported image encoding gracefully
        }
      }
    } else if (fn === OPS.paintInlineImageXObject) {
      const inlineImg = args?.[0] as PdfImageObject | undefined;
      if (
        inlineImg &&
        inlineImg.width &&
        inlineImg.height &&
        inlineImg.data &&
        inlineImg.width >= 32 &&
        inlineImg.height >= 32
      ) {
        try {
          const png = encodeRawImageToPng(
            inlineImg.width,
            inlineImg.height,
            inlineImg.data,
            inlineImg.kind ?? 2
          );
          pngBuffers.push(png);
        } catch {
          // Skip unsupported inline image encoding gracefully
        }
      }
    }
  }

  return pngBuffers;
}

export const pdfExtractor: DocumentExtractor = {
  name: 'pdfjs-dist + tesseract-ocr-fallback',
  supportedExtensions: ['.pdf'],

  async extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput> {
    ctx.onProgress(15, 'Loading PDF document structure');
    const fileBuffer = await fs.promises.readFile(ctx.filePath);
    const data = new Uint8Array(fileBuffer);

    const loadingTask = getDocument({
      data,
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });

    const pdf = await loadingTask.promise;

    try {
      const numPages = pdf.numPages;
      const metaResult = await pdf.getMetadata().catch(() => null);
      const info = (metaResult?.info ?? {}) as Record<string, unknown>;

      const sections: RawSectionDraft[] = [];
      const warnings: string[] = [];

      for (let pageNumber = 1; pageNumber <= numPages; pageNumber += 1) {
        const pagePct = Math.min(88, 20 + Math.round((pageNumber / numPages) * 65));
        ctx.onProgress(pagePct, `Extracting PDF page ${pageNumber} of ${numPages}`);

        const page = await pdf.getPage(pageNumber);
        const textContent = await page.getTextContent();
        const lines = reconstructLinesFromItems(textContent.items as unknown[]);
        const textBlocks = buildBlocksFromPdfLines(lines);
        const selectableChars = textBlocks.reduce(
          (sum, blk) => sum + (blk.text?.length ?? 0),
          0
        );

        const pageWarnings: string[] = [];
        let pageOcrUsed = false;
        let pageOcrConfidence: number | undefined;
        let finalBlocks = textBlocks;

        // Scanned PDF fallback: if page has minimal selectable text, inspect embedded images & run OCR
        if (selectableChars < 20) {
          ctx.onProgress(
            pagePct,
            `Page ${pageNumber} has no selectable text — checking embedded scans for OCR`
          );
          const embeddedImages = await extractEmbeddedImagesFromPdfPage(page);

          if (embeddedImages.length > 0) {
            const ocrBlocks: RawBlockDraft[] = [];
            const confidences: number[] = [];

            for (let imgIdx = 0; imgIdx < embeddedImages.length; imgIdx += 1) {
              try {
                const ocr = await recognizeImageBuffer(
                  embeddedImages[imgIdx],
                  `PDF page ${pageNumber} image ${imgIdx + 1}`
                );
                pageOcrUsed = true;
                if (ocr.confidence > 0) {
                  confidences.push(ocr.confidence);
                }
                pageWarnings.push(...ocr.warnings);
                for (const paragraph of ocr.paragraphs) {
                  ocrBlocks.push({
                    type: 'ocr_text',
                    text: paragraph,
                    confidence: ocr.confidence,
                  });
                }
              } catch (ocrErr) {
                pageWarnings.push(
                  `OCR fallback failed on page ${pageNumber}: ${
                    ocrErr instanceof Error ? ocrErr.message : 'Unknown OCR error'
                  }`
                );
              }
            }

            if (ocrBlocks.length > 0) {
              finalBlocks = [...textBlocks, ...ocrBlocks];
              pageOcrConfidence =
                confidences.length > 0
                  ? confidences.reduce((a, b) => a + b, 0) / confidences.length
                  : undefined;
              pageWarnings.unshift(
                `Page ${pageNumber} contained scanned imagery; extracted text via OCR fallback.`
              );
            }
          } else if (selectableChars === 0) {
            pageWarnings.push(
              `Page ${pageNumber} contains no extractable text or raster scan images.`
            );
          }
        }

        const firstHeading = finalBlocks.find((b) => b.type === 'heading')?.text;
        sections.push({
          sectionType: 'page',
          index: pageNumber,
          label: `Page ${pageNumber}`,
          title: firstHeading,
          pageNumber,
          ocrUsed: pageOcrUsed,
          ocrConfidence: pageOcrConfidence,
          warnings: pageWarnings,
          blocks: finalBlocks,
        });

        page.cleanup();
      }

      if (sections.every((sec) => sec.blocks.length === 0)) {
        warnings.push(
          'No text content could be extracted from any page of this PDF.'
        );
      }

      return {
        extractorName: this.name,
        metadata: {
          title:
            typeof info.Title === 'string' && info.Title.trim()
              ? info.Title.trim()
              : undefined,
          author:
            typeof info.Author === 'string' && info.Author.trim()
              ? info.Author.trim()
              : undefined,
          subject:
            typeof info.Subject === 'string' && info.Subject.trim()
              ? info.Subject.trim()
              : undefined,
          pageCount: numPages,
        },
        sections,
        warnings,
      };
    } finally {
      await loadingTask.destroy();
    }
  },
};
