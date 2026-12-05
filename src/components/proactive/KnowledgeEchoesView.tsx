import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, FileText, History, Search } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { proactiveService } from '@/src/services/proactive/proactiveService';
import type { Document } from '@/src/types/document';
import type {
  EchoCategory,
  ForgottenEchoItem,
  ProactiveOverviewStats,
} from '@/src/types/proactive';
import { formatDateTime } from '@/src/utils/formatters';

interface KnowledgeEchoesViewProps {
  echoes: ForgottenEchoItem[];
  processedDocuments: Document[];
  onUpdated: (
    nextEchoes: ForgottenEchoItem[],
    nextStats: ProactiveOverviewStats
  ) => void;
}

const CATEGORY_TEXT: Record<EchoCategory, { label: string; tone: string }> = {
  DECISION: {
    label: 'Past decision',
    tone: 'text-blue-700 dark:text-blue-400',
  },
  IDEA: {
    label: 'Archived idea',
    tone: 'text-indigo-700 dark:text-indigo-400',
  },
  SOLUTION: {
    label: 'Prior solution',
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  LESSON: {
    label: 'Lesson learned',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  POLICY: {
    label: 'Policy & rule',
    tone: 'text-slate-700 dark:text-slate-300',
  },
};

export function KnowledgeEchoesView({
  echoes,
  processedDocuments,
  onUpdated,
}: KnowledgeEchoesViewProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    const clean = query.trim();
    if (!clean) return;

    setIsSearching(true);
    setError(null);
    setLastSummary(null);

    try {
      const res = await proactiveService.searchEchoes({
        query: clean,
        documentIds: selectedDocId ? [selectedDocId] : undefined,
        limit: 5,
      });
      onUpdated(res.allEchoes, res.stats);
      setLastSummary(
        res.echoes.length > 0
          ? `Surfaced ${res.echoes.length} relevant echo${res.echoes.length === 1 ? '' : 'es'} from your document archive.`
          : 'No forgotten echoes matched this topic in your current documents.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to search forgotten knowledge echoes.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSearch}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Surface forgotten knowledge echoes
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Enter a current question, challenge, or decision focus. Echo scans older
            uploaded documents to recover overlooked decisions, ideas, and proven
            solutions with source citations.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7">
            <label htmlFor="echo-query" className="sr-only">
              Current question or topic
            </label>
            <input
              id="echo-query"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. How did we handle rate limiting or database failover in earlier reviews?"
              disabled={isSearching || processedDocuments.length === 0}
              className="w-full h-10 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:opacity-60"
            />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="echo-doc-scope" className="sr-only">
              Document scope
            </label>
            <select
              id="echo-doc-scope"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              disabled={isSearching || processedDocuments.length === 0}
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
              loading={isSearching}
              disabled={!query.trim() || processedDocuments.length === 0}
              icon={<Search className="w-4 h-4" />}
            >
              Find echoes
            </Button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {lastSummary && (
          <p className="text-sm text-slate-600 dark:text-slate-300">{lastSummary}</p>
        )}
      </form>

      {processedDocuments.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<History className="w-5 h-5" />}
            title="No processed documents available"
            description="Upload and process documents in your library first so Echo can recover past decisions and solutions."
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
      ) : echoes.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<History className="w-5 h-5" />}
            title="No knowledge echoes surfaced yet"
            description="Run a search above to uncover forgotten decisions, ideas, and solutions from your uploaded documents."
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Surfaced archive echoes
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {echoes.length} record{echoes.length === 1 ? '' : 's'} persisted
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {echoes.map((item) => {
              const cat = CATEGORY_TEXT[item.category] ?? CATEGORY_TEXT.IDEA;
              const matchPct = Math.round(item.relevanceScore * 100);
              return (
                <article
                  key={item.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className={`font-semibold uppercase tracking-wide ${cat.tone}`}>
                          {cat.label}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                          {matchPct}% relevance
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.documentAgeDays === 0
                            ? 'Uploaded today'
                            : `${item.documentAgeDays}d old source`}
                        </span>
                      </div>
                      <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h4>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/documents/${item.sourceDocumentId}`)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span className="max-w-[220px] truncate">
                        {item.sourceDocumentName}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {item.insight}
                  </p>

                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Why this is useful now
                    </p>
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {item.whyUseful}
                    </p>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="truncate max-w-2xl">
                      Citation: <strong className="font-medium text-slate-700 dark:text-slate-300">{item.sourceReference}</strong> — &ldquo;{item.excerpt}&rdquo;
                    </span>
                    <span className="tabular-nums whitespace-nowrap">
                      Query: &ldquo;{item.queryContext}&rdquo; · {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
