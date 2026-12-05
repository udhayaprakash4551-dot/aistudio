import { Router } from 'express';
import { aiController } from '../controllers/aiController.ts';
import { requireAuth } from '../middleware/auth.ts';

export const aiRoutes = Router();

aiRoutes.get('/status', aiController.getStatus);

aiRoutes.post('/summarize', requireAuth, aiController.summarize);
aiRoutes.post('/ask', requireAuth, aiController.ask);
aiRoutes.post('/search', requireAuth, aiController.semanticSearch);
aiRoutes.post('/reindex', requireAuth, aiController.reindexDocuments);
aiRoutes.post('/topics', requireAuth, aiController.extractTopics);
aiRoutes.post('/notes', requireAuth, aiController.generateNotes);
aiRoutes.post('/definitions', requireAuth, aiController.extractDefinitions);
aiRoutes.post('/quiz', requireAuth, aiController.generateQuiz);
