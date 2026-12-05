# Knowly AI — Project Structure

```text
/
├── server.ts                         # Express + Vite full-stack entry point (port 3000)
├── firebase-applet-config.json       # Provisioned Firebase Web SDK & Firestore DB config
├── firebase-blueprint.json           # Firestore schema & collection blueprint
├── firestore.rules                   # Deployed Eight-Pillar Firestore security rules
├── security_spec.md                  # Security invariants & threat matrix
├── eslint.config.js                  # ESLint config with @firebase/eslint-plugin-security-rules
├── .env.example                      # Environment variable template (no secrets)
│
├── server/
│   ├── config/
│   │   ├── env.ts                    # Validated server env & Firebase projectId lookup
│   │   └── storage.ts                # Separated originals/, extracted/, db/ storage & atomic JSON I/O
│   ├── middleware/
│   │   ├── auth.ts                   # Firebase Bearer ID token verification (firebase-admin/auth)
│   │   ├── upload.ts                 # Multer disk storage + format/size validation
│   │   └── errorHandler.ts           # Structured AppError & Multer error envelopes
│   ├── routes/
│   │   ├── index.ts                  # /api/health + router mounting
│   │   ├── documentRoutes.ts         # Authenticated /api/documents/* routes (incl. /:id/status)
│   │   ├── workspaceRoutes.ts        # Authenticated /api/workspaces/* routes
│   │   └── aiRoutes.ts               # Phase 4 Gemini AI placeholder routes
│   ├── controllers/
│   │   ├── documentController.ts     # Owner-scoped document CRUD, upload, status, content, streaming
│   │   ├── workspaceController.ts    # Owner-scoped workspace & collection controllers
│   │   └── aiController.ts           # Server AI capability status controller
│   ├── services/
│   │   ├── documentStore.ts          # Persistent disk-backed repository (atomic state + extracted JSON)
│   │   ├── geminiService.ts          # Server-side @google/genai structured analysis & grounded Q&A service
│   │   ├── ai/
│   │   │   └── contextBuilder.ts     # Owner-scoped context deduplication, relevance ranking, & token budgeting
│   │   └── processing/               # Validation, normalization, OCR, pipeline, & 8 format extractors
│   ├── types/
│   │   └── extraction.ts             # Shared backend extraction & block contracts
│   └── utils/
│       └── fileValidation.ts         # Allowed extensions, MIME types, filename sanitization
│
└── src/
    ├── App.tsx                       # ErrorBoundary + Router + AppProvider + AuthGate + Routes
    ├── config/
    │   ├── app.ts                    # Frontend API & file size constants
    │   └── firebase.ts               # Provisioned Firebase client config loader
    ├── contexts/
    │   └── AppContext.tsx            # Firebase Auth + Firestore sync + upload/polling orchestration
    ├── components/
    │   ├── auth/AuthGate.tsx         # Google Sign-In authentication gate
    │   ├── common/                   # Button, Modal, ConfirmDialog, EmptyState, ErrorBoundary, etc.
    │   ├── layout/                   # AppLayout, Sidebar (with account & sign-out), Header
    │   ├── dashboard/                # Metrics, RecentDocuments, LifecycleSummary
    │   ├── documents/                # Uploader, UploadQueue, DocumentList, ExtractedContentViewer, OriginalFileViewer, DocumentAIInsightsPanel
    │   ├── workspace/                # Workspace & collection management dialogs
    │   └── chat/                     # Live Gemini Assistant view, ChatSessionSidebar, & StructuredAIOutput renderer
    ├── hooks/
    │   ├── useDocuments.ts
    │   ├── useDocumentPreview.ts     # Lightweight /status polling + Firestore fallback
    │   └── useWorkspaces.ts
    ├── pages/
    │   ├── Dashboard/DashboardPage.tsx
    │   ├── Documents/DocumentsPage.tsx
    │   ├── Documents/DocumentPreviewPage.tsx
    │   ├── Workspace/WorkspacePage.tsx
    │   ├── Assistant/AssistantPage.tsx
    │   └── Settings/SettingsPage.tsx
    ├── services/
    │   ├── api/httpClient.ts         # Bearer-authenticated fetch, blob fetch, & XHR upload
    │   ├── document/                 # REST API wrappers for documents & workspaces
    │   ├── firebase/                 # firebaseApp, authService, firestoreRepository, firestoreErrorHandler
    │   ├── gemini/                   # Client wrapper for /api/ai/*
    │   └── storage/                  # Local UI preference fallback adapter
    ├── types/                        # Shared TypeScript interfaces
    └── utils/                        # Client validation & formatters
```
