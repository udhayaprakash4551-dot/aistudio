import fs from 'fs';
import { XMLParser } from 'fast-xml-parser';
import type {
  DocumentExtractor,
  DocumentExtractorContext,
  RawBlockDraft,
  RawExtractionOutput,
  RawSectionDraft,
} from '../../../types/extraction.ts';
import { cleanSingleLine } from '../normalizationService.ts';
import { loadSafeZipArchive } from '../validationService.ts';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  processEntities: false, // Security: disable external XML entities (XXE)
  trimValues: false,
  parseTagValue: false,
});

function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function collectTextFromParagraphNode(pNode: unknown): string {
  if (!pNode || typeof pNode !== 'object') {
    return '';
  }
  const parts: string[] = [];

  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') {
      return;
    }
    const obj = node as Record<string, unknown>;
    if ('a:t' in obj) {
      const val = obj['a:t'];
      if (typeof val === 'string' || typeof val === 'number') {
        parts.push(String(val));
      } else if (val && typeof val === 'object' && '#text' in (val as Record<string, unknown>)) {
        parts.push(String((val as Record<string, unknown>)['#text'] ?? ''));
      }
    }
    if ('a:br' in obj) {
      parts.push(' ');
    }
    for (const [key, value] of Object.entries(obj)) {
      if (key === 'a:t' || key.startsWith('@_')) {
        continue;
      }
      if (Array.isArray(value)) {
        for (const child of value) {
          visit(child);
        }
      } else if (value && typeof value === 'object') {
        visit(value);
      }
    }
  };

  visit(pNode);
  return cleanSingleLine(parts.join(''));
}

