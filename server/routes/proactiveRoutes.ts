import { Router } from 'express';
import { proactiveController } from '../controllers/proactiveController.ts';
import { requireAuth } from '../middleware/auth.ts';

export const proactiveRoutes = Router();

proactiveRoutes.use(requireAuth);

proactiveRoutes.get('/overview', proactiveController.getOverview);

// 1. Forgotten Knowledge Echoes
proactiveRoutes.get('/echoes', proactiveController.listEchoes);
proactiveRoutes.post('/echoes/search', proactiveController.searchEchoes);

// 2. Déjà-vu Detection (Repeated Ideas)
proactiveRoutes.get('/deja-vu', proactiveController.listDejaVu);
proactiveRoutes.post('/deja-vu/analyze', proactiveController.analyzeDejaVu);
proactiveRoutes.patch('/deja-vu/:id/reconsider', proactiveController.reconsiderDejaVu);

// 3. Premise Verification
proactiveRoutes.get('/premises', proactiveController.listPremises);
proactiveRoutes.post('/premises/extract', proactiveController.extractPremises);
proactiveRoutes.patch('/premises/:id', proactiveController.updatePremise);

// 4. Premise Watch Alerts
proactiveRoutes.get('/alerts', proactiveController.listAlerts);
proactiveRoutes.post('/watch/scan', proactiveController.scanPremiseWatch);
proactiveRoutes.patch('/alerts/:id', proactiveController.updateAlert);

// 5. Decision Briefs & Export
proactiveRoutes.get('/briefs', proactiveController.listBriefs);
proactiveRoutes.get('/briefs/:id', proactiveController.getBrief);
proactiveRoutes.post('/briefs/generate', proactiveController.generateBrief);
proactiveRoutes.get('/briefs/:id/export', proactiveController.exportBrief);
proactiveRoutes.delete('/briefs/:id', proactiveController.deleteBrief);
