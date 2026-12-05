import fs from 'fs';
import type {
  DocumentExtractor,
  DocumentExtractorContext,
  RawBlockDraft,
  RawExtractionOutput,
} from '../../../types/extraction.ts';
import { cleanExtractedText } from '../normalizationService.ts';

function decodeBuffer(buffer: Buffer): string {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.subarray(2).toString('utf16le');
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    return buffer.subarray(3).toString('utf8');
  }
  return buffer.toString('utf8');
}

export const txtExtractor: DocumentExtractor = {
  name: 'plain-text-parser',
  supportedExtensions: ['.txt'],

  async extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput> {
    ctx.onProgress(30, 'Reading plain text content');
    const buffer = await fs.promises.readFile(ctx.filePath);
    const cleaned = cleanExtractedText(decodeBuffer(buffer));

    if (!cleaned) {
      throw new Error('Text file contains only whitespace and no extractable text.');
    }

    ctx.onProgress(65, 'Structuring paragraphs, headings, and lists');
    const chunks = cleaned.split(/\n{2,}/);
    const blocks: RawBlockDraft[] = [];

    for (const chunk of chunks) {
      const lines = chunk
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      if (lines.length === 0) {
        continue;
      }

      // Markdown-style heading (# Heading)
      if (lines.length === 1 && /^#{1,6}\s+/.test(lines[0])) {
        const match = lines[0].match(/^(#{1,6})\s+(.+)$/);
        if (match) {
          blocks.push({
            type: 'heading',
            level: match[1].length,
            text: match[2].trim(),
          });
          continue;
        }
      }

      // Bullet or numbered list block
      const allListItems = lines.every((line) =>
        /^(?:[-*•]|\d+[.)])\s+.+$/.test(line)
      );
      if (allListItems) {
        blocks.push({
          type: 'list',
          items: lines.map((line) =>
            line.replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim()
          ),
        });
        continue;
      }

      blocks.push({
        type: 'paragraph',
        text: lines.join('\n'),
      });
    }

    const firstHeading = blocks.find((b) => b.type === 'heading')?.text;

    return {
      extractorName: this.name,
      metadata: {
        title: firstHeading,
      },
      sections: [
        {
          sectionType: 'document',
          index: 1,
          label: 'Text Content',
          title: firstHeading,
          blocks,
        },
      ],
      warnings: [],
    };
  },
};
