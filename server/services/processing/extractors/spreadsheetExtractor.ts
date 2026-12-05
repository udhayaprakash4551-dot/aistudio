import fs from 'fs';
import * as XLSX from 'xlsx';
import type {
  DocumentExtractor,
  DocumentExtractorContext,
  RawBlockDraft,
  RawExtractionOutput,
  RawSectionDraft,
} from '../../../types/extraction.ts';
import { cleanSingleLine } from '../normalizationService.ts';
import { loadSafeZipArchive } from '../validationService.ts';

const MAX_ROWS_PER_SHEET = 500;
const MAX_COLUMNS_PER_SHEET = 60;

export const spreadsheetExtractor: DocumentExtractor = {
  name: 'sheetjs-xlsx',
  supportedExtensions: ['.xlsx', '.xls'],

  async extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput> {
    ctx.onProgress(20, 'Reading Excel workbook');
    const buffer = await fs.promises.readFile(ctx.filePath);

    if (ctx.extension.toLowerCase() === '.xlsx') {
      await loadSafeZipArchive(buffer);
    }

    const workbook = XLSX.read(buffer, {
      type: 'buffer',
      cellDates: true,
      cellText: true,
    });

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new Error('Malformed Excel file: no worksheets found.');
    }

    const sections: RawSectionDraft[] = [];
    const warnings: string[] = [];
    let totalRows = 0;
    let maxColumns = 0;

    for (let i = 0; i < workbook.SheetNames.length; i += 1) {
      const sheetName = workbook.SheetNames[i];
      const pct = Math.min(
        88,
        30 + Math.round(((i + 1) / workbook.SheetNames.length) * 55)
      );
      ctx.onProgress(pct, `Extracting worksheet "${sheetName}"`);

      const worksheet = workbook.Sheets[sheetName];
      const rawMatrix = worksheet
        ? XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
            header: 1,
            defval: '',
            raw: false,
          })
        : [];

      const nonEmptyRows = rawMatrix
        .map((row) =>
          (Array.isArray(row) ? row : [])
            .slice(0, MAX_COLUMNS_PER_SHEET)
            .map((cell) => cleanSingleLine(String(cell ?? '')))
        )
        .filter((row) => row.some((cell) => cell.length > 0));

      const sheetWarnings: string[] = [];
      const blocks: RawBlockDraft[] = [];

      if (nonEmptyRows.length === 0) {
        sheetWarnings.push(`Worksheet "${sheetName}" is empty.`);
      } else {
        const colCount = Math.max(...nonEmptyRows.map((row) => row.length));
        maxColumns = Math.max(maxColumns, colCount);

        const paddedRows = nonEmptyRows.map((row) =>
          Array.from({ length: colCount }, (_, idx) => row[idx] ?? '')
        );

        const hasDataRows = paddedRows.length > 1;
        const headers = hasDataRows
          ? paddedRows[0].map((val, idx) => (val ? val : `Column ${idx + 1}`))
          : Array.from({ length: colCount }, (_, idx) => `Column ${idx + 1}`);
        const dataRows = hasDataRows ? paddedRows.slice(1) : paddedRows;
        totalRows += dataRows.length;

        const truncated = dataRows.length > MAX_ROWS_PER_SHEET;
        const limitedRows = truncated
          ? dataRows.slice(0, MAX_ROWS_PER_SHEET)
          : dataRows;

        if (truncated) {
          sheetWarnings.push(
            `Worksheet "${sheetName}" has ${dataRows.length} data rows; first ${MAX_ROWS_PER_SHEET} rows stored for preview and indexing.`
          );
        }

        blocks.push({
          type: 'heading',
          level: 2,
          text: `Worksheet: ${sheetName}`,
        });

        blocks.push({
          type: 'table',
          table: {
            headers,
            rows: limitedRows,
            rowCount: dataRows.length,
            columnCount: colCount,
            truncated,
          },
          rowRange: {
            start: 1,
            end: limitedRows.length + 1,
          },
        });
      }

      sections.push({
        sectionType: 'worksheet',
        index: i + 1,
        label: sheetName,
        title: sheetName,
        sheetName,
        warnings: sheetWarnings,
        blocks,
      });
    }

    return {
      extractorName: this.name,
      metadata: {
        sheetCount: workbook.SheetNames.length,
        sheetNames: [...workbook.SheetNames],
        rowCount: totalRows,
        columnCount: maxColumns,
      },
      sections,
      warnings,
    };
  },
};
