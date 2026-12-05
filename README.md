# Knowly AI — Universal Document Intelligence Platform

Knowly AI is a full-stack document intelligence platform built with React, TypeScript, Express, Firebase Authentication, and Cloud Firestore. Users can securely authenticate, organize documents into workspaces and collections, upload multi-format files, run modular server-side content extraction (including OCR), inspect extracted vs. original content previews, and persist all metadata and extracted content across refreshes and sessions.

## Implemented Phases

- **Phase 1 — Foundation**: Modular frontend/backend architecture, routing, responsive workspace UI, upload validation, and Gemini server SDK boundary.
- **Phase 2 — Universal Extraction & Preview Engine**: Modular format extractors for PDF, DOCX, PPTX, XLSX/XLS, CSV, TXT, legacy Office (`DOC`/`PPT`), and PNG/JPG/JPEG/WEBP images (with Tesseract OCR), unified `ContentBlock` normalization, duplicate SHA-256 detection, and side-by-side Extracted Content vs. Original File previews.
- **Phase 3 — Backend & Data Management**:
  - **Firebase Authentication & Cloud Firestore**: Google Sign-In via Firebase Auth, owner-scoped Cloud Firestore persistence for `users`, `workspaces`, `documents`, and chunked `documents/{documentId}/extracted/{chunkId}` subcollections, protected by hardened Eight-Pillar `firestore.rules`.
  - **Persistent Separated File Storage**: Backend storage isolates original uploaded files (`.knowly-uploads/originals/`), extracted JSON artifacts (`.knowly-uploads/extracted/`), and an atomic disk-backed metadata index (`.knowly-uploads/db/state.json`).
  - **Authenticated REST APIs**: All `/api/documents/*`, `/api/workspaces/*`, and `POST /api/ai/*` endpoints require a verified Firebase Bearer ID token (`firebase-admin/auth`) and enforce `ownerId` isolation, including a dedicated `GET /api/documents/:id/status` endpoint.
- **Phase 4 — Gemini AI Integration (Current)**:
  - **Secure Server-Side `@google/genai`**: Connects exclusively through Express routes using server-side `GEMINI_API_KEY` and `GEMINI_DEFAULT_MODEL`, with timeout guards, transient retry backoff, and structured JSON schema validation.
  - **Document Understanding**: Real summaries (brief/standard/detailed), key points, chapter-wise summaries, topic extraction, structured notes (outline/study guide/executive brief), important definitions, and comprehension quizzes grounded in actual extracted document content.
  - **Multi-Document Grounded Chat**: Conversational Q&A over single or multiple selected documents with conversation history, token-budgeted context selection, inline source citations, and explicit anti-hallucination reporting when the uploaded documents do not contain an answer.

## Quick Start

```bash
npm install
npm run dev
```

The server listens on `http://localhost:3000` (Express API under `/api/*` + Vite SPA middleware in development).

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture, data workflow, and Firestore schema
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — Authenticated REST endpoints and error envelopes
- [FEATURES.md](./FEATURES.md) — Supported formats and phase feature inventory
- [PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md) — Directory and module guide
- [firebase-blueprint.json](./firebase-blueprint.json) — Firestore entity definitions and collection paths
- [firestore.rules](./firestore.rules) — Deployed Cloud Firestore security rules
