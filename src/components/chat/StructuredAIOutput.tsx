import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Info,
  XCircle,
} from 'lucide-react';
import type {
  AIContextMetadata,
  QuizQuestionItem,
  SourceReference,
  StructuredAIResult,
} from '@/src/types';

interface StructuredAIOutputProps {
  result: StructuredAIResult;
  sources?: SourceReference[];
  contextMetadata?: AIContextMetadata;
}

function SourcesFooter({
  sources,
  contextMetadata,
}: {
  sources?: SourceReference[];
  contextMetadata?: AIContextMetadata;
}) {
  const hasSources = Boolean(sources && sources.length > 0);
  const retrieval = contextMetadata?.retrieval;
  const isRagSemantic = retrieval?.strategy === 'rag_semantic';
  const showTruncated = Boolean(!isRagSemantic && contextMetadata?.truncated);

  if (!hasSources && !showTruncated && !isRagSemantic) {
    return null;
  }

  return (
    <div className="pt-3 mt-3 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
      {isRagSemantic && retrieval && (
        <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Semantic retrieval searched {retrieval.chunksSearched} indexed{' '}
            {retrieval.chunksSearched === 1 ? 'chunk' : 'chunks'} and grounded
            this answer in the top {retrieval.chunksRetrieved} matching{' '}
            {retrieval.chunksRetrieved === 1 ? 'passage' : 'passages'}.
          </span>
        </div>
      )}

      {showTruncated && (
        <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Large document context was automatically budgeted across sections to
            stay safely within model token limits.
          </span>
        </div>
      )}

      {hasSources && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Grounded Sources ({sources!.length})
          </p>
          <ul className="space-y-1.5">
            {sources!.map((src, idx) => (
              <li
                key={`${src.documentId}-${src.chunkId ?? idx}`}
                className="rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                    <FileText
                      className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{src.documentName}</span>
                    {src.pageOrSection && (
                      <span className="text-slate-400 dark:text-slate-500 font-normal">
                        · {src.pageOrSection}
                      </span>
                    )}
                  </div>
                  {typeof src.relevanceScore === 'number' && src.relevanceScore > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {Math.round(src.relevanceScore * 100)}% match
                    </span>
                  )}
                </div>
                {src.excerpt && (
                  <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                    “{src.excerpt}”
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function InteractiveQuizList({ questions }: { questions: QuizQuestionItem[] }) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>(
    {}
  );

  return (
    <div className="space-y-4">
      {questions.map((q, qIdx) => {
        const chosen = selectedAnswers[qIdx];
        const answered = chosen !== undefined;
        return (
          <div
            key={qIdx}
            className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {qIdx + 1}. {q.prompt}
              </p>
              {q.sourceRef && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                  {q.sourceRef}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              {q.options.map((opt, oIdx) => {
                const isSelected = chosen === oIdx;
                const isCorrect = q.correctIndex === oIdx;
                let style =
                  'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200';
                if (answered) {
                  if (isCorrect) {
                    style =
                      'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                  } else if (isSelected && !isCorrect) {
                    style =
                      'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                  }
                }

                return (
                  <button
                    key={oIdx}
                    type="button"
                    onClick={() =>
                      setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                    }
                    className={`w-full text-left px-3 py-2 rounded-md border text-xs transition-colors flex items-center justify-between gap-2 ${style}`}
                  >
                    <span>
                      {String.fromCharCode(65 + oIdx)}. {opt}
                    </span>
                    {answered && isCorrect && (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {answered && isSelected && !isCorrect && (
                      <XCircle
                        className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {answered && q.explanation && (
              <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 rounded-md px-3 py-2 leading-relaxed">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  Explanation:{' '}
                </span>
                {q.explanation}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function StructuredAIOutput({
  result,
  sources,
  contextMetadata,
}: StructuredAIOutputProps) {
  if (result.operation === 'answerQuestion') {
    const {
      answer,
      answeredFromDocuments,
      missingInfoNote,
      keyPoints = [],
      graphPaths,
      graphCitations,
    } = result.data;
    return (
      <div className="space-y-3">
        {!answeredFromDocuments && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle
              className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div>
              <p className="font-medium">
                Not found in the selected uploaded documents
              </p>
              {missingInfoNote && (
                <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                  {missingInfoNote}
                </p>
              )}
            </div>
          </div>
        )}

        <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
          {answer}
        </p>

        {keyPoints.length > 0 && (
          <div className="pt-1">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Supporting points
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {keyPoints.map((pt, idx) => (
                <li key={idx}>{pt}</li>
              ))}
            </ul>
          </div>
        )}

        {graphCitations && graphCitations.length > 0 && (
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Knowledge Graph Relationships ({graphCitations.length})
            </p>
            <ul className="space-y-1.5">
              {graphCitations.slice(0, 5).map((rel) => (
                <li
                  key={rel.edgeId}
                  className="rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                    <span>{rel.fromEntity}</span>
                    <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                      —{(rel.relation ?? 'RELATED_TO').replace(/_/g, ' ')}→
                    </span>
                    <span>{rel.toEntity}</span>
                    <span className="text-slate-400 dark:text-slate-500 font-normal ml-auto">
                      {rel.sourceDocumentName} · {rel.sourceReference}
                    </span>
                  </div>
                  {rel.evidence && (
                    <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                      {rel.evidence}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {graphPaths && graphPaths.length > 0 && (
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Graph-steered retrieval expanded up to{' '}
                {Math.max(...graphPaths.map((p) => p.hops ?? 1))} hops across{' '}
                {graphPaths.length} ranked relationship path(s).
              </p>
            )}
          </div>
        )}

        <SourcesFooter sources={sources} contextMetadata={contextMetadata} />
      </div>
    );
  }

  if (result.operation === 'summarizeDocument') {
    const {
      overview,
      keyPoints = [],
      chapterSummaries = [],
    } = result.data;
    return (
      <div className="space-y-4">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Summary
          </h4>
          <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
            {overview}
          </p>
        </div>

        {keyPoints.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Key Points
            </h4>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {keyPoints.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </div>
        )}

        {chapterSummaries.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Chapter &amp; Section Summaries ({chapterSummaries.length})
            </h4>
            <div className="space-y-2.5">
              {chapterSummaries.map((chapter, idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <BookOpen
                        className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {chapter.sectionLabel}: {chapter.title}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {chapter.documentName}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {chapter.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <SourcesFooter sources={sources} contextMetadata={contextMetadata} />
      </div>
    );
  }

  if (result.operation === 'extractTopics') {
    const { topics = [], keyPoints = [] } = result.data;
    return (
      <div className="space-y-4">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            Important Topics ({topics.length})
          </h4>
          <div className="space-y-2.5">
            {topics.map((topic, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {topic.title}
                  </p>
                  <span
                    className={`text-[11px] font-medium capitalize px-2 py-0.5 rounded-md ${
                      topic.importance === 'high'
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {topic.importance} priority
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {topic.summary}
                </p>
                {Array.isArray(topic.keywords) && topic.keywords.length > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Keywords: {topic.keywords.join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {keyPoints.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Key Insights
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {keyPoints.map((pt, idx) => (
                <li key={idx}>{pt}</li>
              ))}
            </ul>
          </div>
        )}

        <SourcesFooter sources={sources} contextMetadata={contextMetadata} />
      </div>
    );
  }

  if (result.operation === 'generateStructuredNotes') {
    const {
      title,
      sections = [],
      keyTakeaways = [],
      definitions = [],
    } = result.data;
    return (
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </h3>

        <div className="space-y-3">
          {sections.map((section, idx) => (
            <div
              key={idx}
              className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {section.heading}
                </h4>
                {section.sourceRef && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {section.sourceRef}
                  </span>
                )}
              </div>
              {section.summary && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {section.summary}
                </p>
              )}
              {Array.isArray(section.bullets) && section.bullets.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {section.bullets.map((bullet, bIdx) => (
                    <li key={bIdx}>{bullet}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        {keyTakeaways.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Key Takeaways
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {keyTakeaways.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {definitions.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Key Definitions
            </h4>
            <dl className="space-y-2">
              {definitions.map((def, idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs"
                >
                  <dt className="font-semibold text-slate-900 dark:text-slate-100">
                    {def.term}
                  </dt>
                  <dd className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                    {def.definition}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <SourcesFooter sources={sources} contextMetadata={contextMetadata} />
      </div>
    );
  }

  if (result.operation === 'extractDefinitions') {
    const { definitions = [] } = result.data;
    return (
      <div className="space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Important Definitions ({definitions.length})
        </h4>

        {definitions.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No explicit definitions or glossary terms were found in the selected
            documents.
          </p>
        ) : (
          <dl className="space-y-2.5">
            {definitions.map((def, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {def.term}
                  </dt>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {def.documentName}
                    {def.sectionLabel ? ` · ${def.sectionLabel}` : ''}
                  </span>
                </div>
                <dd className="mt-1 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {def.definition}
                </dd>
                {def.context && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Context: {def.context}
                  </p>
                )}
              </div>
            ))}
          </dl>
        )}

        <SourcesFooter sources={sources} contextMetadata={contextMetadata} />
      </div>
    );
  }

  const questions = Array.isArray(result.data?.questions)
    ? result.data.questions
    : [];
  return (
    <div className="space-y-3">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Comprehension Quiz ({questions.length} questions)
      </h4>
      <InteractiveQuizList questions={questions} />
      <SourcesFooter sources={sources} contextMetadata={contextMetadata} />
    </div>
  );
}
