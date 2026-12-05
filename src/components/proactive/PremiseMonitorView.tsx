import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Eye,
  FileText,
  HelpCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { proactiveService } from '@/src/services/proactive/proactiveService';
import type { Document } from '@/src/types/document';
import type {
  PremiseAlert,
  PremiseAlertStatus,
  PremiseRecord,
  PremiseStatus,
  ProactiveOverviewStats,
} from '@/src/types/proactive';
import { formatDateTime } from '@/src/utils/formatters';

interface PremiseMonitorViewProps {
  premises: PremiseRecord[];
  alerts: PremiseAlert[];
  processedDocuments: Document[];
  onDataUpdated: (payload: {
    premises?: PremiseRecord[];
    alerts?: PremiseAlert[];
    stats: ProactiveOverviewStats;
  }) => void;
}

const PREMISE_STATUS_META: Record<
  PremiseStatus,
  { label: string; tone: string; icon: typeof ShieldCheck }
> = {
  VALID: {
    label: 'Valid',
    tone: 'text-emerald-700 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  BROKEN: {
    label: 'Broken',
    tone: 'text-red-700 dark:text-red-400',
    icon: XCircle,
  },
  NEEDS_REVIEW: {
    label: 'Needs review',
    tone: 'text-amber-700 dark:text-amber-400',
    icon: AlertTriangle,
  },
  UNVERIFIABLE: {
    label: 'Unverifiable',
    tone: 'text-slate-600 dark:text-slate-400',
    icon: HelpCircle,
  },
};

const SEVERITY_TONE: Record<PremiseAlert['severity'], string> = {
  HIGH: 'text-red-700 dark:text-red-400',
  MEDIUM: 'text-amber-700 dark:text-amber-400',
  LOW: 'text-slate-600 dark:text-slate-400',
};

const ALERT_STATUS_LABELS: Record<PremiseAlertStatus, string> = {
  OPEN: 'Open',
  REVIEWED: 'Reviewed',
  RESOLVED: 'Resolved',
  IGNORED: 'Ignored',
};

