import fs from 'fs';
import Papa from 'papaparse';
import type {
  DocumentExtractor,
  DocumentExtractorContext,
  RawBlockDraft,
  RawExtractionOutput,
} from '../../../types/extraction.ts';
import { cleanSingleLine } from '../normalizationService.ts';

const MAX_CSV_ROWS = 1000;
const MAX_CSV_COLUMNS = 60;

function decodeTextBuffer(buffer: Buffer): string {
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

export const csvExtractor: DocumentExtractor = {
  name: 'papaparse',
  supportedExtensions: ['.csv'],

  async extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput> {
    ctx.onProgress(25, 'Reading CSV data');
    const buffer = await fs.promises.readFile(ctx.filePath);
    const rawText = decodeTextBuffer(buffer).trim();

    if (!rawText) {
      throw new Error('CSV file contains no readable rows.');
    }

    ctx.onProgress(55, 'Parsing CSV headers and structured rows');
    const parsed = Papa.parse<string[]>(rawText, {
      header: false,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
    });

    const warnings: string[] = [];
    for (const err of parsed.errors.slice(0, 5)) {
      const rowLabel = typeof err.row === 'number' ? ` (row ${err.row + 1})` : '';
      warnings.push(`CSV parse warning${rowLabel}: ${err.message}`);
    }
    if (parsed.errors.length > 5) {
      warnings.push(
        `Additional ${parsed.errors.length - 5} CSV formatting warnings omitted.`
      );
    }

    const matrix = parsed.data
      .map((row) =>
        (Array.isArray(row) ? row : [])
          .slice(0, MAX_CSV_COLUMNS)
          .map((cell) => cleanSingleLine(String(cell ?? '')))
      )
      .filter((row) => row.some((cell) => cell.length > 0));

    if (matrix.length === 0) {
      throw new Error('CSV file has no non-empty rows after parsing.');
    }

    const colCount = Math.max(...matrix.map((row) => row.length));
    const padded = matrix.map((row) =>
      Array.from({ length: colCount }, (_, idx) => row[idx] ?? '')
    );

    const headers = padded[0].map((val, idx) =>
      val ? val : `Column ${idx + 1}`
    );
    const allDataRows = padded.slice(1);
    const truncated = allDataRows.length > MAX_CSV_ROWS;
    const rows = truncated ? allDataRows.slice(0, MAX_CSV_ROWS) : allDataRows;

    if (truncated) {
      warnings.push(
        `CSV contains ${allDataRows.length} data rows; first ${MAX_CSV_ROWS} rows loaded for preview and indexing.`
      );
    }

    const blocks: RawBlockDraft[] = [
      {
        type: 'table',
        table: {
          headers,
          rows,
          rowCount: allDataRows.length,
          columnCount: colCount,
          truncated,
        },
        rowRange: {
          start: 1,
          end: rows.length + 1,
        },
      },
    ];

    return {
      extractorName: this.name,
      metadata: {
        sheetCount: 1,
        sheetNames: ['CSV Table'],
        rowCount: allDataRows.length,
        columnCount: colCount,
      },
      sections: [
        {
          sectionType: 'worksheet',
          index: 1,
          label: 'CSV Data',
          title: 'CSV Data',
          sheetName: 'CSV Data',
          warnings,
          blocks,
        },
      ],
      warnings,
    };
  },
};
