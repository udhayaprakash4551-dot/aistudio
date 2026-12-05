import { useCallback, useEffect, useState } from 'react';
import {
  GitBranch,
  History,
  Loader2,
  MessageSquareText,
  Network,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { GraphQAPanel } from '@/src/components/knowledge/GraphQAPanel';
import { InteractiveKnowledgeGraph } from '@/src/components/knowledge/InteractiveKnowledgeGraph';
import { KnowledgeExplorer } from '@/src/components/knowledge/KnowledgeExplorer';
import { KnowledgeLineageView } from '@/src/components/knowledge/KnowledgeLineageView';
import { useAppContext } from '@/src/contexts/AppContext';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { knowledgeService } from '@/src/services/knowledge/knowledgeService';
import type {
  GraphEdge,
  GraphEntity,
  KnowledgeStats,
  KnowledgeUnit,
  LineageEvent,
} from '@/src/types';

type KnowledgeTab = 'explorer' | 'graph' | 'lineage' | 'qa';

const EMPTY_STATS: KnowledgeStats = {
  totalUnits: 0,
  activeUnits: 0,
  supersededUnits: 0,
  disputedUnits: 0,
  pendingUnits: 0,
  entityCount: 0,
  edgeCount: 0,
  lineageEventCount: 0,
};

export function KnowledgePage() {
  const { notify } = useAppContext();
  const { documents } = useDocuments();
  const { activeWorkspaceId } = useWorkspaces();

  const [activeTab, setActiveTab] = useState<KnowledgeTab>('explorer');
  const [units, setUnits] = useState<KnowledgeUnit[]>([]);
  const [entities, setEntities] = useState<GraphEntity[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [lineageEvents, setLineageEvents] = useState<LineageEvent[]>([]);
  const [stats, setStats] = useState<KnowledgeStats>(EMPTY_STATS);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [focusedEntityId, setFocusedEntityId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadKnowledgeData = useCallback(async () => {
    setLoadError(null);
    try {
      const [unitsRes, graphRes, lineageRes] = await Promise.all([
        knowledgeService.listUnits(),
        knowledgeService.getGraph(),
        knowledgeService.getLineage({ limit: 120 }),
      ]);
      setUnits(unitsRes.units);
      setStats(unitsRes.stats);
      setEntities(graphRes.entities);
      setEdges(graphRes.edges);
      setLineageEvents(lineageRes.events);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to load knowledge intelligence data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadKnowledgeData();
  }, [loadKnowledgeData]);

  const handleSyncFromDocuments = async () => {
    setIsSyncing(true);
    try {
      const result = await knowledgeService.extractAllMissing(false);
      await loadKnowledgeData();
      notify(
        result.processedCount > 0
          ? `Knowledge sync completed across ${result.processedCount} processed document(s).`
          : 'All processed documents are already synced into Knowledge Intelligence.',
        'success'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to sync knowledge from documents.',
        'error'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleJumpToGraphEntity = (entityId: string) => {
    setFocusedEntityId(entityId);
    setActiveTab('graph');
  };

  const handleInspectUnitFromSubView = (unitId: string) => {
    setSelectedUnitId(unitId);
    setActiveTab('explorer');
  };

  const reviewQueueCount = stats.pendingUnits + stats.disputedUnits;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Knowledge Intelligence
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Structured Knowledge Units with immutable version lineage, conflict
            review, an interactive entity Knowledge Graph, and multi-hop
            graph-steered Q&amp;A.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            disabled={isSyncing}
            icon={
              isSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )
            }
            onClick={() => void handleSyncFromDocuments()}
          >
            {isSyncing ? 'Syncing...' : 'Sync from documents'}
          </Button>
        </div>
      </div>

      {/* Compact Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Knowledge Units
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalUnits}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.activeUnits} active · {stats.supersededUnits} superseded
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Review Queue
          </p>
          <p
            className={`mt-1 text-xl font-semibold font-mono tabular-nums ${
              reviewQueueCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {reviewQueueCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.pendingUnits} pending · {stats.disputedUnits} disputed
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Knowledge Graph
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.entityCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            entities · {stats.edgeCount} relationships
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lineage Events
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.lineageEventCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            version &amp; provenance log
          </p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="Knowledge Intelligence views"
        className="inline-flex flex-wrap items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
      >
        {(
          [
            {
              id: 'explorer',
              label: 'Knowledge Explorer',
              icon: <GitBranch className="w-3.5 h-3.5" />,
            },
            {
              id: 'graph',
              label: 'Knowledge Graph',
              icon: <Network className="w-3.5 h-3.5" />,
            },
            {
              id: 'lineage',
              label: 'Version & Lineage',
              icon: <History className="w-3.5 h-3.5" />,
            },
            {
              id: 'qa',
              label: 'Graph Multi-Hop Q&A',
              icon: <MessageSquareText className="w-3.5 h-3.5" />,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-red-700 dark:text-red-300"
        >
          {loadError}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Loading Knowledge Intelligence memory and graph...</span>
        </div>
      ) : activeTab === 'explorer' ? (
        <KnowledgeExplorer
          units={units}
          documents={documents}
          selectedUnitId={selectedUnitId}
          onSelectUnit={setSelectedUnitId}
          onReviewCompleted={loadKnowledgeData}
          onJumpToGraphEntity={handleJumpToGraphEntity}
          onSyncKnowledge={handleSyncFromDocuments}
          isSyncing={isSyncing}
        />
      ) : activeTab === 'graph' ? (
        <InteractiveKnowledgeGraph
          entities={entities}
          edges={edges}
          focusedEntityId={focusedEntityId}
          onSelectEntity={setFocusedEntityId}
          onSelectKnowledgeUnit={handleInspectUnitFromSubView}
        />
      ) : activeTab === 'lineage' ? (
        <KnowledgeLineageView
          events={lineageEvents}
          units={units}
          onInspectUnit={handleInspectUnitFromSubView}
        />
      ) : (
        <GraphQAPanel
          documents={documents}
          workspaceId={activeWorkspaceId ?? undefined}
          onInspectUnit={handleInspectUnitFromSubView}
        />
      )}
    </div>
  );
}
