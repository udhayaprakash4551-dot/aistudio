import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  FileText,
  GitBranch,
  Loader2,
  Network,
  Send,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { knowledgeService } from '@/src/services/knowledge/knowledgeService';
import type { ConversationTurn, Document, GraphQAResponse } from '@/src/types';

interface GraphQAPanelProps {
  documents: Document[];
  workspaceId?: string;
  onInspectUnit?: (unitId: string) => void;
}

const STARTER_QUESTIONS = [
  'Why did we choose this technology?',
  'Who made this decision?',
  'Which meeting influenced this decision?',
  'What changed compared with the previous policy?',
  'Which documents support this conclusion?',
];

export function GraphQAPanel({
  documents,
  workspaceId,
  onInspectUnit,
}: GraphQAPanelProps) {
  const [question, setQuestion] = useState('');
  const [maxHops, setMaxHops] = useState<number>(3);
  const [selectedDocId, setSelectedDocId] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<ConversationTurn[]>([]);
  const [responses, setResponses] = useState<GraphQAResponse[]>([]);

  const processedDocs = documents.filter((d) => d.status === 'processed');
  const latest = responses[0] ?? null;

  const submitQuestion = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await knowledgeService.askGraphQuestion({
        question: trimmed,
        documentIds: selectedDocId === 'ALL' ? undefined : [selectedDocId],
        workspaceId: selectedDocId === 'ALL' ? workspaceId : undefined,
        maxHops,
        history: history.slice(-6),
      });

      setResponses((prev) => [result, ...prev]);
      setHistory((prev) => [
        ...prev.slice(-6),
        { role: 'user', content: trimmed },
        { role: 'assistant', content: result.answer },
      ]);
      setQuestion('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to answer question via Knowledge Graph.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Q&A Input & Grounded Answer Column */}
      <div className="lg:col-span-8 space-y-5">
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="graph-qa-input"
              className="text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              Ask a multi-hop question across your Knowledge Graph
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Scope to document"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200 max-w-[200px]"
              >
                <option value="ALL">All processed documents ({processedDocs.length})</option>
                {processedDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Max graph expansion hops"
                value={maxHops}
                onChange={(e) => setMaxHops(Number(e.target.value))}
                className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value={1}>1 hop</option>
                <option value={2}>Up to 2 hops</option>
                <option value={3}>Up to 3 hops</option>
              </select>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              id="graph-qa-input"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Who decided on the database architecture and which meeting influenced it?"
              className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={isLoading || !question.trim()}
              icon={
                isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )
              }
            >
              {isLoading ? 'Reasoning...' : 'Ask'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {STARTER_QUESTIONS.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={isLoading}
                onClick={() => void submitQuestion(sample)}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {responses.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
            <Network className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Graph-Steered Multi-Hop Reasoning Ready
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Combines semantic Gemini vector retrieval with up to 3-hop
              Knowledge Graph expansion to trace decisions, people, meetings,
              technical issues, and policy changes with verifiable citations.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {responses.map((res) => (
              <article
                key={res.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {res.question}
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {res.retrievalMetadata.pathsEvaluated} path(s) · up to{' '}
                    {res.retrievalMetadata.maxHops} hop(s)
                  </span>
                </div>

                {!res.answeredFromKnowledge && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                      <p className="font-medium">
                        Insufficient evidence in the knowledge base
                      </p>
                      {res.missingInfoNote && (
                        <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                          {res.missingInfoNote}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {res.answer}
                </p>

                {res.reasoningSummary && (
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Graph reasoning trace:{' '}
                    </span>
                    {res.reasoningSummary}
                  </div>
                )}

                {res.keyPoints.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {res.keyPoints.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                )}

                {/* Visual Multi-Hop Graph Paths */}
                {res.graphPaths.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Traversed Multi-Hop Paths ({res.graphPaths.length})
                    </p>
                    <div className="space-y-1.5">
                      {res.graphPaths.slice(0, 4).map((path) => (
                        <div
                          key={path.id}
                          className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 leading-relaxed">
                            <span className="font-mono text-[10px] text-slate-400 mr-1">
                              {path.hops}H
                            </span>
                            {path.steps.map((step, sIdx) => (
                              <span
                                key={step.edgeId}
                                className="inline-flex flex-wrap items-center gap-1"
                              >
                                {sIdx === 0 && (
                                  <span className="font-medium text-slate-800 dark:text-slate-200">
                                    {step.fromEntityName}
                                  </span>
                                )}
                                <ArrowRight className="w-3 h-3 text-slate-400" />
                                <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                                  {step.relationType.replace(/_/g, ' ')}
                                </span>
                                <ArrowRight className="w-3 h-3 text-slate-400" />
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {step.toEntityName}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Right Column: Dedicated Source Citation Panel (Documents + Graph Relationships + KUs) */}
      <div className="lg:col-span-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sticky top-6 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Source Citation Panel
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Supporting documents and graph relationships backing the latest
              answer.
            </p>
          </div>

          {!latest ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              Submit a question to inspect grounded document excerpts and
              knowledge graph relationship citations.
            </p>
          ) : (
            <>
              {/* Document Citations */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Supporting Documents ({latest.sources.length})
                </p>
                {latest.sources.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No document passages cited.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {latest.sources.map((src, idx) => (
                      <li
                        key={`${src.documentId}-${idx}`}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                          <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span className="truncate">{src.documentName}</span>
                        </div>
                        {src.pageOrSection && (
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {src.pageOrSection}
                          </p>
                        )}
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          “{src.excerpt}”
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Graph Relationship Citations */}
              <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Graph Relationships ({latest.graphCitations.length})
                </p>
                {latest.graphCitations.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No graph edges cited.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {latest.graphCitations.map((cit) => (
                      <li
                        key={cit.edgeId}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-1 font-medium text-slate-800 dark:text-slate-200">
                          <span>{cit.fromEntity}</span>
                          <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                            —{cit.relation.replace(/_/g, ' ')}→
                          </span>
                          <span>{cit.toEntity}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          {cit.evidence}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                          {cit.sourceDocumentName} · {cit.sourceReference}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Supporting Knowledge Units */}
              {latest.relatedKnowledgeUnits.length > 0 && (
                <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Supporting Knowledge Units ({latest.relatedKnowledgeUnits.length})
                  </p>
                  <ul className="space-y-1.5">
                    {latest.relatedKnowledgeUnits.slice(0, 5).map((ku) => (
                      <li key={ku.id}>
                        <button
                          type="button"
                          onClick={() => onInspectUnit?.(ku.id)}
                          className="w-full text-left rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate flex items-center gap-1.5">
                              <GitBranch className="w-3 h-3 text-slate-400 shrink-0" />
                              {ku.title}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 shrink-0">
                              v{ku.version} · {ku.status}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
