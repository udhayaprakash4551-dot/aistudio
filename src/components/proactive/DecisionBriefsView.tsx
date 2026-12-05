import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Download,
  FileCheck2,
  FileCode2,
  FileText,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { proactiveService } from '@/src/services/proactive/proactiveService';
import type { Document } from '@/src/types/document';
import type {
  DecisionBrief,
  PremiseStatus,
  ProactiveOverviewStats,
} from '@/src/types/proactive';
import { formatDateTime } from '@/src/utils/formatters';

interface DecisionBriefsViewProps {
  briefs: DecisionBrief[];
  processedDocuments: Document[];
  onBriefsUpdated: (
    nextBriefs: DecisionBrief[],
    nextStats: ProactiveOverviewStats
  ) => void;
}

const ASSUMPTION_TONE: Record<PremiseStatus, string> = {
  VALID: 'text-emerald-700 dark:text-emerald-400',
  BROKEN: 'text-red-700 dark:text-red-400',
  NEEDS_REVIEW: 'text-amber-700 dark:text-amber-400',
  UNVERIFIABLE: 'text-slate-600 dark:text-slate-400',
};

export function DecisionBriefsView({
  briefs,
  processedDocuments,
  onBriefsUpdated,
}: DecisionBriefsViewProps) {
  const navigate = useNavigate();
  const [topic, setTopic] = useState('');
  const [selectedDocId, setSelectedDocId] = useState('');
  const [activeBriefId, setActiveBriefId] = useState<string | null>(
    briefs[0]?.id ?? null
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'md' | null>(
    null
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeBriefId && briefs.length > 0) {
      setActiveBriefId(briefs[0].id);
    } else if (
      activeBriefId &&
      !briefs.some((b) => b.id === activeBriefId)
    ) {
      setActiveBriefId(briefs[0]?.id ?? null);
    }
  }, [briefs, activeBriefId]);

  const activeBrief =
    briefs.find((b) => b.id === activeBriefId) ?? briefs[0] ?? null;

  const handleGenerate = async (event: FormEvent) => {
    event.preventDefault();
    const clean = topic.trim();
    if (!clean) return;

    setIsGenerating(true);
    setError(null);
    try {
      const res = await proactiveService.generateBrief({
        topic: clean,
        documentIds: selectedDocId ? [selectedDocId] : undefined,
      });
      onBriefsUpdated(res.allBriefs, res.stats);
      setActiveBriefId(res.brief.id);
      setTopic('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate Decision Brief.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExport = async (brief: DecisionBrief, format: 'pdf' | 'md') => {
    setExportingFormat(format);
    setError(null);
    try {
      await proactiveService.downloadBrief(brief, format);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Unable to export Decision Brief as ${format.toUpperCase()}.`
      );
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDelete = async (briefId: string) => {
    setDeletingId(briefId);
    setError(null);
    try {
      const res = await proactiveService.deleteBrief(briefId);
      const remaining = briefs.filter((b) => b.id !== briefId);
      onBriefsUpdated(remaining, res.stats);
      if (activeBriefId === briefId) {
        setActiveBriefId(remaining[0]?.id ?? null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete Decision Brief.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Brief Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Generate structured decision brief
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Compile an executive decision report grounded in your uploaded documents,
            knowledge graph, verified assumptions, and rejected alternatives — ready
            for PDF or Markdown export.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7">
            <label htmlFor="brief-topic" className="sr-only">
              Decision topic
            </label>
            <input
              id="brief-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Cloud database migration strategy and Q3 failover architecture"
              disabled={isGenerating || processedDocuments.length === 0}
              className="w-full h-10 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:opacity-60"
            />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="brief-doc-scope" className="sr-only">
              Document scope
            </label>
            <select
              id="brief-doc-scope"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              disabled={isGenerating || processedDocuments.length === 0}
              className="w-full h-10 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:opacity-60"
            >
              <option value="">All processed documents ({processedDocuments.length})</option>
              {processedDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <Button
              type="submit"
              variant="primary"
              className="w-full h-10 whitespace-nowrap"
              loading={isGenerating}
              disabled={!topic.trim() || processedDocuments.length === 0}
              icon={<FileCheck2 className="w-4 h-4" />}
            >
              Build brief
            </Button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </form>

      {processedDocuments.length === 0 && briefs.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<FileCheck2 className="w-5 h-5" />}
            title="No processed documents available"
            description="Upload and process source documents before generating grounded decision briefs."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/documents')}
              >
                Go to Documents
              </Button>
            }
          />
        </div>
      ) : briefs.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<FileCheck2 className="w-5 h-5" />}
            title="No decision briefs generated yet"
            description="Enter a decision topic above to compile options, rejected alternatives, evidence citations, assumptions, risks, and next steps."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Brief List Sidebar */}
          <aside className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Saved briefs ({briefs.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[620px] overflow-y-auto">
              {briefs.map((brief) => {
                const selected = activeBrief?.id === brief.id;
                return (
                  <button
                    key={brief.id}
                    type="button"
                    onClick={() => setActiveBriefId(brief.id)}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      selected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <p
                      className={`text-sm font-medium line-clamp-2 ${
                        selected
                          ? 'text-blue-700 dark:text-blue-300'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {brief.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {brief.sourceDocumentIds.length} source
                      {brief.sourceDocumentIds.length === 1 ? '' : 's'} ·{' '}
                      {formatDateTime(brief.createdAt)}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Decision Brief Report Viewer */}
          {activeBrief && (
            <article className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
              <header className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                    Echo Decision Brief
                  </p>
                  <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    {activeBrief.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Topic: {activeBrief.topic} · Generated{' '}
                    {formatDateTime(activeBrief.createdAt)} ·{' '}
                    {activeBrief.sourceDocumentIds.length} source document(s)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="primary"
                    size="sm"
                    loading={exportingFormat === 'pdf'}
                    disabled={exportingFormat !== null}
                    icon={<Download className="w-3.5 h-3.5" />}
                    onClick={() => void handleExport(activeBrief, 'pdf')}
                  >
                    Export PDF
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={exportingFormat === 'md'}
                    disabled={exportingFormat !== null}
                    icon={<FileCode2 className="w-3.5 h-3.5" />}
                    onClick={() => void handleExport(activeBrief, 'md')}
                  >
                    Markdown
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={deletingId === activeBrief.id}
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => void handleDelete(activeBrief.id)}
                  >
                    Delete
                  </Button>
                </div>
              </header>

              {/* 1. Summary & Background */}
              <section className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  1. Decision Summary &amp; Background
                </h4>
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {activeBrief.executiveSummary}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activeBrief.background}
                </p>
              </section>

              {/* 2. Available Options */}
              <section className="space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  2. Available Options
                </h4>
                {activeBrief.availableOptions.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No explicit alternative options documented in the analyzed files.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeBrief.availableOptions.map((opt, idx) => (
                      <div
                        key={`opt-${idx}`}
                        className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {opt.name}
                          </span>
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                            {opt.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-300">
                          {opt.summary}
                        </p>
                        {(opt.pros.length > 0 || opt.cons.length > 0) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                            <div>
                              <p className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                                Strengths
                              </p>
                              <ul className="space-y-0.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                                {opt.pros.map((p, i) => (
                                  <li key={i}>{p}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <p className="font-semibold text-amber-700 dark:text-amber-400 mb-1">
                                Trade-offs
                              </p>
                              <ul className="space-y-0.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                                {opt.cons.map((c, i) => (
                                  <li key={i}>{c}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 3. Rejected Alternatives */}
              <section className="space-y-2.5">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  3. Rejected Alternatives
                </h4>
                {activeBrief.rejectedAlternatives.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No rejected alternatives recorded across the analyzed sources.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {activeBrief.rejectedAlternatives.map((rej, idx) => (
                      <li
                        key={`rej-${idx}`}
                        className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-sm"
                      >
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {rej.option}
                        </p>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {rej.reason}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Source: {rej.sourceCitation}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* 4. Supporting Evidence & Citations */}
              <section className="space-y-2.5">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  4. Supporting Evidence &amp; Citations
                </h4>
                {activeBrief.supportingEvidence.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No supporting citations attached.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeBrief.supportingEvidence.map((ev, idx) => (
                      <div
                        key={`ev-${idx}`}
                        className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 space-y-1"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {ev.claim}
                          </p>
                          <button
                            type="button"
                            onClick={() => navigate(`/documents/${ev.documentId}`)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            <FileText className="w-3 h-3" />
                            <span>
                              {ev.documentName} · {ev.sourceReference}
                            </span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                        {ev.excerpt && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            &ldquo;{ev.excerpt}&rdquo;
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 5. Assumptions */}
              <section className="space-y-2.5">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  5. Assumptions &amp; Premise Status
                </h4>
                {activeBrief.assumptions.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No explicit assumptions recorded for this decision.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeBrief.assumptions.map((asm, idx) => (
                      <div
                        key={`asm-${idx}`}
                        className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`font-semibold uppercase tracking-wide ${ASSUMPTION_TONE[asm.status]}`}
                          >
                            {asm.status.replace('_', ' ')}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {asm.sourceCitation}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {asm.statement}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {asm.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 6. Risks & Next Steps */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <section className="space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    6. Risks &amp; Mitigations
                  </h4>
                  {activeBrief.risks.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No specific risks recorded.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {activeBrief.risks.map((r, idx) => (
                        <li
                          key={`risk-${idx}`}
                          className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3 text-xs space-y-1"
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            [{r.severity}] {r.risk}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300">
                            Mitigation: {r.mitigation}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    7. Recommended Next Steps
                  </h4>
                  {activeBrief.nextSteps.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No follow-up actions recorded.
                    </p>
                  ) : (
                    <ol className="space-y-2">
                      {activeBrief.nextSteps.map((s, idx) => (
                        <li
                          key={`step-${idx}`}
                          className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3 text-xs space-y-1"
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {idx + 1}. [{s.priority}] {s.step}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            Suggested owner: {s.ownerHint}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