function extractTableBlock(tblNode: Record<string, unknown>): RawBlockDraft | null {
  const rowsXml = toArray(tblNode['a:tr']);
  if (rowsXml.length === 0) {
    return null;
  }

  const matrix: string[][] = [];
  let maxCols = 0;

  for (const rowNode of rowsXml) {
    if (!rowNode || typeof rowNode !== 'object') {
      continue;
    }
    const cellsXml = toArray((rowNode as Record<string, unknown>)['a:tc']);
    const cells = cellsXml.map((tc) => {
      if (!tc || typeof tc !== 'object') {
        return '';
      }
      const txBody = (tc as Record<string, unknown>)['a:txBody'] as
        | Record<string, unknown>
        | undefined;
      const paragraphs = toArray(txBody?.['a:p']);
      return cleanSingleLine(
        paragraphs.map((p) => collectTextFromParagraphNode(p)).filter(Boolean).join(' ')
      );
    });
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

  const headers =
    padded.length > 1
      ? padded[0]
      : Array.from({ length: maxCols }, (_, idx) => `Column ${idx + 1}`);
  const rows = padded.length > 1 ? padded.slice(1) : padded;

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

function walkSlideTree(
  node: unknown,
  blocks: RawBlockDraft[],
  titleHolder: { title?: string }
): void {
  if (!node || typeof node !== 'object') {
    return;
  }
  const obj = node as Record<string, unknown>;

  // Text shapes (p:sp)
  for (const sp of toArray(obj['p:sp'])) {
    if (!sp || typeof sp !== 'object') {
      continue;
    }
    const spObj = sp as Record<string, unknown>;
    const nvSpPr = spObj['p:nvSpPr'] as Record<string, unknown> | undefined;
    const nvPr = nvSpPr?.['p:nvPr'] as Record<string, unknown> | undefined;
    const ph = nvPr?.['p:ph'] as Record<string, unknown> | undefined;
    const phType = typeof ph?.['@_type'] === 'string' ? ph['@_type'] : '';

    const txBody = spObj['p:txBody'] as Record<string, unknown> | undefined;
    const paragraphs = toArray(txBody?.['a:p']);
    const texts = paragraphs
      .map((p) => collectTextFromParagraphNode(p))
      .filter(Boolean);

    if (texts.length === 0) {
      continue;
    }

    if (phType === 'title' || phType === 'ctrTitle') {
      const headingText = texts.join(' — ');
      if (!titleHolder.title) {
        titleHolder.title = headingText;
      }
      blocks.push({
        type: 'heading',
        level: 1,
        text: headingText,
      });
    } else if (phType === 'subTitle') {
      blocks.push({
        type: 'heading',
        level: 2,
        text: texts.join(' — '),
      });
    } else if (texts.length > 1) {
      blocks.push({
        type: 'list',
        items: texts,
      });
    } else {
      blocks.push({
        type: 'paragraph',
        text: texts[0],
      });
    }
  }

  // Graphic frames containing tables (p:graphicFrame -> a:graphic -> a:graphicData -> a:tbl)
  for (const frame of toArray(obj['p:graphicFrame'])) {
    if (!frame || typeof frame !== 'object') {
      continue;
    }
    const frameObj = frame as Record<string, unknown>;
    const graphic = frameObj['a:graphic'] as Record<string, unknown> | undefined;
    const graphicData = graphic?.['a:graphicData'] as
      | Record<string, unknown>
      | undefined;
    const tbl = graphicData?.['a:tbl'] as Record<string, unknown> | undefined;
    if (tbl) {
      const tableBlock = extractTableBlock(tbl);
      if (tableBlock) {
        blocks.push(tableBlock);
      }
    }
  }

  // Grouped shapes (p:grpSp)
  for (const grp of toArray(obj['p:grpSp'])) {
    walkSlideTree(grp, blocks, titleHolder);
  }

  // Modern PowerPoint AlternateContent (SmartArt, diagrams, modern shapes)
  for (const alt of toArray(obj['mc:AlternateContent'])) {
    if (!alt || typeof alt !== 'object') {
      continue;
    }
    const altObj = alt as Record<string, unknown>;
    const choice = altObj['mc:Choice'];
    const fallback = altObj['mc:Fallback'];
    if (choice) {
      walkSlideTree(choice, blocks, titleHolder);
    } else if (fallback) {
      walkSlideTree(fallback, blocks, titleHolder);
    }
  }
}

function findZipEntryCaseInsensitive(
  zip: Awaited<ReturnType<typeof loadSafeZipArchive>>,
  targetPath: string
) {
  const exact = zip.file(targetPath);
  if (exact) {
    return exact;
  }
  const lowerTarget = targetPath.toLowerCase();
  const matchedName = Object.keys(zip.files).find(
    (name) => name.toLowerCase() === lowerTarget
  );
  return matchedName ? zip.file(matchedName) : null;
}

async function resolveOrderedSlidePaths(
  zip: Awaited<ReturnType<typeof loadSafeZipArchive>>
): Promise<string[]> {
  const presentationFile = findZipEntryCaseInsensitive(zip, 'ppt/presentation.xml');
  const relsFile = findZipEntryCaseInsensitive(zip, 'ppt/_rels/presentation.xml.rels');

  if (presentationFile && relsFile) {
    try {
      const presXml = xmlParser.parse(await presentationFile.async('string')) as Record<
        string,
        unknown
      >;
      const relsXml = xmlParser.parse(await relsFile.async('string')) as Record<
        string,
        unknown
      >;

      const relationships = toArray(
        (relsXml.Relationships as Record<string, unknown> | undefined)
          ?.Relationship
      );
      const idToTarget = new Map<string, string>();
      for (const rel of relationships) {
        if (rel && typeof rel === 'object') {
          const rObj = rel as Record<string, unknown>;
          const id = rObj['@_Id'];
          const target = rObj['@_Target'];
          if (typeof id === 'string' && typeof target === 'string') {
            let normalized = target.replace(/\\/g, '/').replace(/^\/+/, '');
            normalized = normalized.replace(/^\.\.\//, '').replace(/^\.\//, '');
            if (!normalized.toLowerCase().startsWith('ppt/')) {
              normalized = `ppt/${normalized}`;
            }
            idToTarget.set(id, normalized);
          }
        }
      }

      const pres = presXml['p:presentation'] as Record<string, unknown> | undefined;
      const sldIdLst = pres?.['p:sldIdLst'] as Record<string, unknown> | undefined;
      const slideRefs = toArray(sldIdLst?.['p:sldId']);
      const ordered: string[] = [];

      for (const ref of slideRefs) {
        if (ref && typeof ref === 'object') {
          const rId = (ref as Record<string, unknown>)['@_r:id'];
          if (typeof rId === 'string') {
            const target = idToTarget.get(rId);
            if (target) {
              const entry = findZipEntryCaseInsensitive(zip, target);
              if (entry) {
                ordered.push(entry.name);
              }
            }
          }
        }
      }

      if (ordered.length > 0) {
        return ordered;
      }
    } catch {
      // Fall back to numeric slide sorting if presentation rels are non-standard
    }
  }

  return Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = Number.parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] ?? '0', 10);
      const numB = Number.parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] ?? '0', 10);
      return numA - numB;
    });
}

