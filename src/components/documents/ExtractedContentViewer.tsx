import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Code2,
  Search,
  Table2,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import type { ContentBlock, ExtractedDocumentContent } from '@/src/types';

interface ExtractedContentViewerProps {
  content: ExtractedDocumentContent;
}

function renderHeading(block: ContentBlock) {
  const level = block.level ?? 2;
  if (level <= 1) {
    return (
      <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
        {block.text}
      </h3>
    );
  }
  if (level === 2) {
    return (
      <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        {block.text}
      </h4>
    );
  }
  return (
    <h5 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
      {block.text}
    </h5>
  );
}

export function ExtractedContentViewer({
  content,
}: ExtractedContentViewerProps) {
  const sections = useMemo(
    () => (Array.isArray(content?.sections) ? content.sections : []),
    [content?.sections]
  );
  const blocks = useMemo(
    () => (Array.isArray(content?.blocks) ? content.blocks : []),
    [content?.blocks]
  );
  const warnings = useMemo(
    () => (Array.isArray(content?.warnings) ? content.warnings : []),
    [content?.warnings]
  );
  const totalWordCount = content?.metadata?.wordCount ?? 0;

  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    sections[0]?.id ?? ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [showBlockMetadata, setShowBlockMetadata] = useState(false);

  useEffect(() => {
    if (
      sections.length > 0 &&
      !sections.some((sec) => sec.id === selectedSectionId)
    ) {
      setSelectedSectionId(sections[0].id);
    }
  }, [sections, selectedSectionId]);

  const activeSectionIndex = useMemo(
    () =>
      Math.max(
        0,
        sections.findIndex((sec) => sec.id === selectedSectionId)
      ),
    [sections, selectedSectionId]
  );

  const activeSection = sections[activeSectionIndex] ?? null;

  const blockMap = useMemo(
    () => new Map(blocks.map((blk) => [blk.id, blk])),
    [blocks]
  );

  const visibleBlocks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (query) {
      return blocks.filter((blk) =>
        (blk.text ?? '').toLowerCase().includes(query)
      );
    }
    if (!activeSection || !Array.isArray(activeSection.blockIds)) {
      return blocks;
    }
    return activeSection.blockIds
      .map((id) => blockMap.get(id))
      .filter((blk): blk is ContentBlock => Boolean(blk));
  }, [activeSection, blockMap, blocks, searchQuery]);

  const sectionKindNoun =
    activeSection?.sectionType === 'page'
      ? 'Pages'
      : activeSection?.sectionType === 'slide'
        ? 'Slides'
        : activeSection?.sectionType === 'worksheet'
          ? 'Worksheets'
          : activeSection?.sectionType === 'image'
            ? 'Image OCR'
            : 'Sections';

  const canStepSections = sections.length > 1 && !searchQuery.trim();

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Extracted content preview
          </span>
          <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span>Parser: {content?.extractorName || 'Document Extractor'}</span>
          <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className="font-mono tabular-nums">
            {totalWordCount.toLocaleString()} words
          </span>
          <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className="font-mono tabular-nums">
            {blocks.length} blocks
          </span>
          {content.ocrUsed && (
            <>
              <span
                aria-hidden="true"
                className="mx-1.5 text-slate-300 dark:text-slate-700"
              >
                ·
              </span>
              <span className="font-medium text-blue-700 dark:text-blue-400">
                OCR extracted
                {content.ocrAverageConfidence !== undefined
                  ? ` (${content.ocrAverageConfidence}% avg confidence)`
                  : ''}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative w-52">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search extracted text..."
              aria-label="Search extracted content"
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <Button
            variant={showBlockMetadata ? 'primary' : 'secondary'}
            size="sm"
            icon={<Code2 className="w-3.5 h-3.5" />}
            onClick={() => setShowBlockMetadata((prev) => !prev)}
          >
            {showBlockMetadata ? 'Hide block IDs' : 'Block IDs'}
          </Button>
        </div>
      </div>

      {warnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50 px-5 py-3.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">Extraction notes &amp; warnings</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {warnings.map((warning, idx) => (
                  <li key={idx}>{warning}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {sections.length > 1 && (
          <aside className="lg:col-span-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
            <div className="px-2 py-1.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{sectionKindNoun}</span>
              <span className="font-mono tabular-nums">
                {sections.length}
              </span>
            </div>
            <ul className="mt-1 space-y-1 max-h-[540px] overflow-y-auto">
              {sections.map((section) => {
                const isSelected =
                  !searchQuery.trim() && section.id === activeSection?.id;
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedSectionId(section.id);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-950/60 dark:text-blue-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">{section.label}</span>
                      <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                        {section.wordCount}w
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}

        <div
          className={`${
            sections.length > 1 ? 'lg:col-span-9' : 'lg:col-span-12'
          } rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden`}
        >
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {searchQuery.trim()
                  ? `Search results for "${searchQuery.trim()}" (${visibleBlocks.length})`
                  : (activeSection?.label ?? 'Extracted content')}
              </h3>
              {!searchQuery.trim() && activeSection && (
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeSection.wordCount.toLocaleString()} words ·{' '}
                  {activeSection.blockIds.length} structured blocks
                  {activeSection.ocrUsed
                    ? ` · OCR (${activeSection.ocrConfidence ?? 0}% confidence)`
                    : ''}
                </p>
              )}
            </div>

            {canStepSections && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<ChevronLeft className="w-3.5 h-3.5" />}
                  disabled={activeSectionIndex <= 0}
                  onClick={() =>
                    setSelectedSectionId(
                      content.sections[activeSectionIndex - 1].id
                    )
                  }
                >
                  Previous
                </Button>
                <span className="px-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {activeSectionIndex + 1} / {content.sections.length}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={activeSectionIndex >= content.sections.length - 1}
                  onClick={() =>
                    setSelectedSectionId(
                      content.sections[activeSectionIndex + 1].id
                    )
                  }
                >
                  <span className="inline-flex items-center gap-1">
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </Button>
              </div>
            )}
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {visibleBlocks.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                {searchQuery.trim()
                  ? 'No extracted blocks match your search term.'
                  : 'No text or table blocks were extracted for this section.'}
              </p>
            ) : (
              visibleBlocks.map((block) => (
                <div key={block.id} className="space-y-1.5">
                  {showBlockMetadata && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span>{block.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{block.type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{block.location.sectionLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{block.wordCount} words</span>
                      {block.confidence !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>OCR {block.confidence}%</span>
                        </>
                      )}
                    </div>
                  )}

                  {block.type === 'heading' && renderHeading(block)}

                  {block.type === 'paragraph' && (
                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {block.text}
                    </p>
                  )}

                  {block.type === 'ocr_text' && (
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5 tabular-nums">
                        OCR extracted text
                        {block.confidence !== undefined
                          ? ` · ${block.confidence}% confidence`
                          : ''}
                      </div>
                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                        {block.text}
                      </p>
                    </div>
                  )}

                  {block.type === 'list' && block.items && (
                    <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {block.items.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}

                  {block.type === 'table' && block.table && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                          <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Extracted table
                        </span>
                        <span>
                          {block.table.rowCount.toLocaleString()} rows ×{' '}
                          {block.table.columnCount} columns
                          {block.table.truncated ? ' (preview capped)' : ''}
                        </span>
                      </div>
                      <div className="overflow-x-auto max-h-[420px]">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              {block.table.headers.map((header, colIdx) => (
                                <th
                                  key={colIdx}
                                  className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                                >
                                  {header || `Column ${colIdx + 1}`}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {block.table.rows.map((row, rowIdx) => (
                              <tr
                                key={rowIdx}
                                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                              >
                                {row.map((cell, cellIdx) => (
                                  <td
                                    key={cellIdx}
                                    className="px-3 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap max-w-xs truncate tabular-nums"
                                    title={cell}
                                  >
                                    {cell || '—'}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
