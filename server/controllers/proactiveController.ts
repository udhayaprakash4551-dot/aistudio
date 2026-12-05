import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.ts';
import {
  buildSafeBriefFileName,
  renderDecisionBriefMarkdown,
  renderDecisionBriefPdf,
} from '../services/proactive/decisionBriefExporter.ts';
import { proactiveIntelligenceService } from '../services/proactive/proactiveIntelligenceService.ts';
import { proactiveStore } from '../services/proactive/proactiveStore.ts';
import type {
  DejaVuReviewState,
  PremiseAlertStatus,
  PremiseStatus,
} from '../services/proactive/proactiveTypes.ts';

const VALID_DEJA_VU_STATES = new Set<DejaVuReviewState>([
  'OPEN',
  'RECONSIDERED',
  'KEPT_REJECTED',
  'DISMISSED',
]);

const VALID_PREMISE_STATUSES = new Set<PremiseStatus>([
  'VALID',
  'BROKEN',
  'UNVERIFIABLE',
  'NEEDS_REVIEW',
]);

const VALID_ALERT_STATUSES = new Set<PremiseAlertStatus>([
  'OPEN',
  'REVIEWED',
  'RESOLVED',
  'IGNORED',
]);

function getOwnerId(req: Request): string {
  const uid = req.authUser?.uid;
  if (!uid) {
    throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  }
  return uid;
}

function parseOptionalDocIds(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .map((id) => (typeof id === 'string' ? id.trim() : ''))
    .filter((id) => id.length > 0 && id.length <= 128);
  return cleaned.length > 0 ? cleaned.slice(0, 50) : undefined;
}

