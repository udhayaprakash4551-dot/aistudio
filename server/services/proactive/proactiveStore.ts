import fs from 'fs';
import {
  ensureStorageDirectories,
  resolveSafeKnowledgePath,
  writeJsonAtomicSync,
} from '../../config/storage.ts';
import type {
  DecisionBrief,
  DejaVuMatch,
  DejaVuReviewState,
  ForgottenEchoItem,
  PremiseAlert,
  PremiseAlertStatus,
  PremiseRecord,
  PremiseStatus,
  ProactiveOverviewStats,
  ProactiveScanMarker,
} from './proactiveTypes.ts';

interface PersistedProactiveState {
  schemaVersion: number;
  updatedAt: string;
  echoes: ForgottenEchoItem[];
  dejaVuMatches: DejaVuMatch[];
  premises: PremiseRecord[];
  alerts: PremiseAlert[];
  briefs: DecisionBrief[];
  premiseScanMarkers: ProactiveScanMarker[];
  watchScanMarkers: ProactiveScanMarker[];
}

export interface ProactiveCleanupResult {
  removedEchoes: number;
  removedDejaVu: number;
  removedPremises: number;
  removedAlerts: number;
  updatedBriefs: number;
}

const STATE_FILE_NAME = 'proactive-state.json';

class PersistentProactiveStore {
  private readonly statePath: string;
  private echoes = new Map<string, ForgottenEchoItem>();
  private dejaVuMatches = new Map<string, DejaVuMatch>();
  private premises = new Map<string, PremiseRecord>();
  private alerts = new Map<string, PremiseAlert>();
  private briefs = new Map<string, DecisionBrief>();
  private premiseScanMarkers = new Map<string, ProactiveScanMarker>();
  private watchScanMarkers = new Map<string, ProactiveScanMarker>();

  constructor() {
    ensureStorageDirectories();
    this.statePath = resolveSafeKnowledgePath(STATE_FILE_NAME);
    this.loadFromDisk();
  }

  private markerKey(ownerId: string, documentId: string): string {
    return `${ownerId}::${documentId}`;
  }

  private loadFromDisk(): void {
    if (!fs.existsSync(this.statePath)) {
      return;
    }
    try {
      const raw = fs.readFileSync(this.statePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedProactiveState>;
      for (const item of parsed.echoes ?? []) {
        if (item?.id && item?.ownerId) {
          this.echoes.set(item.id, item);
        }
      }
      for (const item of parsed.dejaVuMatches ?? []) {
        if (item?.id && item?.ownerId) {
          this.dejaVuMatches.set(item.id, item);
        }
      }
      for (const item of parsed.premises ?? []) {
        if (item?.id && item?.ownerId) {
          this.premises.set(item.id, item);
        }
      }
      for (const item of parsed.alerts ?? []) {
        if (item?.id && item?.ownerId) {
          this.alerts.set(item.id, item);
        }
      }
      for (const item of parsed.briefs ?? []) {
        if (item?.id && item?.ownerId) {
          this.briefs.set(item.id, item);
        }
      }
      for (const marker of parsed.premiseScanMarkers ?? []) {
        if (marker?.ownerId && marker?.documentId) {
          this.premiseScanMarkers.set(
            this.markerKey(marker.ownerId, marker.documentId),
            marker
          );
        }
      }
      for (const marker of parsed.watchScanMarkers ?? []) {
        if (marker?.ownerId && marker?.documentId) {
          this.watchScanMarkers.set(
            this.markerKey(marker.ownerId, marker.documentId),
            marker
          );
        }
      }
    } catch (error) {
      console.warn(
        '[Echo ProactiveStore] Failed to load persisted proactive state:',
        error
      );
    }
  }

  public persist(): void {
    const payload: PersistedProactiveState = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      echoes: Array.from(this.echoes.values()),
      dejaVuMatches: Array.from(this.dejaVuMatches.values()),
      premises: Array.from(this.premises.values()),
      alerts: Array.from(this.alerts.values()),
      briefs: Array.from(this.briefs.values()),
      premiseScanMarkers: Array.from(this.premiseScanMarkers.values()),
      watchScanMarkers: Array.from(this.watchScanMarkers.values()),
    };
    writeJsonAtomicSync(this.statePath, payload);
  }

  public reloadFromDisk(): void {
    this.echoes.clear();
    this.dejaVuMatches.clear();
    this.premises.clear();
    this.alerts.clear();
    this.briefs.clear();
    this.premiseScanMarkers.clear();
    this.watchScanMarkers.clear();
    this.loadFromDisk();
  }

