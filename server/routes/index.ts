import { Router } from 'express';
import { serverEnv } from '../config/env.ts';
import { aiRoutes } from './aiRoutes.ts';
import { documentRoutes } from './documentRoutes.ts';
import { knowledgeRoutes } from './knowledgeRoutes.ts';
import { workspaceRoutes } from './workspaceRoutes.ts';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'knowly-ai-api',
    storage: 'persistent',
    auth: serverEnv.firebaseProjectId ? 'firebase' : 'unconfigured',
    maxFileSizeMb: serverEnv.maxFileSizeMb,
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/documents', documentRoutes);
apiRouter.use('/workspaces', workspaceRoutes);
apiRouter.use('/ai', aiRoutes);
apiRouter.use('/knowledge', knowledgeRoutes);