export const proactiveController = {
  getOverview(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const stats = proactiveStore.getOverviewStats(ownerId);
      const echoes = proactiveStore.listEchoes(ownerId, 20);
      const dejaVu = proactiveStore.listDejaVu(ownerId);
      const premises = proactiveStore.listPremises(ownerId);
      const alerts = proactiveStore.listAlerts(ownerId);
      const briefs = proactiveStore.listBriefs(ownerId);

      res.json({
        stats,
        echoes,
        dejaVu,
        premises,
        alerts,
        briefs,
      });
    } catch (error) {
      next(error);
    }
  },

  // ---- 1. Forgotten Knowledge Echoes ----

  listEchoes(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const limitRaw = Number(req.query.limit ?? 40);
      const limit = Number.isFinite(limitRaw)
        ? Math.max(1, Math.min(100, Math.round(limitRaw)))
        : 40;
      res.json({
        echoes: proactiveStore.listEchoes(ownerId, limit),
      });
    } catch (error) {
      next(error);
    }
  },

  async searchEchoes(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (!query || query.length > 1000) {
        throw new AppError(
          'Provide a question or topic between 1 and 1000 characters.',
          400,
          'INVALID_QUERY'
        );
      }

      const documentIds = parseOptionalDocIds(req.body?.documentIds);
      const limitRaw = Number(req.body?.limit ?? 5);
      const limit = Number.isFinite(limitRaw)
        ? Math.max(1, Math.min(8, Math.round(limitRaw)))
        : 5;

      const result = await proactiveIntelligenceService.findForgottenEchoes({
        ownerId,
        query,
        documentIds,
        limit,
      });

      res.json({
        echoes: result.echoes,
        allEchoes: proactiveStore.listEchoes(ownerId, 40),
        stats: proactiveStore.getOverviewStats(ownerId),
        model: result.model,
      });
    } catch (error) {
      next(error);
    }
  },

  // ---- 2. Déjà-vu Detection (Repeated Ideas) ----

  listDejaVu(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const stateRaw =
        typeof req.query.reviewState === 'string'
          ? (req.query.reviewState.toUpperCase() as DejaVuReviewState)
          : undefined;
      const reviewState =
        stateRaw && VALID_DEJA_VU_STATES.has(stateRaw) ? stateRaw : undefined;

      res.json({
        matches: proactiveStore.listDejaVu(ownerId, reviewState),
      });
    } catch (error) {
      next(error);
    }
  },

  async analyzeDejaVu(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const proposal =
        typeof req.body?.proposal === 'string' ? req.body.proposal.trim() : '';
      if (!proposal || proposal.length > 3000) {
        throw new AppError(
          'Provide a proposal or idea between 1 and 3000 characters.',
          400,
          'INVALID_PROPOSAL'
        );
      }

      const triggerDocumentId =
        typeof req.body?.triggerDocumentId === 'string' &&
        req.body.triggerDocumentId.trim()
          ? req.body.triggerDocumentId.trim()
          : null;
      const documentIds = parseOptionalDocIds(req.body?.documentIds);

      const result = await proactiveIntelligenceService.analyzeDejaVu({
        ownerId,
        proposal,
        triggerDocumentId,
        documentIds,
      });

      res.json({
        matches: result.matches,
        allMatches: proactiveStore.listDejaVu(ownerId),
        stats: proactiveStore.getOverviewStats(ownerId),
        model: result.model,
      });
    } catch (error) {
      next(error);
    }
  },

  reconsiderDejaVu(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const matchId = req.params.id?.trim();
      const reviewStateRaw =
        typeof req.body?.reviewState === 'string'
          ? (req.body.reviewState.toUpperCase() as DejaVuReviewState)
          : undefined;
      if (!matchId || !reviewStateRaw || !VALID_DEJA_VU_STATES.has(reviewStateRaw)) {
        throw new AppError(
          'A valid reviewState (OPEN, RECONSIDERED, KEPT_REJECTED, DISMISSED) is required.',
          400,
          'INVALID_REVIEW_STATE'
        );
      }

      const note =
        typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : undefined;

      const updated = proactiveIntelligenceService.reconsiderDejaVu({
        ownerId,
        matchId,
        reviewState: reviewStateRaw,
        note,
      });

      if (!updated) {
        throw new AppError('Repeated idea record not found.', 404, 'DEJA_VU_NOT_FOUND');
      }

      res.json({
        match: updated,
        stats: proactiveStore.getOverviewStats(ownerId),
      });
    } catch (error) {
      next(error);
    }
  },

  // ---- 3. Premise Verification ----

  listPremises(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const statusRaw =
        typeof req.query.status === 'string'
          ? (req.query.status.toUpperCase() as PremiseStatus)
          : undefined;
      const status =
        statusRaw && VALID_PREMISE_STATUSES.has(statusRaw) ? statusRaw : undefined;

      res.json({
        premises: proactiveStore.listPremises(ownerId, status),
      });
    } catch (error) {
      next(error);
    }
  },

  async extractPremises(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const documentIds = parseOptionalDocIds(req.body?.documentIds);
      const force = Boolean(req.body?.force);

      const result = await proactiveIntelligenceService.extractAndVerifyPremises({
        ownerId,
        documentIds,
        force,
      });

      res.json({
        premises: result.premises,
        newlyScannedDocs: result.newlyScannedDocs,
        skippedCachedDocs: result.skippedCachedDocs,
        model: result.model,
        stats: proactiveStore.getOverviewStats(ownerId),
      });
    } catch (error) {
      next(error);
    }
  },

  updatePremise(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const premiseId = req.params.id?.trim();
      const statusRaw =
        typeof req.body?.status === 'string'
          ? (req.body.status.toUpperCase() as PremiseStatus)
          : undefined;

      if (!premiseId || !statusRaw || !VALID_PREMISE_STATUSES.has(statusRaw)) {
        throw new AppError(
          'A valid premise status (VALID, BROKEN, UNVERIFIABLE, NEEDS_REVIEW) is required.',
          400,
          'INVALID_PREMISE_STATUS'
        );
      }

      const explanation =
        typeof req.body?.explanation === 'string'
          ? req.body.explanation.trim().slice(0, 600)
          : undefined;

      const updated = proactiveIntelligenceService.updatePremiseStatus({
        ownerId,
        premiseId,
        status: statusRaw,
        explanation,
      });

      if (!updated) {
        throw new AppError('Premise record not found.', 404, 'PREMISE_NOT_FOUND');
      }

      res.json({
        premise: updated,
        stats: proactiveStore.getOverviewStats(ownerId),
      });
    } catch (error) {
      next(error);
    }
  },

  // ---- 4. Premise Watch Alerts ----

  listAlerts(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const statusRaw =
        typeof req.query.status === 'string'
          ? (req.query.status.toUpperCase() as PremiseAlertStatus)
          : undefined;
      const status =
        statusRaw && VALID_ALERT_STATUSES.has(statusRaw) ? statusRaw : undefined;

      res.json({
        alerts: proactiveStore.listAlerts(ownerId, status),
      });
    } catch (error) {
      next(error);
    }
  },

  async scanPremiseWatch(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const documentId =
        typeof req.body?.documentId === 'string' && req.body.documentId.trim()
          ? req.body.documentId.trim()
          : undefined;
      const force = Boolean(req.body?.force);

      const result = await proactiveIntelligenceService.scanRecentDocumentsForPremiseWatch({
        ownerId,
        documentId,
        force,
      });

      res.json({
        alertsCreated: result.alertsCreated,
        scannedDocuments: result.scannedDocuments,
        allAlerts: proactiveStore.listAlerts(ownerId),
        premises: proactiveStore.listPremises(ownerId),
        stats: proactiveStore.getOverviewStats(ownerId),
      });
    } catch (error) {
      next(error);
    }
  },

  updateAlert(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const alertId = req.params.id?.trim();
      const statusRaw =
        typeof req.body?.status === 'string'
          ? (req.body.status.toUpperCase() as PremiseAlertStatus)
          : undefined;

      if (!alertId || !statusRaw || !VALID_ALERT_STATUSES.has(statusRaw)) {
        throw new AppError(
          'A valid alert status (OPEN, REVIEWED, RESOLVED, IGNORED) is required.',
          400,
          'INVALID_ALERT_STATUS'
        );
      }

      const resolutionNote =
        typeof req.body?.resolutionNote === 'string'
          ? req.body.resolutionNote.trim().slice(0, 500)
          : undefined;
      const applySuggestedPremiseStatus = Boolean(
        req.body?.applySuggestedPremiseStatus
      );

      const result = proactiveIntelligenceService.updatePremiseAlert({
        ownerId,
        alertId,
        status: statusRaw,
        resolutionNote,
        applySuggestedPremiseStatus,
      });

      if (!result) {
        throw new AppError('Premise alert not found.', 404, 'ALERT_NOT_FOUND');
      }

      res.json({
        alert: result.alert,
        updatedPremise: result.updatedPremise,
        stats: proactiveStore.getOverviewStats(ownerId),
      });
    } catch (error) {
      next(error);
    }
  },

  // ---- 5. Decision Briefs & Export ----

  listBriefs(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      res.json({
        briefs: proactiveStore.listBriefs(ownerId),
      });
    } catch (error) {
      next(error);
    }
  },

  getBrief(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const briefId = req.params.id?.trim();
      const brief = briefId ? proactiveStore.getBrief(briefId, ownerId) : undefined;
      if (!brief) {
        throw new AppError('Decision brief not found.', 404, 'BRIEF_NOT_FOUND');
      }
      res.json({ brief });
    } catch (error) {
      next(error);
    }
  },

  async generateBrief(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      if (!topic || topic.length > 500) {
        throw new AppError(
          'Provide a decision topic between 1 and 500 characters.',
          400,
          'INVALID_TOPIC'
        );
      }

      const documentIds = parseOptionalDocIds(req.body?.documentIds);
      const decisionUnitId =
        typeof req.body?.decisionUnitId === 'string' &&
        req.body.decisionUnitId.trim()
          ? req.body.decisionUnitId.trim()
          : undefined;

      const brief = await proactiveIntelligenceService.generateDecisionBrief({
        ownerId,
        topic,
        documentIds,
        decisionUnitId,
      });

      res.status(201).json({
        brief,
        allBriefs: proactiveStore.listBriefs(ownerId),
        stats: proactiveStore.getOverviewStats(ownerId),
      });
    } catch (error) {
      next(error);
    }
  },

  async exportBrief(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const briefId = req.params.id?.trim();
      const brief = briefId ? proactiveStore.getBrief(briefId, ownerId) : undefined;
      if (!brief) {
        throw new AppError('Decision brief not found.', 404, 'BRIEF_NOT_FOUND');
      }

      const format =
        typeof req.query.format === 'string'
          ? req.query.format.toLowerCase().trim()
          : 'md';

      if (format === 'pdf') {
        const pdfBuffer = await renderDecisionBriefPdf(brief);
        const fileName = buildSafeBriefFileName(brief.title, 'pdf');
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        res.send(pdfBuffer);
        return;
      }

      if (format === 'md' || format === 'markdown') {
        const markdown = renderDecisionBriefMarkdown(brief);
        const fileName = buildSafeBriefFileName(brief.title, 'md');
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        res.send(markdown);
        return;
      }

      throw new AppError(
        'Unsupported export format. Use format=pdf or format=md.',
        400,
        'INVALID_EXPORT_FORMAT'
      );
    } catch (error) {
      next(error);
    }
  },

  deleteBrief(req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = getOwnerId(req);
      const briefId = req.params.id?.trim();
      if (!briefId || !proactiveStore.deleteBrief(briefId, ownerId)) {
        throw new AppError('Decision brief not found.', 404, 'BRIEF_NOT_FOUND');
      }
      res.json({
        deleted: true,
        stats: proactiveStore.getOverviewStats(ownerId),
      });
    } catch (error) {
      next(error);
    }
  },
};
