import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileCheck2,
  History,
  RefreshCw,
  Repeat2,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { DecisionBriefsView } from '@/src/components/proactive/DecisionBriefsView';
import { KnowledgeEchoesView } from '@/src/components/proactive/KnowledgeEchoesView';
import { PremiseMonitorView } from '@/src/components/proactive/PremiseMonitorView';
import { RepeatedIdeasView } from '@/src/components/proactive/RepeatedIdeasView';
import { useDocuments } from '@/src/hooks/useDocuments';
import { proactiveService } from '@/src/services/proactive/proactiveService';
import type {
  DecisionBrief,
  DejaVuMatch,
  ForgottenEchoItem,
  PremiseAlert,
  PremiseRecord,
  ProactiveOverviewStats,
} from '@/src/types/proactive';

type ProactiveTab = 'echoes' | 'repeated' | 'premises' | 'briefs';

const VALID_TABS: ReadonlySet<ProactiveTab> = new Set([
  'echoes',
  'repeated',
  'premises',
  'briefs',
]);

const EMPTY_STATS: ProactiveOverviewStats = {
  echoCount: 0,
  totalDejaVuCount: 0,
  openDejaVuCount: 0,
  premiseCount: 0,
  validPremises: 0,
  brokenPremises: 0,
  unverifiablePremises: 0,
  needsReviewPremises: 0,
  openAlertCount: 0,
  totalAlertCount: 0,
  briefCount: 0,
};

export function ProactivePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { documents } = useDocuments();

  const tabFromUrl = searchParams.get('tab') as ProactiveTab | null;
  const activeTab: ProactiveTab =
    tabFromUrl && VALID_TABS.has(tabFromUrl) ? tabFromUrl : 'echoes';

  const [stats, setStats] = useState<ProactiveOverviewStats>(EMPTY_STATS);
  const [echoes, setEchoes] = useState<ForgottenEchoItem[]>([]);
  const [dejaVu, setDejaVu] = useState<DejaVuMatch[]>([]);
  const [premises, setPremises] = useState<PremiseRecord[]>([]);
  const [alerts, setAlerts] = useState<PremiseAlert[]>([]);
  const [briefs, setBriefs] = useState<DecisionBrief[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const processedDocuments = useMemo(
    () => documents.filter((d) => d.status === 'processed'),
    [documents]
  );

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await proactiveService.getOverview();
      setStats(res.stats);
      setEchoes(res.echoes);
      setDejaVu(res.dejaVu);
      setPremises(res.premises);
      setAlerts(res.alerts);
      setBriefs(res.briefs);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load Proactive & Decision Intelligence data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const setActiveTab = (tab: ProactiveTab) => {
    setSearchParams({ tab }, { replace: true });
  };

  const tabs: Array<{
    id: ProactiveTab;
    label: string;
    count: number;
    icon: typeof History;
  }> = [
    {
      id: 'echoes',
      label: 'Knowledge Echoes',
      count: stats.echoCount,
      icon: History,
    },
    {
      id: 'repeated',
      label: 'Repeated Ideas',
      count: stats.totalDejaVuCount,
      icon: Repeat2,
    },
    {
      id: 'premises',
      label: 'Premise Monitor',
      count: stats.premiseCount + stats.openAlertCount,
      icon: ShieldAlert,
    },
    {
      id: 'briefs',
      label: 'Decision Briefs',
      count: stats.briefCount,
      icon: FileCheck2,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Proactive &amp; Decision Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-3xl">
            Recover forgotten archive insights, catch repeated or previously
            rejected proposals, monitor decision assumptions for breaking changes,
            and export citation-backed executive decision briefs.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={isLoading}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={() => void loadOverview()}
        >
          Refresh
        </Button>
      </div>

      {/* Compact Real Metrics Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Knowledge Echoes
          </p>
          <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.echoCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Surfaced archive records
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Repeated Ideas
          </p>
          <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.totalDejaVuCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.openDejaVuCount} awaiting review
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Premise Monitor
          </p>
          <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.premiseCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.brokenPremises} broken · {stats.openAlertCount} open alerts
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Decision Briefs
          </p>
          <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.briefCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            PDF &amp; Markdown ready
          </p>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 px-4 py-3 flex items-center justify-between gap-3"
        >
          <p className="text-sm text-red-700 dark:text-red-400">{loadError}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadOverview()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Segmented 4-Section Navigation Bar */}
      <div
        role="tablist"
        aria-label="Decision intelligence sections"
        className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Section Panel */}
      {isLoading ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading Proactive &amp; Decision Intelligence...
        </div>
      ) : activeTab === 'echoes' ? (
        <KnowledgeEchoesView
          echoes={echoes}
          processedDocuments={processedDocuments}
          onUpdated={(nextEchoes, nextStats) => {
            setEchoes(nextEchoes);
            setStats(nextStats);
          }}
        />
      ) : activeTab === 'repeated' ? (
        <RepeatedIdeasView
          matches={dejaVu}
          processedDocuments={processedDocuments}
          onMatchesReplaced={(nextMatches, nextStats) => {
            setDejaVu(nextMatches);
            setStats(nextStats);
          }}
          onMatchUpdated={(updated, nextStats) => {
            setDejaVu((prev) =>
              prev.map((m) => (m.id === updated.id ? updated : m))
            );
            setStats(nextStats);
          }}
        />
      ) : activeTab === 'premises' ? (
        <PremiseMonitorView
          premises={premises}
          alerts={alerts}
          processedDocuments={processedDocuments}
          onDataUpdated={({ premises: nextP, alerts: nextA, stats: nextS }) => {
            if (nextP) setPremises(nextP);
            if (nextA) setAlerts(nextA);
            setStats(nextS);
          }}
        />
      ) : (
        <DecisionBriefsView
          briefs={briefs}
          processedDocuments={processedDocuments}
          onBriefsUpdated={(nextBriefs, nextStats) => {
            setBriefs(nextBriefs);
            setStats(nextStats);
          }}
        />
      )}
    </div>
  );
}
