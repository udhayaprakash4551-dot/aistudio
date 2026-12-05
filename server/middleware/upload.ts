import crypto from 'crypto';
import path from 'path';
import multer from 'multer';
import { serverEnv } from '../config/env.ts';
import { ensureUploadDirectory } from '../config/storage.ts';
import { getAllowedFileDefinition } from '../utils/fileValidation.ts';
import { AppError } from './errorHandler.ts';

ensureUploadDirectory();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, ensureUploadDirectory());
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '';
    const uniqueName = `${crypto.randomUUID()}${safeExt}`;
    cb(null, uniqueName);
  },
});

export const documentUploadMiddleware = multer({
  storage,
  limits: {
    fileSize: serverEnv.maxFileSizeBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const definition = getAllowedFileDefinition(file.originalname, file.mimetype);
    if (!definition) {
      cb(
        new AppError(
          `Unsupported file format for "${file.originalname}". Supported formats: PDF, PPT/PPTX, DOC/DOCX, XLS/XLSX, CSV, TXT, and PNG/JPG/JPEG/WEBP images.`,
          415,
          'UNSUPPORTED_FILE_TYPE'
        )
      );
      return;
    }
    cb(null, true);
  },
});
