# Knowly AI — Feature Inventory

## Phase 1: Application Foundation
- Responsive React + TypeScript + Tailwind CSS dashboard, sidebar navigation, mobile drawer, and dark/light/system themes
- Workspaces & Collections management with document assignment and filtering
- Drag-and-drop upload queue with real XHR upload progress and client + backend validation
- Server-side Gemini SDK architectural boundary ready for Phase 4 RAG

## Phase 2: Universal Document Extraction & Preview Engine
- **Supported Formats (up to 25 MB)**:
  - PDF (`.pdf`) via `pdfjs-dist`
  - Word Documents (`.docx` via `mammoth`, legacy `.doc` extractor)
  - Presentations (`.pptx` via `jszip` + `fast-xml-parser`, legacy `.ppt` extractor)
  - Spreadsheets (`.xlsx`, `.xls` via `xlsx`, `.csv` via `papaparse`)
  - Plain Text (`.txt`)
  - Images & Scans (`.png`, `.jpg`, `.jpeg`, `.webp`) with Tesseract.js OCR
- Unified `ContentBlock` & `ExtractedSection` normalization with word/section/block statistics
- SHA-256 checksum deduplication (with optional duplicate override)
- Dual-mode Document Preview page: **Extracted Content Preview** (section navigation, full-text search, structured tables/lists/headings) and **Original File Preview** (authenticated inline PDF/image/text viewer and download)

## Phase 3: Backend & Persistent Data Management
- **Firebase Authentication**: Google Sign-In popup flow with email verification enforcement and `AuthGate` session management
- **Cloud Firestore Persistence**: Durable cloud database storing user profiles/preferences, workspaces/collections, document metadata, processing status, timestamps, and chunked extracted content subcollections
- **Separated File Storage**: Backend isolates original uploaded files (`originals/`), extracted content JSON (`extracted/`), and atomic metadata state (`db/state.json`)
- **Authenticated REST APIs**: Full CRUD + upload + content retrieval + original file streaming + reprocessing + dedicated `GET /api/documents/:id/status` endpoint protected by Firebase ID token verification
- **Security Hardening**: Eight-Pillar `firestore.rules` (default-deny, strict schema validation, size/count bounds, immutable ownership, server timestamps, bounded queries), path-confinement file checks, and React `ErrorBoundary`

## Phase 4: Gemini AI Document Intelligence
- **Server-Side `@google/genai` Integration**: All Gemini calls run strictly on Express using `GEMINI_API_KEY` and `GEMINI_DEFAULT_MODEL`, with 60s timeout protection, transient retry backoff, and structured JSON schema enforcement + runtime validation.
- **Context Budgeting & Deduplication**: Deduplicates selected document IDs, checksums, and repeated blocks; enforces a safe 92k-character context budget using full-coverage section budgeting for analysis and lexical relevance section selection for Q&A (preserving vector semantic retrieval for Phase 5).
- **Document Understanding**: Executive summaries (brief/standard/detailed), key points, chapter/section-wise summaries, topic extraction with priority & keywords, structured notes (outline/study guide/executive brief), important definitions, and interactive comprehension quizzes.
- **Grounded Multi-Document Chat**: Single-document and multi-document conversational Q&A maintaining session history, returning inline source citations, and explicitly flagging when the selected documents do not contain an answer.
- **Integrated Frontend**: Live AI Assistant chat workspace (`AssistantPage`) plus single-document **AI Insights** tab directly inside `DocumentPreviewPage`.
