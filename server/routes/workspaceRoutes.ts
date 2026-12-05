import { Router } from 'express';
import { workspaceController } from '../controllers/workspaceController.ts';
import { requireAuth } from '../middleware/auth.ts';

export const workspaceRoutes = Router();

workspaceRoutes.use(requireAuth);

workspaceRoutes.get('/', workspaceController.listWorkspaces);
workspaceRoutes.post('/', workspaceController.createWorkspace);
workspaceRoutes.get('/:id', workspaceController.getWorkspace);
workspaceRoutes.patch('/:id', workspaceController.updateWorkspace);
workspaceRoutes.delete('/:id', workspaceController.deleteWorkspace);
workspaceRoutes.post('/:id/collections', workspaceController.createCollection);
workspaceRoutes.delete(
  '/:id/collections/:collectionId',
  workspaceController.deleteCollection
);