export function PremiseMonitorView({
  premises,
  alerts,
  processedDocuments,
  onDataUpdated,
}: PremiseMonitorViewProps) {
  const navigate = useNavigate();
  const [premiseFilter, setPremiseFilter] = useState<'ALL' | PremiseStatus>('ALL');
  const [alertFilter, setAlertFilter] = useState<'ALL' | PremiseAlertStatus>('OPEN');
  const [isExtracting, setIsExtracting] = useState(false);
  const [isScanningWatch, setIsScanningWatch] = useState(false);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [busyPremiseId, setBusyPremiseId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleExtractPremises = async (force: boolean) => {
    setIsExtracting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await proactiveService.extractPremises({ force });
      onDataUpdated({ premises: res.premises, stats: res.stats });
      if (res.newlyScannedDocs === 0 && res.skippedCachedDocs > 0) {
        setNotice(
          `All ${res.skippedCachedDocs} document(s) are already verified. Use Force re-verify to re-evaluate against newer files.`
        );
      } else {
        setNotice(
          `Verified assumptions across ${res.newlyScannedDocs} document(s). Tracking ${res.premises.length} premise(s).`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to extract and verify premises.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleScanWatch = async (force: boolean) => {
    setIsScanningWatch(true);
    setError(null);
    setNotice(null);
    try {
      const res = await proactiveService.scanPremiseWatch({ force });
      onDataUpdated({
        alerts: res.allAlerts,
        premises: res.premises,
        stats: res.stats,
      });
      setNotice(
        res.alertsCreated.length > 0
          ? `Premise Watch detected ${res.alertsCreated.length} change alert${res.alertsCreated.length === 1 ? '' : 's'} across ${res.scannedDocuments} document(s).`
          : `Scanned ${res.scannedDocuments} document(s). No new premise contradictions detected.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to run Premise Watch scan.'
      );
    } finally {
      setIsScanningWatch(false);
    }
  };

  const handleAlertAction = async (
    alert: PremiseAlert,
    status: PremiseAlertStatus,
    applySuggested = false
  ) => {
    setBusyAlertId(alert.id);
    setError(null);
    try {
      const res = await proactiveService.updateAlertStatus(alert.id, status, {
        applySuggestedPremiseStatus: applySuggested,
      });
      const nextAlerts = alerts.map((a) => (a.id === alert.id ? res.alert : a));
      const nextPremises = res.updatedPremise
        ? premises.map((p) =>
            p.id === res.updatedPremise!.id ? res.updatedPremise! : p
          )
        : premises;
      onDataUpdated({
        alerts: nextAlerts,
        premises: nextPremises,
        stats: res.stats,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update alert status.'
      );
    } finally {
      setBusyAlertId(null);
    }
  };

  const handlePremiseStatusChange = async (
    premiseId: string,
    status: PremiseStatus
  ) => {
    setBusyPremiseId(premiseId);
    setError(null);
    try {
      const res = await proactiveService.updatePremiseStatus(premiseId, status);
      const nextPremises = premises.map((p) =>
        p.id === premiseId ? res.premise : p
      );
      onDataUpdated({ premises: nextPremises, stats: res.stats });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update premise status.'
      );
    } finally {
      setBusyPremiseId(null);
    }
  };

  const visibleAlerts =
    alertFilter === 'ALL'
      ? alerts
      : alerts.filter((a) => a.status === alertFilter);
  const visiblePremises =
    premiseFilter === 'ALL'
      ? premises
      : premises.filter((p) => p.status === premiseFilter);

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Premise verification &amp; automatic change watch
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Extract underlying assumptions behind documented decisions, classify each
              as Valid, Broken, Needs Review, or Unverifiable, and automatically watch
              newly uploaded files for changes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              loading={isExtracting}
              disabled={processedDocuments.length === 0 || isScanningWatch}
              icon={<ShieldCheck className="w-3.5 h-3.5" />}
              onClick={() => void handleExtractPremises(false)}
            >
              Verify assumptions
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={
                processedDocuments.length === 0 || isExtracting || isScanningWatch
              }
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={() => void handleExtractPremises(true)}
            >
              Re-verify all
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={isScanningWatch}
              disabled={premises.length === 0 || isExtracting}
              icon={<BellRing className="w-3.5 h-3.5" />}
              onClick={() => void handleScanWatch(true)}
            >
              Run Premise Watch
            </Button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {notice && (
          <p className="text-sm text-slate-600 dark:text-slate-300">{notice}</p>
        )}
      </div>

      {/* Section A: Premise Watch Alerts */}
      <section aria-label="Premise watch alerts" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Premise Watch alerts
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              · {alerts.filter((a) => a.status === 'OPEN').length} open
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['OPEN', 'ALL', 'REVIEWED', 'RESOLVED', 'IGNORED'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setAlertFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    alertFilter === st
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {st === 'ALL' ? `All (${alerts.length})` : ALERT_STATUS_LABELS[st]}
                </button>
              )
            )}
          </div>
        </div>

        {visibleAlerts.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            {alerts.length === 0
              ? 'No Premise Watch alerts yet. Newly uploaded documents are automatically checked against verified assumptions.'
              : 'No alerts match the selected filter.'}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAlerts.map((alert) => {
              const busy = busyAlertId === alert.id;
              return (
                <article
                  key={alert.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span
                          className={`font-semibold uppercase tracking-wide ${SEVERITY_TONE[alert.severity]}`}
                        >
                          {alert.severity} severity
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {ALERT_STATUS_LABELS[alert.status]}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Suggested status:{' '}
                          <strong className="font-semibold text-slate-800 dark:text-slate-200">
                            {PREMISE_STATUS_META[alert.suggestedPremiseStatus].label}
                          </strong>
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Affected decision: {alert.affectedDecisionTitle}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Premise: {alert.premiseStatement}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/documents/${alert.triggerDocumentId}`)
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span className="max-w-[210px] truncate">
                        {alert.triggerDocumentName}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {alert.changeSummary}
                  </p>

                  <p className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                    Evidence ({alert.triggerSourceReference}): &ldquo;
                    {alert.evidenceExcerpt}&rdquo;
                  </p>

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Raised {formatDateTime(alert.createdAt)}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {alert.status !== 'REVIEWED' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          icon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void handleAlertAction(alert, 'REVIEWED', false)
                          }
                        >
                          Mark reviewed
                        </Button>
                      )}
                      {alert.status !== 'RESOLVED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void handleAlertAction(alert, 'RESOLVED', true)
                          }
                        >
                          Resolve &amp; apply
                        </Button>
                      )}
                      {alert.status !== 'IGNORED' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            void handleAlertAction(alert, 'IGNORED', false)
                          }
                        >
                          Ignore
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section B: Verified Decision Premises */}
      <section aria-label="Verified decision assumptions" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tracked assumptions &amp; premises
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              · {premises.length} total
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              ['ALL', 'BROKEN', 'NEEDS_REVIEW', 'VALID', 'UNVERIFIABLE'] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPremiseFilter(st)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  premiseFilter === st
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {st === 'ALL'
                  ? `All (${premises.length})`
                  : PREMISE_STATUS_META[st].label}
              </button>
            ))}
          </div>
        </div>

        {processedDocuments.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <EmptyState
              icon={<ShieldAlert className="w-5 h-5" />}
              title="No processed documents available"
              description="Upload and process decision documents so Echo can extract and verify underlying assumptions."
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
        ) : premises.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <EmptyState
              icon={<ShieldCheck className="w-5 h-5" />}
              title="No premises extracted yet"
              description="Click Verify assumptions above to identify conditions behind documented decisions and verify them across your library."
            />
          </div>
        ) : visiblePremises.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No premises match the selected status filter.
          </div>
        ) : (
          <div className="space-y-3">
            {visiblePremises.map((premise) => {
              const meta = PREMISE_STATUS_META[premise.status];
              const StatusIcon = meta.icon;
              const busy = busyPremiseId === premise.id;

              return (
                <article
                  key={premise.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wide ${meta.tone}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5" />
                          {meta.label}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {Math.round(premise.confidence * 100)}% confidence
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Decision: {premise.decisionTitle}
                        </span>
                      </div>
                      <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {premise.premiseStatement}
                      </h4>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label htmlFor={`premise-st-${premise.id}`} className="sr-only">
                        Update premise status
                      </label>
                      <select
                        id={`premise-st-${premise.id}`}
                        value={premise.status}
                        disabled={busy}
                        onChange={(e) =>
                          void handlePremiseStatusChange(
                            premise.id,
                            e.target.value as PremiseStatus
                          )
                        }
                        className="h-8 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                      >
                        <option value="VALID">Valid</option>
                        <option value="BROKEN">Broken</option>
                        <option value="NEEDS_REVIEW">Needs review</option>
                        <option value="UNVERIFIABLE">Unverifiable</option>
                      </select>
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {premise.statusExplanation}
                  </p>

                  {premise.supportingEvidence.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Supporting &amp; contradicting evidence
                      </p>
                      <div className="space-y-1.5">
                        {premise.supportingEvidence.map((ev, idx) => (
                          <div
                            key={`${premise.id}-ev-${idx}`}
                            className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs flex flex-wrap items-baseline justify-between gap-2"
                          >
                            <span className="text-slate-700 dark:text-slate-300">
                              <strong
                                className={`font-semibold mr-1.5 ${
                                  ev.stance === 'CONTRADICTS'
                                    ? 'text-red-700 dark:text-red-400'
                                    : ev.stance === 'SUPPORTS'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                [{ev.stance}]
                              </strong>
                              &ldquo;{ev.excerpt}&rdquo;
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/documents/${ev.documentId}`)
                              }
                              className="text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                            >
                              {ev.documentName} · {ev.sourceReference}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/documents/${premise.sourceDocumentId}`)
                      }
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>
                        Origin: {premise.sourceDocumentName} ({premise.sourceReference})
                      </span>
                    </button>
                    <span className="tabular-nums">
                      Checked {formatDateTime(premise.lastCheckedAt)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
