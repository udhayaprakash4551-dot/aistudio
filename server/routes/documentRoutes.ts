import { Router } from 'express';
import { documentController } from '../controllers/documentController.ts';
import { requireAuth } from '../middleware/auth.ts';
import { documentUploadMiddleware } from '../middleware/upload.ts';

export const documentRoutes = Router();

documentRoutes.use(requireAuth);

documentRoutes.get('/', documentController.listDocuments);
documentRoutes.post(
  '/upload',
  documentUploadMiddleware.single('file'),
  documentController.uploadDocument
);
documentRoutes.get('/:id', documentController.getDocument);
documentRoutes.get('/:id/status', documentController.getDocumentStatus);
documentRoutes.get('/:id/content', documentController.getDocumentContent);
documentRoutes.get('/:id/file', documentController.streamOriginalFile);
documentRoutes.post('/:id/reprocess', documentController.reprocessDocument);
documentRoutes.patch('/:id', documentController.updateDocument);
documentRoutes.delete('/:id', documentController.deleteDocument);
