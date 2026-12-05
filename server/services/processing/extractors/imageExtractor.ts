import fs from 'fs';
import type {
  DocumentExtractor,
  DocumentExtractorContext,
  RawBlockDraft,
  RawExtractionOutput,
} from '../../../types/extraction.ts';
import { recognizeImageBuffer } from '../ocrService.ts';

export const imageExtractor: DocumentExtractor = {
  name: 'tesseract.js-ocr',
  supportedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],

  async extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput> {
    ctx.onProgress(20, 'Reading image bytes for OCR');
    const buffer = await fs.promises.readFile(ctx.filePath);

    ctx.onProgress(45, 'Running Tesseract.js optical character recognition');
    const ocr = await recognizeImageBuffer(buffer, ctx.originalFileName);

    const blocks: RawBlockDraft[] = ocr.paragraphs.map((paragraph) => ({
      type: 'ocr_text',
      text: paragraph,
      confidence: ocr.confidence,
    }));

    return {
      extractorName: this.name,
      metadata: {
        pageCount: 1,
      },
      sections: [
        {
          sectionType: 'image',
          index: 1,
          label: 'Image OCR',
          title: ctx.originalFileName,
          ocrUsed: true,
          ocrConfidence: ocr.confidence,
          warnings: ocr.warnings,
          blocks,
        },
      ],
      warnings: ocr.warnings,
    };
  },
};
