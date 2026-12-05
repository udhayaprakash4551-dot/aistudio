import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Check,
  FileText,
  Repeat2,
  RotateCcw,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { proactiveService } from '@/src/services/proactive/proactiveService';
import type { Document } from '@/src/types/document';
import type {
  DejaVuMatch,
  DejaVuOutcome,
  DejaVuReviewState,
  ProactiveOverviewStats,
  StillRelevantVerdict,
} from '@/src/types/proactive';
import { formatDateTime } from '@/src/utils/formatters';

interface RepeatedIdeasViewProps {
  matches: DejaVuMatch[];
  processedDocuments: Document[];
  onMatchesReplaced: (
    nextMatches: DejaVuMatch[],
    nextStats: ProactiveOverviewStats
  ) => void;
  onMatchUpdated: (
    updated: DejaVuMatch,
    nextStats: ProactiveOverviewStats
  ) => void;
}

const OUTCOME_LABELS: Record<DejaVuOutcome, { label: string; tone: string }> = {
  REJECTED: {
    label: 'Previously rejected',
    tone: 'text-red-700 dark:text-red-400',
  },
  DEFERRED: {
    label: 'Previously deferred',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  SUPERSEDED: {
    label: 'Previously superseded',
    tone: 'text-slate-600 dark:text-slate-400',
  },
  EXPLORED: {
    label: 'Previously explored',
    tone: 'text-blue-700 dark:text-blue-400',
  },
};

const VERDICT_LABELS: Record<
  StillRelevantVerdict,
  { label: string; tone: string }
> = {
  YES: {
    label: 'Old rejection reasons still apply',
    tone: 'text-red-700 dark:text-red-400',
  },
  PARTIALLY: {
    label: 'Old reasons partially apply',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  NO: {
    label: 'Old blockers may no longer apply',
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  UNCERTAIN: {
    label: 'Relevancy needs verification',
    tone: 'text-slate-600 dark:text-slate-300',
  },
};

const REVIEW_STATE_LABELS: Record<DejaVuReviewState, string> = {
  OPEN: 'Pending review',
  RECONSIDERED: 'Marked for reconsideration',
  KEPT_REJECTED: 'Kept rejected',
  DISMISSED: 'Dismissed',
};

export function RepeatedIdeasView({
  matches,
  processedDocuments,
  onMatchesReplaced,
  onMatchUpdated,
}: RepeatedIdeasViewProps) {
  const navigate = useNavigate();
  const [proposal, setProposal] = useState('');
  const [filterState, setFilterState] = useState<'ALL' | DejaVuReviewState>('ALL');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleAnalyze = async (event: FormEvent) => {
    event.preventDefault();
    const clean = proposal.trim();
    if (!clean) return;

    setIsAnalyzing(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await proactiveService.analyzeDejaVu({ proposal: clean });
      onMatchesReplaced(res.allMatches, res.stats);
      setStatusMessage(
        res.matches.length > 0
          ? `Detected ${res.matches.length} historical overlap${res.matches.length === 1 ? '' : 's'} across your uploaded documents.`
          : 'No resembling historical proposals or rejected ideas were found in your documents.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to run Déjà-vu detection.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDecision = async (
    matchId: string,
    reviewState: DejaVuReviewState
  ) => {
    setUpdatingId(matchId);
    setError(null);
    try {
      const res = await proactiveService.reconsiderDejaVu(
        matchId,
        reviewState,
        noteById[matchId]
      );
      onMatchUpdated(res.match, res.stats);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update reconsideration status.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const visibleMatches =
    filterState === 'ALL'
      ? matches
      : matches.filter((m) => m.reviewState === filterState);

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAnalyze}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Check an idea or proposal for Déjà-vu
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Describe a new idea, initiative, or technical proposal. Echo compares it
            against older uploaded files to detect repeated concepts, surface past
            rejection reasons, and evaluate whether old blockers still apply.
          </p>
        </div>

        <div className="space-y-3">
          <label htmlFor="deja-vu-proposal" className="sr-only">
            New idea or proposal
          </label>
          <textarea
            id="deja-vu-proposal"
            rows={3}
            value={proposal}
            onChange={(e) => setProposal(e.target.value)}
            placeholder="Describe your proposal or idea (e.g. Introduce multi-region active-active database writes to cut EU latency)..."
            disabled={isAnalyzing || processedDocuments.length === 0}
            className="w-full rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:opacity-60 resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Comparing against {processedDocuments.length} processed document
              {processedDocuments.length === 1 ? '' : 's'}
            </span>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={isAnalyzing}
              disabled={!proposal.trim() || processedDocuments.length === 0}
              icon={<Repeat2 className="w-4 h-4" />}
            >
              Analyze for repeated ideas
            </Button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {statusMessage && (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {statusMessage}
          </p>
        )}
      </form>

      {processedDocuments.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<Repeat2 className="w-5 h-5" />}
            title="No processed documents available"
            description="Upload past proposals, meeting notes, or decision logs first to detect repeated and previously rejected ideas."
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
      ) : matches.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<Repeat2 className="w-5 h-5" />}
            title="No repeated ideas detected yet"
            description="Submit a proposal above to check whether a similar idea was previously explored, deferred, or rejected."
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Detected overlaps &amp; past rejections
            </h3>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(
                ['ALL', 'OPEN', 'RECONSIDERED', 'KEPT_REJECTED', 'DISMISSED'] as const
              ).map((state) => (
                <button
                  key={state}
                  type="button"
                  onClick={() => setFilterState(state)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    filterState === state
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {state === 'ALL'
                    ? `All (${matches.length})`
                    : REVIEW_STATE_LABELS[state]}
                </button>
              ))}
            </div>
          </div>

          {visibleMatches.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No repeated idea records match the selected filter.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleMatches.map((match) => {
                const outcome =
                  OUTCOME_LABELS[match.previousOutcome] ?? OUTCOME_LABELS.EXPLORED;
                const verdict =
                  VERDICT_LABELS[match.stillRelevant] ?? VERDICT_LABELS.UNCERTAIN;
                const simPct = Math.round(match.similarityScore * 100);
                const busy = updatingId === match.id;

                return (
                  <article
                    key={match.id}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span
                            className={`font-semibold uppercase tracking-wide ${outcome.tone}`}
                          >
                            {outcome.label}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {simPct}% match
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-300 font-medium">
                            {REVIEW_STATE_LABELS[match.reviewState]}
                          </span>
                        </div>
                        <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {match.matchedTitle}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Matched proposal: &ldquo;{match.proposalSummary}&rdquo;
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/documents/${match.sourceDocumentId}`)
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="max-w-[220px] truncate">
                          {match.sourceDocumentName}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {match.matchedContent}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Historical rejection / outcome reason
                        </p>
                        <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                          {match.rejectionReason ||
                            'No explicit rejection reason was recorded in the source document.'}
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                        <p
                          className={`text-xs font-semibold uppercase tracking-wide ${verdict.tone}`}
                        >
                          {verdict.label}
                        </p>
                        <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                          {match.relevancyAssessment}
                        </p>
                      </div>
                    </div>

                    {match.reviewNote && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Decision note: {match.reviewNote}
                      </p>
                    )}

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <input
                        type="text"
                        value={noteById[match.id] ?? ''}
                        onChange={(e) =>
                          setNoteById((prev) => ({
                            ...prev,
                            [match.id]: e.target.value,
                          }))
                        }
                        placeholder="Optional note for reconsideration decision..."
                        className="flex-1 min-w-0 h-8 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          icon={<RotateCcw className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void handleDecision(match.id, 'RECONSIDERED')
                          }
                        >
                          Reconsider
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          icon={<Check className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void handleDecision(match.id, 'KEPT_REJECTED')
                          }
                        >
                          Keep rejected
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          icon={<X className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void handleDecision(match.id, 'DISMISSED')
                          }
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>Source reference: {match.sourceReference}</span>
                      <span className="tabular-nums">
                        Updated {formatDateTime(match.updatedAt)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
