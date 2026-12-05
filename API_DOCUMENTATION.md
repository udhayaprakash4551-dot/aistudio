# Knowly AI — REST API Documentation

All API endpoints are served under `/api` on port `3000`.

## Authentication

All `/api/documents/*` and `/api/workspaces/*` endpoints require a verified Firebase Authentication ID token in the `Authorization` header:

```http
Authorization: Bearer <firebase-id-token>
```

Requests without a valid token receive `401 AUTH_REQUIRED` or `401 INVALID_AUTH_TOKEN`. Accounts without a verified email receive `403 EMAIL_NOT_VERIFIED`. All queries and mutations are strictly scoped to `req.authUser.uid`.

## Error Envelope

Every error returns structured JSON:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error description.",
    "details": {}
  }
}
```

---

## Health Endpoint (Public)

### `GET /api/health`
Returns server, storage, and authentication readiness without exposing secrets.

---

## Documents Endpoints (Authenticated)

### `GET /api/documents`
Lists documents belonging to the authenticated user. Optional query parameter: `?workspaceId=<id>`.

### `POST /api/documents/upload`
Uploads a file (`multipart/form-data`, field `file`), validates type/size/integrity/duplicates, stores the original file separately in `<STORAGE_DIR>/originals/`, creates the persistent metadata record, and triggers asynchronous extraction.
- Optional form fields: `workspaceId`, `collectionId`, `name`, `description`, `tags` (comma-separated), `allowDuplicate` (`"true"`).
- Responses: `201 Created`, `400 MISSING_FILE | EMPTY_FILE | INVALID_WORKSPACE_ID`, `409 DUPLICATE_DOCUMENT`, `413 FILE_TOO_LARGE`, `415 UNSUPPORTED_FILE_TYPE`.

### `GET /api/documents/:id`
Returns metadata for a single user-owned document (`404 DOCUMENT_NOT_FOUND` if missing or owned by another user).

### `GET /api/documents/:id/status`
Lightweight processing-status endpoint used for polling extraction progress:

```json
{
  "status": {
    "id": "doc-...",
    "status": "processing | processed | failed",
    "processingProgress": 100,
    "processingStage": "Extraction complete",
    "wordCount": 412,
    "sectionCount": 3,
    "blockCount": 18,
    "ocrUsed": false,
    "warnings": [],
    "errorMessage": null,
    "extractionNotes": "...",
    "uploadedAt": "2026-...",
    "updatedAt": "2026-...",
    "processedAt": "2026-..."
  }
}
```

### `GET /api/documents/:id/content`
Returns `{ document, content }` containing metadata and the normalized `ExtractedDocumentContent` (sections, structured blocks, tables, metadata, warnings).

### `GET /api/documents/:id/file`
Streams the unmodified original uploaded file for inline preview or download (`?download=1`) with `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.

### `POST /api/documents/:id/reprocess`
Re-queues a user-owned document through the extraction pipeline (`202 Accepted`).

### `PATCH /api/documents/:id`
Updates mutable metadata (`name`, `description`, `tags`, `workspaceId`, `collectionId`).

### `DELETE /api/documents/:id`
Deletes the document metadata record, its separate extracted content JSON file, and its original uploaded binary file.

---

## Workspaces Endpoints (Authenticated)

- `GET /api/workspaces` — List user workspaces with document counts
- `POST /api/workspaces` — Create a workspace (`name`, `description`)
- `GET /api/workspaces/:id` — Retrieve workspace and assigned documents
- `PATCH /api/workspaces/:id` — Update workspace name/description
- `DELETE /api/workspaces/:id` — Delete workspace (documents become unassigned)
- `POST /api/workspaces/:id/collections` — Add a named collection
- `DELETE /api/workspaces/:id/collections/:collectionId` — Remove a collection

---

## Gemini AI Endpoints (Phase 4 — Active)

### `GET /api/ai/status` (Public)
Reports server-side `@google/genai` SDK readiness, configured model aliases (`GEMINI_DEFAULT_MODEL`, `GEMINI_REASONING_MODEL`), whether `GEMINI_API_KEY` is present (boolean only), and active AI operations.

All `POST /api/ai/*` endpoints below require `Authorization: Bearer <firebase-id-token>`, enforce `ownerId` document ownership, validate structured JSON outputs, and return `{ id, operation, model, generatedAt, status, content, data, sources, contextMetadata }`.

### `POST /api/ai/summarize`
Body: `{ documentIds: string[], length?: "brief" | "standard" | "detailed" }`
Returns structured `{ overview, keyPoints, chapterSummaries }` with grounded citations.

### `POST /api/ai/topics`
Body: `{ documentIds: string[], maxTopics?: number }`
Returns `{ topics: [{ title, summary, keywords, importance, documentNames }], keyPoints }` with citations.

### `POST /api/ai/notes`
Body: `{ documentIds: string[], format?: "outline" | "study_guide" | "executive_brief" }`
Returns `{ title, format, sections: [{ heading, summary, bullets, sourceRef }], keyTakeaways, definitions }`.

### `POST /api/ai/definitions`
Body: `{ documentIds: string[], maxDefinitions?: number }`
Returns `{ definitions: [{ term, definition, context, documentName, sectionLabel }] }`.

### `POST /api/ai/ask`
Body: `{ workspaceId: string, question: string, documentIds: string[], history?: Array<{ role: "user" | "assistant", content: string }> }`
Returns `{ answer, answeredFromDocuments, missingInfoNote, keyPoints }` with grounded source citations and strict anti-hallucination behavior when the answer is absent from the selected documents.

### `POST /api/ai/quiz`
Body: `{ documentIds: string[], questionCount?: number }`
Returns `{ questions: [{ prompt, options, correctIndex, explanation, sourceRef }] }`.
