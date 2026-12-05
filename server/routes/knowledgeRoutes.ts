import { Router } from 'express';
import { knowledgeController } from '../controllers/knowledgeController.ts';
import { requireAuth } from '../middleware/auth.ts';

export const knowledgeRoutes = Router();

knowledgeRoutes.use(requireAuth);

knowledgeRoutes.get('/overview', knowledgeController.getOverview);
knowledgeRoutes.get('/units', knowledgeController.listUnits);
knowledgeRoutes.get('/units/:id', knowledgeController.getUnitDetail);
knowledgeRoutes.post('/units/:id/review', knowledgeController.reviewUnit);
knowledgeRoutes.get('/graph', knowledgeController.getGraph);
knowledgeRoutes.get('/lineage', knowledgeController.getLineage);
knowledgeRoutes.post('/extract/:documentId', knowledgeController.extractForDocument);
knowledgeRoutes.post('/extract-all', knowledgeController.extractAllMissing);
knowledgeRoutes.post('/ask', knowledgeController.askGraphQuestion);