export const pptxExtractor: DocumentExtractor = {
  name: 'pptx-openxml-parser',
  supportedExtensions: ['.pptx'],

  async extract(ctx: DocumentExtractorContext): Promise<RawExtractionOutput> {
    ctx.onProgress(15, 'Inspecting PPTX OpenXML archive');
    const buffer = await fs.promises.readFile(ctx.filePath);
    const zip = await loadSafeZipArchive(buffer);

    const slidePaths = await resolveOrderedSlidePaths(zip);
    if (slidePaths.length === 0) {
      throw new Error(
        'Malformed PPTX presentation: no slide XML files were found in the archive.'
      );
    }

    const sections: RawSectionDraft[] = [];
    const warnings: string[] = [];

    for (let i = 0; i < slidePaths.length; i += 1) {
      const slideNumber = i + 1;
      const pct = Math.min(88, 25 + Math.round((slideNumber / slidePaths.length) * 60));
      ctx.onProgress(pct, `Parsing slide ${slideNumber} of ${slidePaths.length}`);

      const entry = zip.file(slidePaths[i]);
      if (!entry) {
        continue;
      }

      const xmlString = await entry.async('string');
      const parsed = xmlParser.parse(xmlString) as Record<string, unknown>;
      const slideRoot = parsed['p:sld'] as Record<string, unknown> | undefined;
      const cSld = slideRoot?.['p:cSld'] as Record<string, unknown> | undefined;
      const spTree = cSld?.['p:spTree'];

      const blocks: RawBlockDraft[] = [];
      const titleHolder: { title?: string } = {};
      walkSlideTree(spTree, blocks, titleHolder);

      // Also include speaker notes for this slide if present
      const slideFileNum = slidePaths[i].match(/slide(\d+)\.xml$/i)?.[1] ?? String(slideNumber);
      const notesEntry = findZipEntryCaseInsensitive(
        zip,
        `ppt/notesSlides/notesSlide${slideFileNum}.xml`
      );
      if (notesEntry) {
        try {
          const notesParsed = xmlParser.parse(await notesEntry.async('string')) as Record<
            string,
            unknown
          >;
          const notesRoot = notesParsed['p:notes'] as Record<string, unknown> | undefined;
          const notesTree = (notesRoot?.['p:cSld'] as Record<string, unknown> | undefined)?.[
            'p:spTree'
          ];
          const noteBlocks: RawBlockDraft[] = [];
          walkSlideTree(notesTree, noteBlocks, {});
          for (const nb of noteBlocks) {
            if (nb.text && !/^\d+$/.test(nb.text.trim())) {
              blocks.push({
                type: 'paragraph',
                text: `Speaker Note: ${nb.text}`,
              });
            }
          }
        } catch {
          // Non-fatal if notes XML is malformed
        }
      }

      const slideWarnings: string[] = [];
      if (blocks.length === 0) {
        slideWarnings.push(
          `Slide ${slideNumber} has no extractable text or table content (may contain only graphics).`
        );
      }

      sections.push({
        sectionType: 'slide',
        index: slideNumber,
        label: titleHolder.title
          ? `Slide ${slideNumber}: ${titleHolder.title}`
          : `Slide ${slideNumber}`,
        title: titleHolder.title,
        slideNumber,
        warnings: slideWarnings,
        blocks,
      });
    }

    return {
      extractorName: this.name,
      metadata: {
        title: sections[0]?.title,
        slideCount: sections.length,
      },
      sections,
      warnings,
    };
  },
};
