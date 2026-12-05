import type { NextFunction, Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { knowledgeRepository } from '../services/documentStore.ts';

export const workspaceController = {
  listWorkspaces(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const workspaces = knowledgeRepository.listWorkspaces(user.uid);
      const documents = knowledgeRepository.listDocuments(user.uid);

      const enriched = workspaces.map((workspace) => ({
        ...workspace,
        documentCount: documents.filter((doc) => doc.workspaceId === workspace.id)
          .length,
      }));

      res.json({ workspaces: enriched });
    } catch (error) {
      next(error);
    }
  },

  getWorkspace(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const workspace = knowledgeRepository.getWorkspaceById(id, user.uid);
      if (!workspace) {
        next(new AppError('Workspace not found.', 404, 'WORKSPACE_NOT_FOUND'));
        return;
      }

      const documents = knowledgeRepository.listDocuments(user.uid, workspace.id);
      res.json({
        workspace: {
          ...workspace,
          documentCount: documents.length,
        },
        documents,
      });
    } catch (error) {
      next(error);
    }
  },

  createWorkspace(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const rawName =
        typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const rawDescription =
        typeof req.body?.description === 'string'
          ? req.body.description.trim()
          : '';
      const explicitId =
        typeof req.body?.id === 'string' ? req.body.id.trim() : undefined;

      if (rawName.length < 2 || rawName.length > 80) {
        next(
          new AppError(
            'Workspace name must be between 2 and 80 characters.',
            400,
            'INVALID_WORKSPACE_NAME'
          )
        );
        return;
      }

      const workspace = knowledgeRepository.createWorkspace(
        user.uid,
        rawName,
        rawDescription.slice(0, 300),
        explicitId
      );

      res.status(201).json({
        workspace: {
          ...workspace,
          documentCount: 0,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  updateWorkspace(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const name =
        typeof req.body?.name === 'string' ? req.body.name.trim() : undefined;
      const description =
        typeof req.body?.description === 'string'
          ? req.body.description.trim().slice(0, 300)
          : undefined;

      if (name !== undefined && (name.length < 2 || name.length > 80)) {
        next(
          new AppError(
            'Workspace name must be between 2 and 80 characters.',
            400,
            'INVALID_WORKSPACE_NAME'
          )
        );
        return;
      }

      const updated = knowledgeRepository.updateWorkspace(id, user.uid, {
        name,
        description,
      });
      if (!updated) {
        next(new AppError('Workspace not found.', 404, 'WORKSPACE_NOT_FOUND'));
        return;
      }

      const documentCount = knowledgeRepository.listDocuments(
        user.uid,
        updated.id
      ).length;
      res.json({ workspace: { ...updated, documentCount } });
    } catch (error) {
      next(error);
    }
  },

  deleteWorkspace(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const deleted = knowledgeRepository.deleteWorkspace(id, user.uid);
      if (!deleted) {
        next(new AppError('Workspace not found.', 404, 'WORKSPACE_NOT_FOUND'));
        return;
      }
      res.json({ deleted: true, id });
    } catch (error) {
      next(error);
    }
  },

  createCollection(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const workspaceId = String(req.params.id ?? '');
      const name =
        typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const description =
        typeof req.body?.description === 'string'
          ? req.body.description.trim().slice(0, 240)
          : '';

      if (name.length < 2 || name.length > 60) {
        next(
          new AppError(
            'Collection name must be between 2 and 60 characters.',
            400,
            'INVALID_COLLECTION_NAME'
          )
        );
        return;
      }

      const collection = knowledgeRepository.createCollection(
        workspaceId,
        user.uid,
        name,
        description
      );
      if (!collection) {
        next(new AppError('Workspace not found.', 404, 'WORKSPACE_NOT_FOUND'));
        return;
      }

      res.status(201).json({ collection });
    } catch (error) {
      next(error);
    }
  },

  deleteCollection(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const workspaceId = String(req.params.id ?? '');
      const collectionId = String(req.params.collectionId ?? '');
      const deleted = knowledgeRepository.deleteCollection(
        workspaceId,
        user.uid,
        collectionId
      );
      if (!deleted) {
        next(new AppError('Collection not found.', 404, 'COLLECTION_NOT_FOUND'));
        return;
      }
      res.json({ deleted: true, collectionId });
    } catch (error) {
      next(error);
    }
  },
};
