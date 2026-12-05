# Knowly AI — System Architecture

## 1. High-Level Overview

Knowly AI separates responsibilities across four cleanly isolated layers:

1. **React SPA Frontend (`src/`)**: Responsive UI, drag-and-drop uploader, document library, dual-mode document preview (`ExtractedContentViewer` & `OriginalFileViewer`), workspace organizer, and Firebase Web SDK persistence (`Auth` + `Firestore`).
2. **Express Backend API (`server/`)**: Modular routes, controllers, middleware (`auth.ts`, `upload.ts`, `errorHandler.ts`), durable file/metadata storage, and server-only Gemini SDK boundary.
3. **Document Processing Pipeline (`server/services/processing/`)**: Magic-byte & integrity validation, SHA-256 checksum deduplication, format-specific extractors (`pdf`, `docx`, `pptx`, `xlsx/xls`, `csv`, `txt`, `image` + OCR, legacy Office), and unified `ContentBlock` normalization.
4. **Cloud Database & Auth (Firebase)**: Firebase Authentication (Google Sign-In) + Cloud Firestore (named database configured in `firebase-applet-config.json`) enforced by `firestore.rules`.

## 2. End-to-End Document Workflow

```
Upload (Bearer Auth)
  → Validate (extension, MIME, size <= 25 MB, non-empty, SHA-256 duplicate check)
  → Store Original File (.knowly-uploads/originals/<uuid><ext>)
  → Persist Initial Metadata (backend db/state.json + Firestore /documents/{id})
  → Extract Content (async modular pipeline + OCR fallback where applicable)
  → Save Extracted Content Separately
      • Backend: .knowly-uploads/extracted/<docId>.json
      • Cloud Firestore: /documents/{id}/extracted/chunk-{n} (<= 450 KB/chunk)
  → Update Processing Status (polled via GET /api/documents/:id/status → synced to Firestore)
```

## 3. Database Structure (Cloud Firestore)

| Path | Entity | Purpose |
| --- | --- | --- |
| `/users/{userId}` | `UserProfile` | Verified user identity and persisted UI preferences (`theme`, `defaultWorkspaceId`, `compactDocumentRows`). |
| `/workspaces/{workspaceId}` | `Workspace` | User-owned workspaces (`ownerId == request.auth.uid`) containing up to 50 embedded `collections`. |
| `/documents/{documentId}` | `DocumentRecord` | Document metadata, SHA-256 checksum, status, progress, counts, timestamps, and `extractedChunkCount`. |
| `/documents/{documentId}/extracted/{chunkId}` | `ExtractedContentChunk` | Chunked JSON slices of normalized `ExtractedDocumentContent` stored separately from document metadata so list queries stay fast and payloads stay safely under Firestore's 1 MiB document limit. |

## 4. Storage Separation

Original binary files are never stored inside Firestore documents or mixed with extracted JSON:

- **Original Uploaded Files**: `<STORAGE_DIR>/originals/<uuid><ext>` (strictly path-confined, streamed with `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`).
- **Extracted Content Artifacts (Backend)**: `<STORAGE_DIR>/extracted/<documentId>.json` (atomic temp-file + rename writes).
- **Backend Metadata Index**: `<STORAGE_DIR>/db/state.json` (atomic writes + automatic recovery of interrupted jobs on restart).
- **Cloud Database (Firestore)**: Authoritative persistent store surviving browser refresh, reopening, and server restarts.

## 5. Security & Access Control

- **Backend API Authentication**: `server/middleware/auth.ts` verifies Firebase ID tokens via `firebase-admin/auth` (`verifyIdToken`) using `{ projectId }` (public JWKS verification, no private service-account key required) and rejects unverified emails or missing/expired tokens (`401`/`403`).
- **Owner Isolation**: Both backend controllers and `firestore.rules` enforce strict `ownerId == request.auth.uid` isolation on every read, list, update, and delete operation.
- **Secret Isolation**: `GEMINI_API_KEY` is read strictly server-side in `server/config/env.ts` and never bundled into `src/` or `dist/`.

## 6. Phase 4 Gemini AI Intelligence Layer

- **Context Selection & Budgeting (`server/services/ai/contextBuilder.ts`)**: Loads owner-scoped extracted content from storage (with optional authenticated Firestore fallback if backend disk cache was reset), deduplicates document IDs/checksums/blocks, and enforces a 92,000-character context budget across sections (full-coverage distribution for summaries/topics/notes/definitions; lexical relevance ranking for Q&A). Vector embeddings and semantic retrieval are reserved for Phase 5.
- **Structured Generation (`server/services/geminiService.ts`)**: Calls `@google/genai` (`ai.models.generateContent`) with `responseMimeType: "application/json"` and typed `responseSchema` definitions, wrapping document content inside delimited `<document>` tags with strict anti-hallucination instructions and validating every JSON field and cited `documentId` before returning to the frontend.
