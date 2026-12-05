import { apiFetchBlob, apiRequest } from '@/src/services/api/httpClient';
import type {
  DecisionBrief,
  DejaVuMatch,
  DejaVuReviewState,
  ForgottenEchoItem,
  PremiseAlert,
  PremiseAlertStatus,
  PremiseRecord,
  PremiseStatus,
  ProactiveOverviewResponse,
  ProactiveOverviewStats,
} from '@/src/types/proactive';

function buildSafeDownloadName(title: string, ext: 'pdf' | 'md'): string {
  const slug = (title || 'decision-brief')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `echo-decision-brief-${slug || 'report'}.${ext}`;
}

const DEFAULT_PROACTIVE_STATS: ProactiveOverviewStats = {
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

export const proactiveService = {
  async getOverview(): Promise<ProactiveOverviewResponse> {
    const data = await apiRequest<Partial<ProactiveOverviewResponse>>(
      '/proactive/overview'
    );
    return {
      stats: { ...DEFAULT_PROACTIVE_STATS, ...(data?.stats ?? {}) },
      echoes: Array.isArray(data?.echoes) ? data.echoes : [],
      dejaVu: Array.isArray(data?.dejaVu) ? data.dejaVu : [],
      premises: Array.isArray(data?.premises) ? data.premises : [],
      alerts: Array.isArray(data?.alerts) ? data.alerts : [],
      briefs: Array.isArray(data?.briefs) ? data.briefs : [],
    };
  },

  // 1. Forgotten Knowledge Echoes
  async searchEchoes(params: {
    query: string;
    documentIds?: string[];
    limit?: number;
  }): Promise<{
    echoes: ForgottenEchoItem[];
    allEchoes: ForgottenEchoItem[];
    stats: ProactiveOverviewStats;
    model: string;
  }> {
    return apiRequest('/proactive/echoes/search', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  // 2. Déjà-vu Detection (Repeated Ideas)
  async analyzeDejaVu(params: {
    proposal: string;
    triggerDocumentId?: string | null;
    documentIds?: string[];
  }): Promise<{
    matches: DejaVuMatch[];
    allMatches: DejaVuMatch[];
    stats: ProactiveOverviewStats;
    model: string;
  }> {
    return apiRequest('/proactive/deja-vu/analyze', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async reconsiderDejaVu(
    matchId: string,
    reviewState: DejaVuReviewState,
    note?: string
  ): Promise<{ match: DejaVuMatch; stats: ProactiveOverviewStats }> {
    return apiRequest(`/proactive/deja-vu/${encodeURIComponent(matchId)}/reconsider`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewState, note }),
    });
  },

  // 3. Premise Verification
  async extractPremises(params?: {
    documentIds?: string[];
    force?: boolean;
  }): Promise<{
    premises: PremiseRecord[];
    newlyScannedDocs: number;
    skippedCachedDocs: number;
    model: string | null;
    stats: ProactiveOverviewStats;
  }> {
    return apiRequest('/proactive/premises/extract', {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    });
  },

  async updatePremiseStatus(
    premiseId: string,
    status: PremiseStatus,
    explanation?: string
  ): Promise<{ premise: PremiseRecord; stats: ProactiveOverviewStats }> {
    return apiRequest(`/proactive/premises/${encodeURIComponent(premiseId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, explanation }),
    });
  },

  // 4. Premise Watch Alerts
  async scanPremiseWatch(params?: {
    documentId?: string;
    force?: boolean;
  }): Promise<{
    alertsCreated: PremiseAlert[];
    scannedDocuments: number;
    allAlerts: PremiseAlert[];
    premises: PremiseRecord[];
    stats: ProactiveOverviewStats;
  }> {
    return apiRequest('/proactive/watch/scan', {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    });
  },

  async updateAlertStatus(
    alertId: string,
    status: PremiseAlertStatus,
    options?: {
      resolutionNote?: string;
      applySuggestedPremiseStatus?: boolean;
    }
  ): Promise<{
    alert: PremiseAlert;
    updatedPremise: PremiseRecord | null;
    stats: ProactiveOverviewStats;
  }> {
    return apiRequest(`/proactive/alerts/${encodeURIComponent(alertId)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        resolutionNote: options?.resolutionNote,
        applySuggestedPremiseStatus: options?.applySuggestedPremiseStatus,
      }),
    });
  },

  // 5. Decision Briefs & Export
  async generateBrief(params: {
    topic: string;
    documentIds?: string[];
    decisionUnitId?: string;
  }): Promise<{
    brief: DecisionBrief;
    allBriefs: DecisionBrief[];
    stats: ProactiveOverviewStats;
  }> {
    return apiRequest('/proactive/briefs/generate', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async deleteBrief(
    briefId: string
  ): Promise<{ deleted: boolean; stats: ProactiveOverviewStats }> {
    return apiRequest(`/proactive/briefs/${encodeURIComponent(briefId)}`, {
      method: 'DELETE',
    });
  },

  async downloadBrief(
    brief: DecisionBrief,
    format: 'pdf' | 'md'
  ): Promise<void> {
    const { blob } = await apiFetchBlob(
      `/proactive/briefs/${encodeURIComponent(brief.id)}/export?format=${format}`
    );
    const objectUrl = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = buildSafeDownloadName(brief.title, format);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    }
  },
};
