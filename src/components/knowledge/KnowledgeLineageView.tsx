import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  GitBranch,
  History,
  Layers,
} from 'lucide-react';
import { EmptyState } from '@/src/components/common/EmptyState';
import type { KnowledgeUnit, LineageChangeType, LineageEvent } from '@/src/types';
import { formatDateTime } from '@/src/utils/formatters';

interface KnowledgeLineageViewProps {
  events: LineageEvent[];
  units: KnowledgeUnit[];
  onInspectUnit: (unitId: string) => void;
}

const CHANGE_FILTERS: Array<{ value: LineageChangeType | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All events' },
  { value: 'SUPERSEDED', label: 'Superseded' },
  { value: 'CONTRADICTED', label: 'Contradictions' },
  { value: 'PENDING_REVIEW', label: 'Pending review' },
  { value: 'EXTENDED', label: 'Extended' },
  { value: 'DUPLICATE_MERGED', label: 'Duplicates merged' },
  { value: 'APPROVED', label: 'Human approved' },
];

function renderEventIcon(type: LineageChangeType) {
  switch (type) {
    case 'CONTRADICTED':
      return <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />;
    case 'PENDING_REVIEW':
      return <Clock className="w-4 h-4 text-amber-500 shrink-0" />;
    case 'SUPERSEDED':
    case 'EXTENDED':
      return <GitBranch className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />;
    case 'APPROVED':
    case 'DISPUTE_RESOLVED':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    default:
      return <Layers className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

export function KnowledgeLineageView({
  events,
  units,
  onInspectUnit,
}: KnowledgeLineageViewProps) {
  const [filter, setFilter] = useState<LineageChangeType | 'ALL'>('ALL');

  const versionedUnits = units.filter(
    (u) =>
      u.versionHistory.length > 0 ||
      u.supersedesId ||
      u.supersededById ||
      u.contradictsIds.length > 0 ||
      u.status === 'PENDING'
  );

  const filteredEvents =
    filter === 'ALL' ? events : events.filter((e) => e.changeType === filter);

  if (events.length === 0) {
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <EmptyState
          icon={<History className="w-5 h-5" />}
          title="No knowledge lineage recorded yet"
          description="As documents are uploaded and updated, Knowly AI tracks duplicates merged, version extensions, supersessions, contradictions, and human review decisions here."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Evolution & Version Chains */}
      {versionedUnits.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Active Evolution Chains &amp; Versioned Knowledge ({versionedUnits.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Previous versions are preserved immutably — inspect how policies,
              decisions, and technical facts evolved across documents.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {versionedUnits.slice(0, 8).map((unit) => (
              <button
                key={unit.id}
                type="button"
                onClick={() => onInspectUnit(unit.id)}
                className="text-left rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 hover:border-blue-400 dark:hover:border-blue-600 transition-colors space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {unit.title}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    v{unit.version} · {unit.status}
                  </span>
                </div>

                {/* Mini visual version chain */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {unit.versionHistory.map((snap, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        v{snap.version} ({snap.status})
                      </span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  ))}
                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold">
                    v{unit.version} ({unit.status})
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {unit.validity.reviewReason || unit.summary || unit.content}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Chronological Lineage Log */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Lineage Audit Trail ({filteredEvents.length})
          </h2>
          <div className="flex flex-wrap gap-1">
            {CHANGE_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setFilter(item.value)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === item.value
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <ol className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredEvents.map((evt) => (
            <li key={evt.id} className="p-4 flex items-start gap-3">
              <div className="mt-0.5">{renderEventIcon(evt.changeType)}</div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {evt.changeType.replace(/_/g, ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectUnit(evt.knowledgeUnitId)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline text-left"
                    >
                      {evt.knowledgeUnitTitle}
                    </button>
                    {evt.relatedKnowledgeUnitTitle && evt.relatedKnowledgeUnitId && (
                      <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <ArrowRight className="w-3 h-3" />
                        <button
                          type="button"
                          onClick={() => onInspectUnit(evt.relatedKnowledgeUnitId!)}
                          className="hover:underline text-slate-700 dark:text-slate-300"
                        >
                          {evt.relatedKnowledgeUnitTitle}
                        </button>
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {formatDateTime(evt.timestamp)}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {evt.reason}
                </p>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                  <span>
                    {evt.sourceDocumentName} ({evt.sourceReference})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {evt.fromVersion ? `v${evt.fromVersion} → ` : ''}v{evt.toVersion}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(evt.confidence * 100)}% confidence
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>actor: {evt.actor}</span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
