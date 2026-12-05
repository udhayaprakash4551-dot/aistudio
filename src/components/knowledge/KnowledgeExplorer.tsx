import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  History,
  Loader2,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { knowledgeService } from '@/src/services/knowledge/knowledgeService';
import type {
  Document,
  KnowledgeStatus,
  KnowledgeUnit,
  KnowledgeUnitDetailResponse,
} from '@/src/types';
import { formatDateTime } from '@/src/utils/formatters';

interface KnowledgeExplorerProps {
  units: KnowledgeUnit[];
  documents: Document[];
  selectedUnitId: string | null;
  onSelectUnit: (unitId: string | null) => void;
  onReviewCompleted: () => Promise<void>;
  onJumpToGraphEntity?: (entityId: string) => void;
  onSyncKnowledge?: () => Promise<void>;
  isSyncing?: boolean;
}

const STATUS_FILTERS: Array<{ value: KnowledgeStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PENDING', label: 'Pending Review' },
  { value: 'DISPUTED', label: 'Disputed' },
  { value: 'SUPERSEDED', label: 'Superseded' },
];

function StatusDotLabel({ status }: { status: KnowledgeStatus }) {
  const styles: Record<KnowledgeStatus, { dot: string; text: string; label: string }> = {
    ACTIVE: {
      dot: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-400',
      label: 'Active',
    },
    PENDING: {
      dot: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-400',
      label: 'Pending',
    },
    DISPUTED: {
      dot: 'bg-red-500',
      text: 'text-red-700 dark:text-red-400',
      label: 'Disputed',
    },
    SUPERSEDED: {
      dot: 'bg-slate-400',
      text: 'text-slate-500 dark:text-slate-400',
      label: 'Superseded',
    },
  };
  const cfg = styles[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${cfg.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function KnowledgeExplorer({
  units,
  documents,
  selectedUnitId,
  onSelectUnit,
  onReviewCompleted,
  onJumpToGraphEntity,
  onSyncKnowledge,
  isSyncing = false,
}: KnowledgeExplorerProps) {
  const [statusFilter, setStatusFilter] = useState<KnowledgeStatus | 'ALL'>('ALL');
  const [documentFilter, setDocumentFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [detail, setDetail] = useState<KnowledgeUnitDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const filteredUnits = units.filter((u) => {
    if (statusFilter !== 'ALL' && u.status !== statusFilter) {
      return false;
    }
    if (
      documentFilter !== 'ALL' &&
      u.sourceDocumentId !== documentFilter &&
      !u.provenance.some((p) => p.documentId === documentFilter)
    ) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = [
        u.title,
        u.content,
        u.summary,
        u.category,
        u.sourceDocumentName,
        u.sourceReference,
        ...u.entityNames,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) {
        return false;
      }
    }
    return true;
  });

  useEffect(() => {
    if (!selectedUnitId) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);

    knowledgeService
      .getUnitDetail(selectedUnitId)
      .then((res) => {
        if (!cancelled) {
          setDetail(res);
          setReviewNote('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDetailError(
            err instanceof Error ? err.message : 'Unable to load knowledge details.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDetailLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedUnitId]);

  const handleReviewAction = async (
    action: 'approve_active' | 'approve_supersede' | 'reject' | 'mark_disputed'
  ) => {
    if (!detail) {
      return;
    }
    setReviewBusy(true);
    try {
      await knowledgeService.reviewUnit(detail.unit.id, {
        action,
        note: reviewNote.trim() || undefined,
      });
      await onReviewCompleted();
      const refreshed = await knowledgeService.getUnitDetail(detail.unit.id);
      setDetail(refreshed);
      setReviewNote('');
    } finally {
      setReviewBusy(false);
    }
  };

  if (units.length === 0) {
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <EmptyState
          icon={<GitBranch className="w-5 h-5" />}
          title="No structured knowledge units yet"
          description="Knowledge units are extracted automatically when documents finish processing. If you already have processed documents, run a knowledge sync to extract decisions, policies, entities, and relationships."
          action={
            onSyncKnowledge ? (
              <Button
                variant="primary"
                size="sm"
                disabled={isSyncing}
                onClick={() => void onSyncKnowledge()}
              >
                {isSyncing ? 'Extracting knowledge...' : 'Extract knowledge from documents'}
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Filter bar + structured Knowledge Unit list */}
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search knowledge units, entities, or source docs..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <select
              aria-label="Filter by source document"
              value={documentFilter}
              onChange={(e) => setDocumentFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200 max-w-[220px]"
            >
              <option value="ALL">All documents</option>
              {documents
                .filter((d) => d.status === 'processed')
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </div>

          <div
            role="tablist"
            aria-label="Filter by knowledge status"
            className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-100 dark:border-slate-800"
          >
            {STATUS_FILTERS.map((item) => {
              const count =
                item.value === 'ALL'
                  ? units.length
                  : units.filter((u) => u.status === item.value).length;
              const active = statusFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(item.value)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}{' '}
                  <span className="font-mono tabular-nums opacity-75 ml-0.5">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filteredUnits.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No knowledge units match your current filters.
            </div>
          ) : (
            filteredUnits.map((unit) => {
              const isSelected = unit.id === selectedUnitId;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => onSelectUnit(unit.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                        {unit.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {unit.summary || unit.content}
                      </p>
                    </div>
                    <div className="shrink-0 text-right space-y-1">
                      <StatusDotLabel status={unit.status} />
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                        v{unit.version} · {Math.round(unit.validity.confidence * 100)}%
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono uppercase text-slate-600 dark:text-slate-300">
                      {unit.category.replace(/_/g, ' ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 truncate max-w-[260px]">
                      <FileText className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {unit.sourceDocumentName} ({unit.sourceReference})
                    </span>
                    {unit.versionHistory.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-mono tabular-nums">
                          <History className="w-3 h-3" aria-hidden="true" />
                          {unit.versionHistory.length} prior version(s)
                        </span>
                      </>
                    )}
                    {unit.provenance.length > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {unit.provenance.length} sources
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right column: Knowledge Unit Inspector, Version History, Lineage & Human Review */}
      <div className="lg:col-span-5">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sticky top-6">
          {!selectedUnitId ? (
            <div className="py-12 text-center space-y-2">
              <GitBranch
                className="w-6 h-6 text-slate-400 mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Select a knowledge unit
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Inspect full provenance, version history, lineage transitions,
                connected graph entities, and review pending or disputed updates.
              </p>
            </div>
          ) : detailLoading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Loading knowledge details...</span>
            </div>
          ) : detailError || !detail ? (
            <div className="py-8 text-center text-xs text-red-600 dark:text-red-400">
              {detailError ?? 'Knowledge unit unavailable.'}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Header */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <StatusDotLabel status={detail.unit.status} />
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {detail.unit.id} · v{detail.unit.version}
                  </span>
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {detail.unit.title}
                </h2>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {detail.unit.content}
                </p>
              </div>

              {/* Validity & Review Notice */}
              {detail.unit.validity.reviewReason && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-0.5">
                    <p className="font-medium">
                      Validity &amp; Review Context ({Math.round(detail.unit.validity.confidence * 100)}% confidence)
                    </p>
                    <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                      {detail.unit.validity.reviewReason}
                    </p>
                  </div>
                </div>
              )}

              {/* Human Review Controls for PENDING or DISPUTED units */}
              {(detail.unit.status === 'PENDING' ||
                detail.unit.status === 'DISPUTED') && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Human Review Decision
                  </p>
                  <input
                    type="text"
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Optional review note explaining your decision..."
                    className="w-full h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={reviewBusy}
                      icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      onClick={() => void handleReviewAction('approve_active')}
                    >
                      Approve as Active
                    </Button>
                    {(detail.unit.candidateTargetId ||
                      detail.unit.contradictsIds.length > 0) && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={reviewBusy}
                        icon={<GitBranch className="w-3.5 h-3.5" />}
                        onClick={() =>
                          void handleReviewAction('approve_supersede')
                        }
                      >
                        Approve &amp; Supersede Prior
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={reviewBusy}
                      icon={<XCircle className="w-3.5 h-3.5" />}
                      className="text-red-600 dark:text-red-400"
                      onClick={() => void handleReviewAction('reject')}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              )}

              {/* Provenance */}
              <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Source Provenance ({detail.unit.provenance.length})
                </h3>
                <ul className="space-y-1.5 text-xs">
                  {detail.unit.provenance.map((prov, idx) => (
                    <li
                      key={`${prov.documentId}-${idx}`}
                      className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                    >
                      <span className="truncate font-medium">
                        {prov.documentName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {prov.sourceReference}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Linked Entities */}
              {detail.entities.length > 0 && (
                <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Connected Graph Entities ({detail.entities.length})
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.entities.map((ent) => (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() => onJumpToGraphEntity?.(ent.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        <span className="font-medium">{ent.canonicalName}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {ent.type}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Related / Conflicting / Superseded Counterparts */}
              {detail.relatedUnits.length > 0 && (
                <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Related Lineage Units ({detail.relatedUnits.length})
                  </h3>
                  <ul className="space-y-1.5">
                    {detail.relatedUnits.map((rel) => (
                      <li key={rel.id}>
                        <button
                          type="button"
                          onClick={() => onSelectUnit(rel.id)}
                          className="w-full text-left rounded-md border border-slate-200 dark:border-slate-800 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                              {rel.title}
                            </span>
                            <StatusDotLabel status={rel.status} />
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            v{rel.version} · {rel.sourceDocumentName} ({rel.sourceReference})
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Preserved Version History */}
              {detail.unit.versionHistory.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Preserved Version History ({detail.unit.versionHistory.length})
                  </h3>
                  <div className="space-y-2">
                    {detail.unit.versionHistory.map((snap, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                            v{snap.version} ({snap.status})
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {formatDateTime(snap.capturedAt)}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                          {snap.content}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {snap.sourceDocumentName} ({snap.sourceReference}) — {snap.changeReason}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Lineage Log for this unit */}
              {detail.lineage.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Lineage Events ({detail.lineage.length})
                  </h3>
                  <ol className="space-y-2">
                    {detail.lineage.slice(0, 8).map((evt) => (
                      <li
                        key={evt.id}
                        className="text-xs flex items-start gap-2 text-slate-600 dark:text-slate-300"
                      >
                        {evt.changeType === 'CONTRADICTED' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                        ) : evt.changeType === 'PENDING_REVIEW' ? (
                          <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        ) : (
                          <GitBranch className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                              {evt.changeType}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {formatDateTime(evt.timestamp)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-400 leading-relaxed">
                            {evt.reason}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
