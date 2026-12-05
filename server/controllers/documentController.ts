import fs from 'fs';
import type { NextFunction, Request, Response } from 'express';
import { removeStoredFile, resolveSafeUploadPath } from '../config/storage.ts';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { knowledgeRepository } from '../services/documentStore.ts';
import { enqueueDocumentProcessing } from '../services/processing/processingPipeline.ts';
import { computeFileSha256 } from '../services/processing/validationService.ts';
import {
  getAllowedFileDefinition,
  resolveCanonicalMimeType,
  sanitizeDisplayFileName,
} from '../utils/fileValidation.ts';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{2,128}$/;

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((item): item is string => typeof item === 'string')
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  return [];
}

function getSafeInlineContentType(extension: string, fallbackMime: string): string {
  switch (extension.toLowerCase()) {
    case '.pdf':
      return 'application/pdf';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.txt':
    case '.csv':
      return 'text/plain; charset=utf-8';
    default:
      return fallbackMime || 'application/octet-stream';
  }
}

export const documentController = {
  listDocuments(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const workspaceId =
        typeof req.query.workspaceId === 'string' && req.query.workspaceId.trim()
          ? req.query.workspaceId.trim()
          : undefined;

      const documents = knowledgeRepository.listDocuments(user.uid, workspaceId);
      res.json({ documents });
    } catch (error) {
      next(error);
    }
  },

  getDocument(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const doc = knowledgeRepository.getDocumentById(id, user.uid);
      if (!doc) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }
      res.json({ document: doc });
    } catch (error) {
      next(error);
    }
  },

  getDocumentStatus(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const doc = knowledgeRepository.getDocumentById(id, user.uid);
      if (!doc) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }

      res.json({
        status: {
          id: doc.id,
          status: doc.status,
          processingProgress: doc.processingProgress,
          processingStage: doc.processingStage,
          wordCount: doc.wordCount,
          sectionCount: doc.sectionCount,
          blockCount: doc.blockCount,
          ocrUsed: doc.ocrUsed,
          warnings: doc.warnings,
          errorMessage: doc.errorMessage,
          extractionNotes: doc.extractionNotes,
          uploadedAt: doc.uploadedAt,
          updatedAt: doc.updatedAt,
          processedAt: doc.processedAt,
          ragStatus: doc.ragStatus ?? 'pending',
          ragChunkCount: doc.ragChunkCount ?? null,
          ragIndexedAt: doc.ragIndexedAt ?? null,
          ragEmbeddingModel: doc.ragEmbeddingModel ?? null,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  getDocumentContent(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const doc = knowledgeRepository.getDocumentById(id, user.uid);
      if (!doc) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }

      const content = knowledgeRepository.getExtractedContent(id, user.uid) ?? null;
      res.json({
        document: doc,
        content,
      });
    } catch (error) {
      next(error);
    }
  },

  async streamOriginalFile(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const doc = knowledgeRepository.getDocumentById(id, user.uid);
      if (!doc) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }

      const filePath = resolveSafeUploadPath(doc.storedFileName);
      try {
        await fs.promises.access(filePath, fs.constants.R_OK);
      } catch {
        next(
          new AppError(
            'Original uploaded file is no longer available in storage.',
            404,
            'FILE_NOT_FOUND'
          )
        );
        return;
      }

      const forceDownload = req.query.download === '1';
      const safeDownloadName = doc.originalFileName.replace(/["\\\r\n]/g, '_');
      const disposition = forceDownload ? 'attachment' : 'inline';

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader(
        'Content-Type',
        getSafeInlineContentType(doc.extension, doc.mimeType)
      );
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="${safeDownloadName}"`
      );
      res.sendFile(filePath);
    } catch (error) {
      next(error);
    }
  },

  async uploadDocument(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const file = req.file;
    if (!file) {
      next(
        new AppError(
          'No file was attached in the upload request. Provide a file under the "file" field.',
          400,
          'MISSING_FILE'
        )
      );
      return;
    }

    try {
      const user = getAuthenticatedUser(req);
      const definition = getAllowedFileDefinition(
        file.originalname,
        file.mimetype
      );
      if (!definition) {
        await removeStoredFile(file.filename);
        next(
          new AppError(
            `Unsupported file format for "${file.originalname}".`,
            415,
            'UNSUPPORTED_FILE_TYPE'
          )
        );
        return;
      }

      if (file.size <= 0) {
        await removeStoredFile(file.filename);
        next(
          new AppError(
            `File "${file.originalname}" is empty (0 bytes) and cannot be uploaded.`,
            400,
            'EMPTY_FILE'
          )
        );
        return;
      }

      const rawWorkspaceId =
        typeof req.body?.workspaceId === 'string' && req.body.workspaceId.trim()
          ? req.body.workspaceId.trim()
          : null;

      if (rawWorkspaceId) {
        if (!SAFE_ID_PATTERN.test(rawWorkspaceId)) {
          await removeStoredFile(file.filename);
          next(
            new AppError(
              'Invalid target workspace identifier.',
              400,
              'INVALID_WORKSPACE_ID'
            )
          );
          return;
        }
        const existingGlobalWs = knowledgeRepository.getWorkspaceById(rawWorkspaceId);
        if (existingGlobalWs && existingGlobalWs.ownerId !== user.uid) {
          await removeStoredFile(file.filename);
          next(
            new AppError(
              `Target workspace "${rawWorkspaceId}" does not exist.`,
              404,
              'WORKSPACE_NOT_FOUND'
            )
          );
          return;
        }
      }

      const filePath = resolveSafeUploadPath(file.filename);
      const checksumSha256 = await computeFileSha256(filePath);
      const allowDuplicate = req.body?.allowDuplicate === 'true';

      if (!allowDuplicate) {
        const duplicate = knowledgeRepository.findDuplicateByChecksum(
          user.uid,
          checksumSha256,
          rawWorkspaceId
        );
        if (duplicate) {
          await removeStoredFile(file.filename);
          const uploadedAgeMs =
            Date.now() - (Date.parse(duplicate.uploadedAt) || 0);
          const sameFileName =
            duplicate.originalFileName.toLowerCase() ===
            sanitizeDisplayFileName(file.originalname).toLowerCase();

          // Idempotent retry window: if the exact same file was just uploaded seconds ago
          // or is still actively processing after a client network drop, return it cleanly.
          if (
            sameFileName &&
            (duplicate.status === 'uploading' ||
              duplicate.status === 'processing' ||
              (uploadedAgeMs >= 0 && uploadedAgeMs < 45_000))
          ) {
            if (duplicate.status === 'failed') {
              enqueueDocumentProcessing(duplicate.id, user.uid);
            }
            res.status(200).json({ document: duplicate, idempotentReuse: true });
            return;
          }

          next(
            new AppError(
              `Duplicate file detected: "${duplicate.name}" has identical content in this workspace.`,
              409,
              'DUPLICATE_DOCUMENT',
              {
                existingDocumentId: duplicate.id,
                existingDocumentName: duplicate.name,
                checksumSha256,
              }
            )
          );
          return;
        }
      }

      const rawCollectionId =
        typeof req.body?.collectionId === 'string' &&
        req.body.collectionId.trim()
          ? req.body.collectionId.trim()
          : null;

      if (rawCollectionId && !SAFE_ID_PATTERN.test(rawCollectionId)) {
        await removeStoredFile(file.filename);
        next(
          new AppError(
            'Invalid collection identifier.',
            400,
            'INVALID_COLLECTION_ID'
          )
        );
        return;
      }

      const description =
        typeof req.body?.description === 'string'
          ? req.body.description.trim().slice(0, 500)
          : '';

      const tags = parseTags(req.body?.tags);
      const displayName = sanitizeDisplayFileName(
        typeof req.body?.name === 'string' && req.body.name.trim()
          ? req.body.name
          : file.originalname
      );

      const record = knowledgeRepository.createDocument({
        ownerId: user.uid,
        name: displayName,
        originalFileName: sanitizeDisplayFileName(file.originalname),
        storedFileName: file.filename,
        mimeType: resolveCanonicalMimeType(definition, file.mimetype),
        extension: definition.extension,
        category: definition.category,
        sizeBytes: file.size,
        checksumSha256,
        workspaceId: rawWorkspaceId,
        collectionId: rawCollectionId,
        description,
        tags,
      });

      // Trigger real modular extraction workflow asynchronously with authenticated ownerId
      enqueueDocumentProcessing(record.id, user.uid);

      res.status(201).json({ document: record });
    } catch (error) {
      await removeStoredFile(file.filename).catch(() => undefined);
      next(error);
    }
  },

  reprocessDocument(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const existing = knowledgeRepository.getDocumentById(id, user.uid);
      if (!existing) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }

      const updated = knowledgeRepository.updateProcessingState(id, {
        status: 'processing',
        processingProgress: 5,
        processingStage: 'Queued for re-extraction',
        errorMessage: null,
      });

      if (!updated) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }

      enqueueDocumentProcessing(id, user.uid);
      res.status(202).json({ document: updated });
    } catch (error) {
      next(error);
    }
  },

  updateDocument(req: Request, res: Response, next: NextFunction): void {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const existing = knowledgeRepository.getDocumentById(id, user.uid);
      if (!existing) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }

      const body = req.body ?? {};
      let workspaceId: string | null | undefined = undefined;
      if ('workspaceId' in body) {
        if (body.workspaceId === null || body.workspaceId === '') {
          workspaceId = null;
        } else if (typeof body.workspaceId === 'string') {
          const trimmed = body.workspaceId.trim();
          if (!SAFE_ID_PATTERN.test(trimmed)) {
            next(new AppError('Invalid workspaceId value.', 400, 'INVALID_INPUT'));
            return;
          }
          const existingGlobalWs = knowledgeRepository.getWorkspaceById(trimmed);
          if (existingGlobalWs && existingGlobalWs.ownerId !== user.uid) {
            next(
              new AppError(
                'Selected workspace does not exist.',
                404,
                'WORKSPACE_NOT_FOUND'
              )
            );
            return;
          }
          workspaceId = trimmed;
        } else {
          next(new AppError('Invalid workspaceId value.', 400, 'INVALID_INPUT'));
          return;
        }
      }

      const name =
        typeof body.name === 'string' && body.name.trim()
          ? sanitizeDisplayFileName(body.name)
          : undefined;
      const description =
        typeof body.description === 'string'
          ? body.description.trim().slice(0, 500)
          : undefined;
      const tags = 'tags' in body ? parseTags(body.tags) : undefined;
      const collectionId =
        'collectionId' in body
          ? typeof body.collectionId === 'string' && body.collectionId.trim()
            ? body.collectionId.trim()
            : null
          : undefined;

      const updated = knowledgeRepository.updateDocument(id, user.uid, {
        name,
        description,
        tags,
        workspaceId,
        collectionId,
      });

      if (!updated) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }

      res.json({ document: updated });
    } catch (error) {
      next(error);
    }
  },

  async deleteDocument(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const user = getAuthenticatedUser(req);
      const id = String(req.params.id ?? '');
      const deleted = await knowledgeRepository.deleteDocument(id, user.uid);
      if (!deleted) {
        next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        return;
      }
      res.json({ deleted: true, id });
    } catch (error) {
      next(error);
    }
  },
};