  // ---- Forgotten Knowledge Echoes ----

  public listEchoes(ownerId: string, limit = 50): ForgottenEchoItem[] {
    return Array.from(this.echoes.values())
      .filter((e) => e.ownerId === ownerId)
      .sort(
        (a, b) =>
          b.createdAt.localeCompare(a.createdAt) ||
          b.relevanceScore - a.relevanceScore
      )
      .slice(0, limit);
  }

  public upsertEcho(
    item: ForgottenEchoItem,
    skipPersist = false
  ): ForgottenEchoItem {
    for (const existing of this.echoes.values()) {
      if (
        existing.ownerId === item.ownerId &&
        existing.fingerprint === item.fingerprint
      ) {
        const merged: ForgottenEchoItem = {
          ...existing,
          whyUseful: item.whyUseful,
          queryContext: item.queryContext,
          relevanceScore: Math.max(existing.relevanceScore, item.relevanceScore),
          createdAt: item.createdAt,
        };
        this.echoes.set(existing.id, merged);
        if (!skipPersist) this.persist();
        return merged;
      }
    }
    this.echoes.set(item.id, item);
    if (!skipPersist) this.persist();
    return item;
  }

  // ---- Déjà-vu / Repeated Ideas ----

  public listDejaVu(
    ownerId: string,
    reviewState?: DejaVuReviewState
  ): DejaVuMatch[] {
    return Array.from(this.dejaVuMatches.values())
      .filter(
        (m) =>
          m.ownerId === ownerId &&
          (!reviewState || m.reviewState === reviewState)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getDejaVu(id: string, ownerId: string): DejaVuMatch | undefined {
    const found = this.dejaVuMatches.get(id);
    return found && found.ownerId === ownerId ? found : undefined;
  }

  public upsertDejaVu(item: DejaVuMatch, skipPersist = false): DejaVuMatch {
    for (const existing of this.dejaVuMatches.values()) {
      if (
        existing.ownerId === item.ownerId &&
        existing.fingerprint === item.fingerprint
      ) {
        const merged: DejaVuMatch = {
          ...existing,
          proposalSummary: item.proposalSummary,
          stillRelevant: item.stillRelevant,
          relevancyAssessment: item.relevancyAssessment,
          similarityScore: Math.max(existing.similarityScore, item.similarityScore),
          updatedAt: new Date().toISOString(),
        };
        this.dejaVuMatches.set(existing.id, merged);
        if (!skipPersist) this.persist();
        return merged;
      }
    }
    this.dejaVuMatches.set(item.id, item);
    if (!skipPersist) this.persist();
    return item;
  }

  public updateDejaVuReview(
    id: string,
    ownerId: string,
    reviewState: DejaVuReviewState,
    reviewNote?: string
  ): DejaVuMatch | null {
    const existing = this.getDejaVu(id, ownerId);
    if (!existing) return null;
    const now = new Date().toISOString();
    const updated: DejaVuMatch = {
      ...existing,
      reviewState,
      reviewNote: reviewNote?.trim().slice(0, 500) || existing.reviewNote,
      reviewedAt: now,
      updatedAt: now,
    };
    this.dejaVuMatches.set(id, updated);
    this.persist();
    return updated;
  }

  // ---- Premise Verification ----

  public listPremises(ownerId: string, status?: PremiseStatus): PremiseRecord[] {
    return Array.from(this.premises.values())
      .filter((p) => p.ownerId === ownerId && (!status || p.status === status))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getPremise(id: string, ownerId: string): PremiseRecord | undefined {
    const found = this.premises.get(id);
    return found && found.ownerId === ownerId ? found : undefined;
  }

  public upsertPremise(
    record: PremiseRecord,
    skipPersist = false
  ): PremiseRecord {
    for (const existing of this.premises.values()) {
      if (
        existing.ownerId === record.ownerId &&
        existing.fingerprint === record.fingerprint
      ) {
        const evidenceMap = new Map(
          existing.supportingEvidence.map((ev) => [
            `${ev.documentId}:${ev.sourceReference}:${ev.excerpt.slice(0, 40)}`,
            ev,
          ])
        );
        for (const ev of record.supportingEvidence) {
          evidenceMap.set(
            `${ev.documentId}:${ev.sourceReference}:${ev.excerpt.slice(0, 40)}`,
            ev
          );
        }
        const merged: PremiseRecord = {
          ...existing,
          status: record.status,
          statusExplanation: record.statusExplanation,
          confidence: record.confidence,
          supportingEvidence: Array.from(evidenceMap.values()).slice(0, 8),
          lastCheckedAt: record.lastCheckedAt,
          updatedAt: new Date().toISOString(),
        };
        this.premises.set(existing.id, merged);
        if (!skipPersist) this.persist();
        return merged;
      }
    }
    this.premises.set(record.id, record);
    if (!skipPersist) this.persist();
    return record;
  }

  public updatePremiseStatus(
    id: string,
    ownerId: string,
    status: PremiseStatus,
    explanation?: string
  ): PremiseRecord | null {
    const existing = this.getPremise(id, ownerId);
    if (!existing) return null;
    const now = new Date().toISOString();
    const updated: PremiseRecord = {
      ...existing,
      status,
      statusExplanation:
        explanation?.trim().slice(0, 600) || existing.statusExplanation,
      lastCheckedAt: now,
      updatedAt: now,
    };
    this.premises.set(id, updated);
    this.persist();
    return updated;
  }

  // ---- Premise Watch Alerts ----

  public listAlerts(
    ownerId: string,
    status?: PremiseAlertStatus
  ): PremiseAlert[] {
    return Array.from(this.alerts.values())
      .filter((a) => a.ownerId === ownerId && (!status || a.status === status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getAlert(id: string, ownerId: string): PremiseAlert | undefined {
    const found = this.alerts.get(id);
    return found && found.ownerId === ownerId ? found : undefined;
  }

  public upsertAlert(alert: PremiseAlert, skipPersist = false): PremiseAlert {
    for (const existing of this.alerts.values()) {
      if (
        existing.ownerId === alert.ownerId &&
        existing.fingerprint === alert.fingerprint
      ) {
        const merged: PremiseAlert = {
          ...existing,
          severity: alert.severity,
          changeSummary: alert.changeSummary,
          evidenceExcerpt: alert.evidenceExcerpt,
          suggestedPremiseStatus: alert.suggestedPremiseStatus,
          updatedAt: new Date().toISOString(),
        };
        this.alerts.set(existing.id, merged);
        if (!skipPersist) this.persist();
        return merged;
      }
    }
    this.alerts.set(alert.id, alert);
    if (!skipPersist) this.persist();
    return alert;
  }

  public updateAlertStatus(
    id: string,
    ownerId: string,
    status: PremiseAlertStatus,
    resolutionNote?: string,
    applySuggestedPremiseStatus = false
  ): { alert: PremiseAlert; updatedPremise: PremiseRecord | null } | null {
    const existing = this.getAlert(id, ownerId);
    if (!existing) return null;
    const now = new Date().toISOString();
    const updated: PremiseAlert = {
      ...existing,
      status,
      resolutionNote:
        resolutionNote?.trim().slice(0, 500) || existing.resolutionNote,
      updatedAt: now,
    };
    this.alerts.set(id, updated);

    let updatedPremise: PremiseRecord | null = null;
    if (applySuggestedPremiseStatus && status === 'RESOLVED') {
      updatedPremise = this.updatePremiseStatus(
        existing.premiseId,
        ownerId,
        existing.suggestedPremiseStatus,
        `Updated via Premise Watch alert resolution: ${existing.changeSummary}`
      );
    } else {
      this.persist();
    }
    return { alert: updated, updatedPremise };
  }

  // ---- Decision Briefs ----

  public listBriefs(ownerId: string): DecisionBrief[] {
    return Array.from(this.briefs.values())
      .filter((b) => b.ownerId === ownerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getBrief(id: string, ownerId: string): DecisionBrief | undefined {
    const found = this.briefs.get(id);
    return found && found.ownerId === ownerId ? found : undefined;
  }

  public saveBrief(brief: DecisionBrief): DecisionBrief {
    this.briefs.set(brief.id, brief);
    this.persist();
    return brief;
  }

  public deleteBrief(id: string, ownerId: string): boolean {
    const found = this.getBrief(id, ownerId);
    if (!found) return false;
    this.briefs.delete(id);
    this.persist();
    return true;
  }

  // ---- Scan Markers (avoid duplicate API calls) ----

  public getPremiseScanMarker(
    ownerId: string,
    documentId: string
  ): ProactiveScanMarker | undefined {
    return this.premiseScanMarkers.get(this.markerKey(ownerId, documentId));
  }

  public setPremiseScanMarker(
    marker: ProactiveScanMarker,
    skipPersist = false
  ): void {
    this.premiseScanMarkers.set(
      this.markerKey(marker.ownerId, marker.documentId),
      marker
    );
    if (!skipPersist) this.persist();
  }

  public getWatchScanMarker(
    ownerId: string,
    documentId: string
  ): ProactiveScanMarker | undefined {
    return this.watchScanMarkers.get(this.markerKey(ownerId, documentId));
  }

  public setWatchScanMarker(
    marker: ProactiveScanMarker,
    skipPersist = false
  ): void {
    this.watchScanMarkers.set(
      this.markerKey(marker.ownerId, marker.documentId),
      marker
    );
    if (!skipPersist) this.persist();
  }

  // ---- Stats & Cascade Cleanup ----

  public getOverviewStats(ownerId: string): ProactiveOverviewStats {
    const echoes = this.listEchoes(ownerId, 1000);
    const dejaVu = this.listDejaVu(ownerId);
    const premises = this.listPremises(ownerId);
    const alerts = this.listAlerts(ownerId);
    const briefs = this.listBriefs(ownerId);

    return {
      echoCount: echoes.length,
      totalDejaVuCount: dejaVu.length,
      openDejaVuCount: dejaVu.filter((d) => d.reviewState === 'OPEN').length,
      premiseCount: premises.length,
      validPremises: premises.filter((p) => p.status === 'VALID').length,
      brokenPremises: premises.filter((p) => p.status === 'BROKEN').length,
      unverifiablePremises: premises.filter((p) => p.status === 'UNVERIFIABLE')
        .length,
      needsReviewPremises: premises.filter((p) => p.status === 'NEEDS_REVIEW')
        .length,
      openAlertCount: alerts.filter((a) => a.status === 'OPEN').length,
      totalAlertCount: alerts.length,
      briefCount: briefs.length,
    };
  }

  public deleteByDocumentId(
    documentId: string,
    ownerId: string
  ): ProactiveCleanupResult {
    let removedEchoes = 0;
    let removedDejaVu = 0;
    let removedPremises = 0;
    let removedAlerts = 0;
    let updatedBriefs = 0;

    for (const [id, item] of Array.from(this.echoes.entries())) {
      if (item.ownerId === ownerId && item.sourceDocumentId === documentId) {
        this.echoes.delete(id);
        removedEchoes += 1;
      }
    }

    for (const [id, item] of Array.from(this.dejaVuMatches.entries())) {
      if (
        item.ownerId === ownerId &&
        (item.sourceDocumentId === documentId ||
          item.triggerDocumentId === documentId)
      ) {
        this.dejaVuMatches.delete(id);
        removedDejaVu += 1;
      }
    }

    const removedPremiseIds = new Set<string>();
    for (const [id, item] of Array.from(this.premises.entries())) {
      if (item.ownerId !== ownerId) continue;
      if (item.sourceDocumentId === documentId) {
        this.premises.delete(id);
        removedPremiseIds.add(id);
        removedPremises += 1;
      } else {
        const filteredEv = item.supportingEvidence.filter(
          (ev) => ev.documentId !== documentId
        );
        if (filteredEv.length !== item.supportingEvidence.length) {
          this.premises.set(id, {
            ...item,
            supportingEvidence: filteredEv,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }

    for (const [id, alert] of Array.from(this.alerts.entries())) {
      if (
        alert.ownerId === ownerId &&
        (alert.triggerDocumentId === documentId ||
          removedPremiseIds.has(alert.premiseId))
      ) {
        this.alerts.delete(id);
        removedAlerts += 1;
      }
    }

    for (const [id, brief] of Array.from(this.briefs.entries())) {
      if (brief.ownerId !== ownerId) continue;
      if (brief.sourceDocumentIds.includes(documentId)) {
        const nextIds = brief.sourceDocumentIds.filter((d) => d !== documentId);
        this.briefs.set(id, {
          ...brief,
          sourceDocumentIds: nextIds,
          supportingEvidence: brief.supportingEvidence.filter(
            (ev) => ev.documentId !== documentId
          ),
          updatedAt: new Date().toISOString(),
        });
        updatedBriefs += 1;
      }
    }

    this.premiseScanMarkers.delete(this.markerKey(ownerId, documentId));
    this.watchScanMarkers.delete(this.markerKey(ownerId, documentId));

    if (
      removedEchoes > 0 ||
      removedDejaVu > 0 ||
      removedPremises > 0 ||
      removedAlerts > 0 ||
      updatedBriefs > 0
    ) {
      this.persist();
    }

    return {
      removedEchoes,
      removedDejaVu,
      removedPremises,
      removedAlerts,
      updatedBriefs,
    };
  }
}

export const proactiveStore = new PersistentProactiveStore();
