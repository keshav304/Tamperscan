# PROJECT ARCHITECTURE PLAN — PDF Forensic Scanner

**Document Type:** Engineering Design Document  
**Version:** 2.3  
**Date:** 2026-03-12  
**Status:** Draft — Pending Review Before Development  
**Authors:** Staff Engineering / Architecture  

---

## Table of Contents

1. [Product Overview](#1-product-overview)
2. [Architecture Design](#2-architecture-design)
3. [Technology Stack](#3-technology-stack)
4. [Frontend System Design](#4-frontend-system-design)
5. [Analysis Pipeline Design](#5-analysis-pipeline-design)
6. [Detection Module Breakdown](#6-detection-module-breakdown)
7. [Tamper Score Engine](#7-tamper-score-engine)
8. [UI Flow](#8-ui-flow)
9. [Real-Time Progress System](#9-real-time-progress-system)
10. [Performance Strategy](#10-performance-strategy)
11. [Browser Compute Strategy](#11-browser-compute-strategy)
12. [Security Considerations](#12-security-considerations)
13. [Project Structure](#13-project-structure)
14. [Development Roadmap](#14-development-roadmap)
15. [Appendix](#15-appendix)

---

## 1. Product Overview

### 1.1 What Is PDF Forensic Scanner?

PDF Forensic Scanner (codename **TamperScan**) is a browser-based web application that allows users to upload a PDF document and receive a detailed forensic analysis report indicating whether the document has been edited, manipulated, or tampered with.

### 1.2 Problem Statement

Organizations and individuals regularly receive PDF documents (contracts, invoices, certificates, medical records) and need to verify their authenticity. Existing forensic tools are either desktop-only, expensive, or require uploading sensitive documents to third-party servers. There is no widely available, privacy-respecting, browser-native tool for PDF forensic analysis.

### 1.3 Product Principles

| Principle | Description |
|---|---|
| **Privacy-first** | All analysis executes locally in the browser. No document data leaves the client. Zero server-side document processing. |
| **Transparency** | Every forensic signal is explained. Users see exactly what was detected and why. |
| **Real-time feedback** | Users are never left staring at a spinner. Every stage of analysis reports progress, current activity, and estimated completion. |
| **Accuracy over speed** | Multiple independent detection techniques are combined to produce a reliable tamper probability score. No single-signal decisions. |
| **Accessible to all users** | The report must be understandable by non-technical users (plain-language explanations) while providing full technical detail for forensic analysts (dual-explanation system). |
| **Resilient by design** | Individual module failures must not crash the entire scan. The system degrades gracefully, adapts to device capabilities, and always produces a report. |

### 1.4 Core Features

| Feature | Description |
|---|---|
| PDF Upload | Drag-and-drop or file picker. Client-side only. |
| Analysis Profiles | Three scan levels — Quick, Standard, Deep — giving users control over speed vs. thoroughness. |
| Capability Detection | Automatic device profiling before analysis to adapt worker count, render DPI, and module selection to the user's hardware. |
| Real-Time Progress | Step-by-step progress bar, live activity log, scan timeline, page-level indicators. |
| Forensic Detection Modules | 13 independent detection modules (plugin-based registry) covering metadata, structure, OCR, image forensics, digit analysis, vector/raster detection, layout, and ML inference. |
| Tamper Score | Weighted 0–100 score with human-readable interpretation bands and confidence indicators. |
| Dual-Explanation Reports | Every finding has a plain-language user explanation and a technical explanation, with a toggle in the UI. |
| Visual Report Dashboard | Animated tamper gauge, key findings with confidence visualization, document info, module summary cards. |
| Suspicious Region Viewer | PDF viewer with overlay layers — ELA heatmaps, noise maps, OCR mismatch highlights, layout anomaly markers. Interactive: click a region for an explanation. |
| Downloadable Report | Export forensic findings as a standalone PDF or JSON report. |

### 1.5 Non-Goals (Explicit Exclusions)

- Server-side PDF processing of any kind.
- User accounts, authentication, or persistent storage of documents.
- Real-time collaboration or sharing features.
- Digital signature validation (reserved for future phase — see §15.4).
- Support for non-PDF file formats (reserved for future phase).
- Document comparison / diff between two PDFs (reserved for future phase).

---

## 2. Architecture Design

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          BROWSER CLIENT                             │
│                                                                     │
│  ┌──────────────┐   ┌───────────────────┐   ┌───────────────────┐  │
│  │  UI Layer     │──▶│ Analysis          │──▶│ Report Generator  │  │
│  │  (React)      │◀──│ Controller        │   │ (Dual-Explanation)│  │
│  └──────────────┘   └────────┬──────────┘   └───────────────────┘  │
│         │                    │                                      │
│  ┌──────▼───────┐  ┌────────▼──────────┐                           │
│  │  Profile      │  │  Capability       │                           │
│  │  Selector     │  │  Detector         │                           │
│  │ (Quick/Std/   │  │ (Stage 0)         │                           │
│  │  Deep)        │  │                   │                           │
│  └──────────────┘  └────────┬──────────┘                           │
│                             │                                      │
│               ┌─────────────▼─────────────┐                        │
│               │   Worker Coordinator       │                        │
│               │   (Task Queue Scheduler)   │                        │
│               └─────────────┬─────────────┘                        │
│                             │                                      │
│         ┌───────────────────┼───────────────────┐                  │
│         ▼                   ▼                   ▼                  │
│  ┌────────────┐      ┌────────────┐      ┌────────────────┐       │
│  │ Worker Pool│      │ Worker Pool│      │ Worker Pool    │       │
│  │ (PDF Parse)│      │ (OCR)     │      │ (Image/ML)    │       │
│  └────────────┘      └────────────┘      └────────────────┘       │
│         │                   │                   │                  │
│         ▼                   ▼                   ▼                  │
│  ┌─────────────────────────────────────────────────────────┐       │
│  │          Plugin-Based Detection Module Registry         │       │
│  │  ┌─────┐┌─────┐┌─────┐┌─────┐┌─────┐┌─────┐┌───────┐ │       │
│  │  │Meta ││Rev  ││Font ││OCR  ││Image││Digit││ML     │ │       │
│  │  │Data ││Hist ││Anom ││Comp ││Foren││Anom ││Detect │ │       │
│  │  └─────┘└─────┘└─────┘└─────┘└─────┘└─────┘└───────┘ │       │
│  │  ┌─────┐┌─────┐┌─────┐┌─────┐┌─────┐┌─────┐         │       │
│  │  │BBox ││Vec/ ││Noise││Clone││Layout││Text │         │       │
│  │  │Check││Rast ││Anal ││Det  ││Const││Layer│         │       │
│  │  └─────┘└─────┘└─────┘└─────┘└─────┘└─────┘         │       │
│  └───────────────────┬─────────────────────────────────────┘       │
│                      ▼                                             │
│              ┌───────────────┐                                     │
│              │ Signal        │ ← Pipeline Checkpointing            │
│              │ Aggregator    │ ← Auto weight redistribution        │
│              └───────┬───────┘                                     │
│                      ▼                                             │
│              ┌───────────────┐                                     │
│              │ Tamper Score   │                                     │
│              │ Engine         │                                     │
│              └───────────────┘                                     │
│                                                                     │
│  ┌──────────────────────────────────────────────────────────┐      │
│  │ Caching Layer (Service Worker / IndexedDB)               │      │
│  └──────────────────────────────────────────────────────────┘      │
│  ┌──────────────────────────────────────────────────────────┐      │
│  │ Anonymous Analytics (opt-in, privacy-safe)               │      │
│  └──────────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                       STATIC HOST (CDN)                             │
│  HTML / JS / CSS bundles, WASM binaries, ML model files             │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 Architectural Decisions

| Decision | Rationale |
|---|---|
| **Frontend-only architecture** | Privacy requirement mandates zero server processing. Static hosting is cheaper, simpler to deploy, and eliminates server maintenance. |
| **Stage 0 Capability Detection** | Probes device hardware (WebGL, WASM, RAM, cores) *before* analysis begins. Prevents browser crashes on low-end devices by adapting worker count, render DPI, and module selection dynamically. |
| **Analysis Profiles** | Quick / Standard / Deep profiles give users explicit control over speed vs. thoroughness. Each profile defines which modules run. |
| **Web Workers with Task Queue Scheduler** | CPU-intensive work runs off the main thread. A priority task queue replaces fixed worker dispatch, enabling pause, cancel, and reorder of tasks. |
| **Plugin-based Module Registry** | Detection modules register via `registerModule(module)`. New modules can be added without touching the pipeline orchestrator. |
| **Pipeline Checkpointing** | Each module reports `success | skipped | failed`. A failed module does not halt the pipeline — its weight is automatically redistributed to surviving modules. |
| **Device Heat Protection** | On sustained heavy compute, worker concurrency is throttled to `min(2, hardwareConcurrency / 2)` to prevent thermal throttling and fan noise on laptops. |
| **Dual-Explanation System** | Every finding carries both a plain-language `userExplanation` (default) and a `technicalExplanation` (expandable). Builds trust with non-technical users while satisfying auditors. |
| **Event-driven progress** | A pub/sub event bus decouples detection modules from the UI, enabling real-time progress without tight coupling. |
| **Weighted signal aggregation** | No single module determines the tamper score. A confidence-weighted combination produces more reliable results and reduces false positives. |

### 2.3 Data Flow

```
User drops PDF
      │
      ▼
File validation (type, size, magic bytes)
      │
      ▼
User selects Analysis Profile (Quick / Standard / Deep)
      │
      ▼
Stage 0: Capability Detection
  • WebGL, WASM, cores, RAM, OffscreenCanvas
  • Adapt: DPI, worker count, module enablement
      │
      ▼
ArrayBuffer loaded into memory
      │
      ▼
Analysis Controller builds execution plan
  (filtered by profile + device capabilities)
      │
      ▼
Worker Coordinator dispatches tasks via task queue
      │
      ▼
Detection modules execute (some sequential, some parallel)
  Each module emits: STEP_STARTED → STEP_PROGRESS → STEP_COMPLETED
  Failed modules → status = 'failed', weight redistributed
      │
      ▼
Signal Aggregator collects ModuleResult objects
      │
      ▼
Tamper Score Engine computes weighted final score
      │
      ▼
Dual-explanation findings generated
      │
      ▼
Report rendered in dashboard (user-friendly by default)
      │
      ▼
User can explore findings, toggle technical details,
view overlays, download report
```

---

## 3. Technology Stack

### 3.1 Core Stack

| Layer | Technology | Version Target | Purpose |
|---|---|---|---|
| Framework | React | 18+ | Component-based UI |
| Language | TypeScript | 5.x | Type safety across the codebase |
| Build | Vite | 5+ | Fast dev server, optimized production builds, native worker support |
| Routing | React Router | 6+ | Client-side navigation |
| State | Zustand | 4+ | Lightweight global state for analysis progress and results |
| Styling | Tailwind CSS | 3+ | Utility-first, rapid UI development |
| Charts | Recharts or D3.js | Latest | Tamper gauge, ELA heatmaps, score visualizations |

### 3.2 Analysis Libraries

| Library | Purpose | Load Strategy |
|---|---|---|
| **pdf.js** (Mozilla) | PDF parsing, rendering pages to canvas, extracting structure/metadata/fonts | Loaded eagerly; it is the core dependency |
| **Tesseract.js** | OCR — extract text from rendered page images | Lazy-loaded when OCR module runs; worker-based |
| **OpenCV.js** | Image processing — ELA, noise analysis, clone detection | Lazy-loaded WASM; runs in a dedicated worker |
| **TensorFlow.js** | ML inference — lightweight document forgery classifier | Lazy-loaded; WebGL backend preferred, WASM fallback |

### 3.3 Browser APIs

| API | Usage |
|---|---|
| **Web Workers** | Offload CPU-intensive analysis from the UI thread |
| **Canvas API** | Render PDF pages to pixel data for image analysis |
| **OffscreenCanvas** | Render inside workers (where supported) |
| **WebAssembly** | OpenCV.js and TensorFlow.js WASM backends |
| **IndexedDB** | Cache OCR models, OpenCV WASM binary, ML models |
| **Service Worker** | Cache static assets and large library files for offline/fast reload |
| **File API** | Read user-selected PDF files as ArrayBuffer |
| **Blob / URL.createObjectURL** | Generate downloadable report files |

### 3.4 Development Tooling

| Tool | Purpose |
|---|---|
| ESLint + Prettier | Code quality and formatting |
| Vitest | Unit and integration testing |
| Playwright | End-to-end testing |
| Storybook (optional) | UI component development in isolation |
| GitHub Actions | CI/CD pipeline |

### 3.5 Hosting

The application is a fully static site (HTML + JS + CSS + WASM + model files). Compatible with:

- **Vercel** — zero-config React/Vite deployment
- **Cloudflare Pages** — edge-cached, fast global delivery
- **Netlify** — simple static hosting with preview deploys
- **GitHub Pages** — free, simple, suitable for open-source distribution

No server runtime, no API endpoints, no database.

---

## 4. Frontend System Design

### 4.1 Component Architecture

```
<App>
├── <Layout>
│   ├── <Header />                — Logo, nav, theme toggle
│   ├── <Routes>
│   │   ├── <LandingPage />       — Hero, feature highlights, CTA
│   │   ├── <UploadPage />        — Drag-and-drop zone, file validation, profile selector
│   │   ├── <ProcessingPage />    — Progress bar, step tracker, scan timeline, live log
│   │   ├── <ReportDashboard />
│   │   │   ├── <TamperGauge />           — 0–100 animated gauge with confidence
│   │   │   ├── <ScoreExplanation />      — "Why this score?" panel
│   │   │   ├── <KeyFindings />           — Finding cards (user-friendly by default)
│   │   │   │   ├── <FindingCard />       — Severity badge, user explanation
│   │   │   │   └── <TechnicalDetail />   — Expandable technical explanation
│   │   │   ├── <ConfidencePanel />       — Confidence + evidence strength indicators
│   │   │   ├── <DocumentInfo />          — Metadata table
│   │   │   ├── <AnalysisSummary />       — Module result overview
│   │   │   ├── <ScanTimeline />          — Chronological log of analysis steps
│   │   │   ├── <SuspiciousRegionViewer />
│   │   │   │   ├── <PDFPageCanvas />
│   │   │   │   ├── <OverlayLayer />      — ELA, noise, OCR, layout
│   │   │   │   └── <RegionTooltip />     — Click-to-explain (dual-layer)
│   │   │   └── <ModuleDetailPanel />     — Expandable per-module detail
│   │   └── <DownloadReport />    — JSON / PDF export options
│   └── <Footer />
└── <Providers>
    ├── AnalysisProvider          — Zustand store
    └── ThemeProvider
```

### 4.2 Dual-Explanation System

Every finding in the system carries two layers of explanation:

1. **User Explanation** (shown by default) — Plain-language description understandable by non-technical users.
2. **Technical Explanation** (expandable) — Forensic detail for auditors and analysts.

The UI defaults to user-friendly language. A "View technical details" toggle expands the technical layer.

#### Example Finding Cards

**OCR Mismatch:**
```
⚠ Possible text modification detected — Page 2

Some text on this page may have been changed
after the document was created.

Confidence: High

[View technical details ▾]

  Technical analysis:
  OCR mismatch between rendered text and embedded text layer.
  Similarity score: 0.82
  Detected difference near region (x=210, y=540).
```

**Font Anomaly:**
```
⚠ Inconsistent formatting detected — Page 4

Different fonts were used in parts of this document.
This sometimes happens when new text is added during editing.

Confidence: Medium

[View technical details ▾]

  Technical analysis:
  Font inconsistency detected. Body text uses "TimesNewRoman"
  but paragraph 3 uses "Arial-BoldMT" (non-embedded subset).
```

**ELA / Image Forensics:**
```
⚠ Image differences detected — Page 1

Some areas of this page show image compression differences.
This can happen if parts of the document were modified
after the file was originally created.

Confidence: Medium

[View technical details ▾]

  Technical analysis:
  High error-level variance detected via ELA.
  Region (120,300)-(450,380) shows 3.2× average ELA intensity.
  Consistent with post-save pixel manipulation.
```

**Revision History:**
```
ℹ Multiple edits detected

This document was saved or modified multiple times.
That does not always mean tampering, but it indicates
the document has been edited after it was first created.

Confidence: Low

[View technical details ▾]

  Technical analysis:
  4 incremental updates detected (4 %%EOF markers).
  Cross-reference table rebuilt 3 times.
```

### 4.3 User-Friendly Module Labels

The UI replaces technical module names with approachable labels:

| Technical Module ID | UI Label | Icon Suggestion |
|---|---|---|
| `metadata` | Document Info Check | 📄 |
| `revision` | Edit History | 📝 |
| `fonts` | Font Consistency | 🔤 |
| `textlayer` | Text Layer Check | 📋 |
| `ocr` | Text Verification | 🔍 |
| `imageForensics` | Image Analysis | 🖼️ |
| `cloneDetection` | Copy-Paste Detection | 📋 |
| `noiseAnalysis` | Image Noise Check | 📊 |
| `bboxConsistency` | Text Position Check | 📐 |
| `digitAnomaly` | Number Consistency | 🔢 |
| `vectorRaster` | Content Type Check | 🧩 |
| `layout` | Layout Check | 📏 |
| `mlDetection` | AI Analysis | 🤖 |

### 4.4 State Management

Use **Zustand** for global state. Two primary stores:

#### AnalysisStore

```typescript
interface AnalysisStore {
  // File
  file: File | null;
  fileInfo: { name: string; size: number; pageCount: number } | null;
  fileHash: string | null;           // SHA-256 hex digest of the PDF (computed at Stage 1.5)
  scanId: string | null;             // crypto.randomUUID() — unique per scan session

  // Profile
  profile: AnalysisProfile;       // 'quick' | 'standard' | 'deep'

  // Device capabilities (from Stage 0)
  capabilities: DeviceCapabilities | null;

  // Status
  status: 'idle' | 'detecting-capabilities' | 'validating' | 'analyzing' | 'cancelled' | 'complete' | 'error';
  error: string | null;

  // Progress
  progress: AnalysisProgress;

  // Results
  moduleResults: Map<ModuleId, ModuleResult>;
  tamperScore: TamperScore | null;
  findings: Finding[];

  // Scan timeline
  scanTimeline: TimelineEntry[];

  // Actions
  setFile: (file: File) => void;
  setFileHash: (hash: string) => void;
  setProfile: (profile: AnalysisProfile) => void;
  setCapabilities: (caps: DeviceCapabilities) => void;
  startAnalysis: () => void;        // Generates scanId = crypto.randomUUID()
  cancelAnalysis: () => void;        // Step 1 of cancellation: sets status to 'cancelled' so UI ignores worker messages. Full sequence: (1) store.cancelAnalysis(), (2) taskQueue.cancelAll(), (3) terminate worker threads, (4) store.reset(), (5) navigate away from Processing Screen.
  updateProgress: (update: ProgressUpdate) => void;
  setModuleResult: (id: ModuleId, result: ModuleResult) => void;
  setTamperScore: (score: TamperScore) => void;
  addTimelineEntry: (entry: TimelineEntry) => void;
  reset: () => void;
}

type AnalysisProfile = 'quick' | 'standard' | 'deep';

interface DeviceCapabilities {
  webgl: boolean;
  wasm: boolean;
  hardwareConcurrency: number;
  deviceMemoryGB: number | null;     // navigator.deviceMemory (Chrome only)
  offscreenCanvas: boolean;
  sharedArrayBuffer: boolean;
  indexedDB: boolean;
  serviceWorker: boolean;
  tier: 'low' | 'medium' | 'high';  // Computed from above
}

interface TimelineEntry {
  timestamp: number;
  elapsed: string;      // "00:03"
  label: string;        // User-friendly: "Reading PDF", "Running text verification"
  status: 'started' | 'completed' | 'failed' | 'skipped';
}
```

#### AnalysisProgress

```typescript
interface AnalysisProgress {
  totalSteps: number;
  completedSteps: number;
  currentStep: string;
  currentModuleId: ModuleId | null;
  progressPercent: number;          // 0–100
  stepProgress: number;             // 0–100 within current step
  pageProgress: {
    currentPage: number;
    totalPages: number;
  } | null;
  activityLog: LogEntry[];
  startTime: number;
  estimatedRemainingMs: number | null;
}

interface LogEntry {
  timestamp: number;
  level: 'info' | 'warn' | 'detail';
  module: string;
  message: string;
}
```

### 4.5 Analysis Profiles

Users select a scan profile before analysis begins.

| Profile | Modules Included | Target Duration | Use Case |
|---|---|---|---|
| **Quick Scan** | metadata, revision, fonts, layout, vectorRaster, textlayer | ~2–5 seconds | Fast structural check. No heavy compute. |
| **Standard Scan** (default) | Quick + OCR, imageForensics (ELA only), bboxConsistency, digitAnomaly | ~10–30 seconds | Balanced analysis covering most fraud patterns. |
| **Deep Scan** | Standard + cloneDetection, noiseAnalysis, mlDetection, full image forensics | ~30–90 seconds | Maximum thoroughness. All modules enabled. |

The Analysis Controller reads the selected profile and device capabilities, then builds an execution plan containing only the enabled modules.

### 4.6 Routing

| Path | Component | Description |
|---|---|---|
| `/` | LandingPage | Product introduction, feature highlights |
| `/scan` | UploadPage | File selection, validation, profile selector |
| `/scan/processing` | ProcessingPage | Analysis in progress with scan timeline |
| `/scan/report` | ReportDashboard | Full forensic report (user-friendly default) |
| `/scan/report/:moduleId` | ModuleDetailPage | Deep dive into single module |
| `/scan/report/download` | DownloadReport | Export options |

### 4.7 Responsive Design

- Mobile-first layout using Tailwind responsive utilities.
- The PDF viewer and overlay system will use a constrained viewport with pan/zoom on mobile.
- The processing screen will collapse the step tracker into a vertical timeline on small screens.
- Minimum supported viewport: 360px width.

---

## 5. Analysis Pipeline Design

### 5.1 Pipeline Overview

The analysis pipeline is a multi-stage sequential/parallel execution plan, preceded by Stage 0 (capability detection). Some stages depend on outputs of earlier stages; others can run concurrently. The pipeline is resilient — individual module failures are checkpointed and their scoring weight is redistributed.

```
Stage  Name                        Depends On       Runs In         Parallelizable
─────  ────────────────────────────  ───────────────  ──────────────  ──────────────
 0     Capability Detection         —                Main thread     No
 1     Read PDF File                —                Main thread     No
 2     Parse PDF Structure          Stage 1          Worker          No
 3     Extract Metadata             Stage 2          Worker          ─┐
 4     Detect Revision History      Stage 2          Worker           │
 5     Extract Fonts                Stage 2          Worker           ├─ Parallel
 6     Vector/Raster Detection      Stage 2          Worker           │
 7     Text Layer Detection         Stage 2          Worker          ─┘
 8     Render Pages to Canvas       Stage 2          Worker          No (streamed per page)
 9     Run OCR                      Stage 8          Worker          ─┐
10     Image Forensic Analysis      Stage 8          Worker           │
11     BBox Consistency Check       Stage 2, 9       Worker           ├─ Parallel (per page)
12     Digit Anomaly Detection      Stage 9          Worker           │
13     Layout Anomaly Detection     Stage 2, 9       Worker          ─┘
14     ML-Based Detection           Stage 8          Worker          (parallel with 9–13)
15     Compute Tamper Score          Stages 3–14      Main thread     No
```

*Note: Not all stages run in every scan. The execution plan is filtered by the selected Analysis Profile and device capabilities.*

### 5.2 Stage 0 — Capability Detection (NEW)

Runs before any analysis. Probes the browser environment and adapts the pipeline accordingly.

**Probes:**

| Check | API | Purpose |
|---|---|---|
| WebGL | Canvas `getContext('webgl2')` / `getContext('webgl')` | Determines TF.js backend |
| WASM | `typeof WebAssembly !== 'undefined'` | Required for OpenCV, TF.js WASM fallback |
| CPU cores | `navigator.hardwareConcurrency` | Sizes worker pool |
| Device RAM | `navigator.deviceMemory` (Chrome) | Determines render DPI, page sampling |
| OffscreenCanvas | `typeof OffscreenCanvas !== 'undefined'` | Enables in-worker rendering |
| SharedArrayBuffer | `typeof SharedArrayBuffer !== 'undefined'` | Enables zero-copy worker data transfer |
| IndexedDB | `'indexedDB' in window` | Model/library caching |
| Service Worker | `'serviceWorker' in navigator` | Static asset caching |

**Device Tier Classification:**

| Tier | Criteria | Adaptations |
|---|---|---|
| **High** | ≥ 8 cores, ≥ 8 GB RAM, WebGL available | Full pipeline, 150 DPI, 4 workers |
| **Medium** | 4–7 cores, 4–7 GB RAM | Standard pipeline, 120–150 DPI, 2–3 workers |
| **Low** | < 4 cores or < 4 GB RAM or no WebGL | Quick profile forced, 100 DPI, 1–2 workers, ML module skipped |

**Dynamic Adaptations:**

| Capability Gap | Action |
|---|---|
| Low RAM (< 4 GB) | Reduce render DPI to 100. Force page sampling for docs > 20 pages. |
| No WebGL | TF.js → WASM backend. If no WASM either, skip ML module entirely. |
| Very weak device (< 4 cores) | Skip ML module. Limit worker pool to 1. Warn user of slower analysis. |
| No OffscreenCanvas | Fall back to main-thread Canvas rendering (Safari). |

### 5.3 Stage Definitions

#### Stage 1 — Read PDF File
- Read the user-selected `File` object as an `ArrayBuffer`.
- Validate: file type (`application/pdf` or `.pdf` extension), file size (≤ 50 MB), and magic bytes (`%PDF-`).
- **Zip bomb protection:** Check that raw file size / compressed size ratio is ≤ 100:1. Reject if decompressed content exceeds 200 MB.
- Output: `ArrayBuffer`

#### Stage 1.5 — File Fingerprint (SHA-256)
- Compute a deterministic hash of the raw PDF bytes using the Web Crypto API:
  ```typescript
  const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  ```
- Store in `AnalysisStore.fileHash`.
- **Uses:**
  - Deterministic seed for smart page sampling (same file → same sample every time).
  - Scan deduplication — if the user re-uploads the same file, offer to show cached results.
  - Report fingerprint — included in all exported PDF/JSON reports.
  - Future: batch scanning can group identical documents.
- Output: `string` (64-character hex SHA-256 digest)

#### Stage 2 — Parse PDF Structure
- Load the `ArrayBuffer` into pdf.js (`getDocument()`). Disable embedded file extraction.
- Extract: page count, page dimensions, cross-reference table structure.
- Validate: page count ≤ 200.
- Output: `PDFDocumentProxy`, page metadata array.

#### Stage 3 — Extract Metadata
- Read the PDF info dictionary: Title, Author, Subject, Creator, Producer, CreationDate, ModDate, Keywords.
- Read XMP metadata stream if present.
- Pass to `MetadataAnalysisModule`.
- Output: `MetadataResult`

#### Stage 4 — Detect Revision History
- Scan the raw PDF byte stream for multiple `%%EOF` markers and `startxref` entries.
- Count incremental update sections.
- Pass to `RevisionDetectionModule`.
- Output: `RevisionResult`

#### Stage 5 — Extract Fonts
- Enumerate fonts used across all pages via pdf.js operator list.
- Detect: font count, font types, embedded vs. system fonts, name anomalies.
- Pass to `FontAnomalyModule`.
- Output: `FontResult`

#### Stage 6 — Vector/Raster Detection (NEW)
- For each page, inspect pdf.js operator list to count vector drawing operations vs. embedded image objects.
- Flag pages that are predominantly rasterized (full-page image with no or minimal vector text).
- Output: `VectorRasterResult`

#### Stage 7 — Text Layer Detection
- For each page, call pdf.js `getTextContent()`.
- Determine if the page has an embedded text layer or is image-only.
- Output: `TextLayerResult` (feeds into OCR and BBox modules).

#### Stage 8 — Render Pages to Canvas
- For each page, render at adaptive DPI (see §10.5) to an `OffscreenCanvas` (or regular `Canvas` as fallback).
- Extract `ImageData` pixel arrays.
- **Smart Page Sampling** (for large documents — see §10.4): Not all pages may be rendered.
- Stream pages one-by-one to avoid memory spikes.
- Output: `PageImage[]` — per-page `ImageData` objects.

#### Stage 9 — Run OCR
- For each rendered `PageImage`, run Tesseract.js to extract text and bounding boxes.
- **Language:** `eng` (English only). Keeps model download to ~15 MB. Multi-language support is a future feature (see §15.4).
- Compare OCR text against embedded text layer (from Stage 7).
- Pass to `OCRComparisonModule`.
- Output: `OCRResult`

#### Stage 10 — Image Forensic Analysis
- For each `PageImage`, run via OpenCV.js:
  - **Error Level Analysis (ELA):** Re-compress at fixed quality, compute difference image.
  - **Clone Detection:** (Deep Scan only) Sliding-window block matching to find duplicated regions.
  - **Noise Consistency Analysis:** (Deep Scan only) Compute local noise variance maps, detect inconsistencies.
- Pass to `ImageForensicsModule`.
- Output: `ImageForensicsResult` (including heatmap overlay data)

#### Stage 11 — Bounding Box Consistency Check (NEW)
- Compare pdf.js text bounding boxes (Stage 7) against OCR bounding boxes (Stage 9).
- Significant misalignment indicates image overlay tampering (whiteout + retype pattern).
- Very strong forensic signal.
- Output: `BBoxConsistencyResult`

#### Stage 12 — Digit Anomaly Detection (NEW)
- From OCR results, extract digit sequences (numbers, dates, amounts).
- Check: digit font consistency, digit spacing, digit alignment within sequences.
- Common in salary/invoice/date fraud: "5000" → "9000" produces spacing anomalies.
- Output: `DigitAnomalyResult`

#### Stage 13 — Layout Anomaly Detection
- Using pdf.js text content positions and OCR bounding boxes:
  - Check text alignment consistency (margin deviations).
  - Check line spacing consistency.
  - Check font size consistency within logical sections.
- Pass to `LayoutConsistencyModule`.
- Output: `LayoutResult`

#### Stage 14 — ML-Based Detection
- (Deep Scan only) Run lightweight CNN classifier on rendered page images.
- Output: per-page tampering probability.
- If TF.js unavailable, module status = `skipped`, weight redistributed.

#### Stage 15 — Compute Tamper Score
- Collect all `ModuleResult` objects (including `failed` and `skipped` modules).
- Run weighted aggregation through `TamperScoreEngine` with automatic weight redistribution.
- Generate dual-explanation findings.
- Output: `TamperScore`

### 5.4 Pipeline Checkpointing

Every module reports a status:

```typescript
type ModuleStatus = 'success' | 'skipped' | 'failed';
```

**Rules:**
- If a module throws an unrecoverable error → status = `failed`.
- If a module is excluded by profile or capability → status = `skipped`.
- Failed/skipped module weight is redistributed proportionally to surviving modules.
- The pipeline **never** halts due to a single module failure (except Stage 1–2 which are critical).
- The final report shows which modules ran, which were skipped, and which failed.

**Example:** If `ocr` (weight 0.18) fails, its weight is redistributed:

```
Remaining modules total weight = 1.0 - 0.18 = 0.82
Each surviving module's effective weight = original_weight / 0.82
```

### 5.5 Module Interface Contract

Every detection module must implement:

```typescript
interface DetectionModule {
  id: ModuleId;
  name: string;                       // Technical name
  displayName: string;                // User-friendly UI label
  description: string;
  weight: number;                     // 0.0–1.0, used in scoring
  profiles: AnalysisProfile[];        // Which profiles include this module

  analyze(input: ModuleInput): Promise<ModuleResult>;
}

interface ModuleInput {
  pdfDocument: PDFDocumentProxy;
  rawBytes: ArrayBuffer;
  pageImages: PageImage[];           // May be empty if not yet rendered
  ocrResults: OCRPageResult[];       // May be empty if OCR not yet run
  metadata: PDFMetadata;
  capabilities: DeviceCapabilities;  // From Stage 0
  emit: (event: ProgressEvent) => void;
}

interface ModuleResult {
  moduleId: ModuleId;
  status: ModuleStatus;              // 'success' | 'skipped' | 'failed'
  score: number;                     // 0.0–1.0 (0=clean, 1=tampered)
  confidence: number;                // 0.0–1.0
  findings: Finding[];
  overlays: OverlayData[];           // Visual overlay data for the viewer
  raw: Record<string, unknown>;      // Module-specific raw data
  executionTimeMs: number;
  error?: string;                    // Populated if status = 'failed'
}

interface Finding {
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  title: string;                     // Short title (user-friendly)
  userExplanation: string;           // Plain-language explanation for non-technical users
  technicalExplanation: string;      // Detailed forensic explanation for analysts
  page?: number;
  region?: BoundingBox;
  evidence?: string;
}
```

### 5.6 Plugin-Based Module Registry

Modules register themselves via a central registry rather than being hardcoded in the pipeline:

```typescript
class ModuleRegistry {
  private modules: Map<ModuleId, DetectionModule> = new Map();

  registerModule(module: DetectionModule): void {
    this.modules.set(module.id, module);
  }

  getModulesForProfile(profile: AnalysisProfile): DetectionModule[] {
    return [...this.modules.values()]
      .filter(m => m.profiles.includes(profile));
  }

  getModule(id: ModuleId): DetectionModule | undefined {
    return this.modules.get(id);
  }
}

// Usage — each module file self-registers:
// modules/metadata.ts
registry.registerModule(new MetadataAnalysisModule());
```

This makes adding future modules trivial — create a new file in `modules/`, implement `DetectionModule`, and call `registerModule`.

### 5.7 Pipeline Executor

```typescript
class AnalysisPipeline {
  private registry: ModuleRegistry;
  private eventBus: EventBus;
  private taskQueue: TaskQueueScheduler;

  async execute(file: File, profile: AnalysisProfile, caps: DeviceCapabilities): Promise<AnalysisReport> {
    const enabledModules = this.registry.getModulesForProfile(profile);
    const analysisStart = Date.now();
    const MAX_ANALYSIS_MS = 5 * 60 * 1000; // 5 minutes

    // Stage 1: Read file
    this.emit('STEP_STARTED', { step: 1, name: 'Reading PDF' });
    const buffer = await readFile(file);
    this.emit('STEP_COMPLETED', { step: 1 });

    // Stage 2: Parse
    this.emit('STEP_STARTED', { step: 2, name: 'Parsing PDF structure' });
    const pdfDoc = await parsePDF(buffer);
    this.emit('STEP_COMPLETED', { step: 2 });

    // Stages 3–7: Parallel (structural analysis)
    const structuralResults = await Promise.allSettled([
      this.runModuleSafe('metadata', { pdfDoc, buffer }),
      this.runModuleSafe('revision', { pdfDoc, buffer }),
      this.runModuleSafe('fonts', { pdfDoc, buffer }),
      this.runModuleSafe('vectorRaster', { pdfDoc }),
      this.runModuleSafe('textlayer', { pdfDoc }),
    ]);

    // Stage 8: Render pages (sequential/streamed, with smart sampling)
    const pagesToRender = this.selectPages(pdfDoc, profile, caps);
    const pageImages = await this.renderPages(pdfDoc, pagesToRender, caps);

    this.checkTimeout(analysisStart, MAX_ANALYSIS_MS);

    // Stages 9–14: Parallel (per-page analysis)
    const analysisResults = await Promise.allSettled([
      this.runModuleSafe('ocr', { pdfDoc, pageImages }),
      this.runModuleSafe('imageForensics', { pageImages }),
      this.runModuleSafe('bboxConsistency', { pdfDoc, pageImages }),
      this.runModuleSafe('digitAnomaly', { pageImages }),
      this.runModuleSafe('layout', { pdfDoc, pageImages }),
      this.runModuleSafe('mlDetection', { pageImages }),
    ]);

    this.checkTimeout(analysisStart, MAX_ANALYSIS_MS);

    // Runtime guard: abort with partial results if analysis exceeds 5 minutes
    if (Date.now() - analysisStart > MAX_ANALYSIS_MS) {
      this.emit('ANALYSIS_TIMEOUT', { message: 'Analysis timeout — returning partial results' });
      const partialResults = this.collectResults([...structuralResults, ...analysisResults]);
      const score = this.computeScore(partialResults, enabledModules);
      return { score, modules: partialResults, findings: this.aggregateFindings(partialResults), partial: true };
    }

    // Stage 15: Score (with checkpoint-aware weight redistribution)
    const allResults = this.collectResults([...structuralResults, ...analysisResults]);
    const score = this.computeScore(allResults, enabledModules);

    return { score, modules: allResults, findings: this.aggregateFindings(allResults), partial: false };
  }

  /** Check timeout between stages; abort early if exceeded */
  private checkTimeout(startTime: number, maxMs: number): void {
    if (Date.now() - startTime > maxMs) {
      throw new AnalysisTimeoutError('Analysis exceeded maximum runtime of 5 minutes');
    }
  }

  /** Wraps module execution — catches failures and returns failed ModuleResult */
  private async runModuleSafe(id: ModuleId, input: Partial<ModuleInput>): Promise<ModuleResult> {
    try {
      const module = this.registry.getModule(id);
      if (!module) return this.skippedResult(id);
      return await module.analyze(input as ModuleInput);
    } catch (err) {
      this.emit('STEP_ERROR', { moduleId: id, error: String(err) });
      return this.failedResult(id, String(err));
    }
  }
}
```

---

## 6. Detection Module Breakdown

### 6.1 Metadata Analysis Module

**ID:** `metadata` · **UI Label:** Document Info Check  
**Weight:** 0.08 · **Profiles:** Quick, Standard, Deep  
**Input:** PDF info dictionary, XMP metadata  

| Check | What It Detects | Severity |
|---|---|---|
| Creator ≠ Producer | Document created in one tool, edited in another | Medium |
| Known editor signatures | Producer contains "Adobe Acrobat", "PDFill", "iText", "Foxit Editor" suggesting post-creation editing | Medium |
| ModDate significantly after CreationDate | Document modified long after creation | Low |
| Missing metadata fields | Stripped metadata may indicate intentional concealment | Low |
| XMP / Info dictionary mismatch | Inconsistency between two metadata sources | High |

**Dual-Explanation Example:**
- **User:** "This document was created with one program but edited with a different program."
- **Technical:** "Creator field ('Microsoft Word') differs from Producer field ('Adobe Acrobat Pro 11.0'). Indicates post-creation editing."

**Output:** Score 0.0–1.0 based on number and severity of flags.

### 6.2 Revision Detection Module

**ID:** `revision` · **UI Label:** Edit History  
**Weight:** 0.12 · **Profiles:** Quick, Standard, Deep  
**Input:** Raw PDF bytes  

| Check | What It Detects | Severity |
|---|---|---|
| Multiple `%%EOF` markers | Incremental saves (common in edited PDFs) | Medium |
| Multiple `startxref` entries | Cross-reference table updates | Medium |
| Object stream modifications | Objects added or replaced in later revisions | High |
| High revision count (>3) | Unusual number of edits | Medium |

**Dual-Explanation Example:**
- **User:** "This document was saved or modified multiple times. That does not always mean tampering, but it indicates the document has been edited after it was first created."
- **Technical:** "4 incremental updates detected (4 %%EOF markers). Cross-reference table rebuilt 3 times."

**Technique:** Scan raw bytes for `%%EOF` occurrences. Parse cross-reference sections. Count incremental update blocks.

### 6.3 Font Anomaly Detection Module

**ID:** `fonts` · **UI Label:** Font Consistency  
**Weight:** 0.08 · **Profiles:** Quick, Standard, Deep  
**Input:** Font list from pdf.js  

| Check | What It Detects | Severity |
|---|---|---|
| Mixed font families in body text | Inconsistent typography suggesting local edits | Medium |
| Non-embedded fonts | Fonts that may render differently across systems | Low |
| Unusual font names | Auto-generated or obfuscated font names | Medium |
| Font subset naming patterns | CID font subsets that indicate selective embedding | Low |

**Dual-Explanation Example:**
- **User:** "Different fonts were used in parts of this document. This sometimes happens when new text is added during editing."
- **Technical:** "Font inconsistency detected. Body text uses 'TimesNewRoman' but paragraph 3 uses 'Arial-BoldMT' (non-embedded subset)."

### 6.4 Text Layer Detection Module

**ID:** `textlayer` · **UI Label:** Text Layer Check  
**Weight:** (Feeds into OCR and BBox modules, no independent scoring weight)  
**Profiles:** Quick, Standard, Deep  
**Input:** pdf.js `getTextContent()` per page  

Determines whether the PDF contains an embedded text layer or is image-only. This information is used by the OCR Comparison Module and BBox Consistency Module.

### 6.5 OCR Comparison Module

**ID:** `ocr` · **UI Label:** Text Verification  
**Weight:** 0.18 · **Profiles:** Standard, Deep  
**Input:** Rendered page images + embedded text content  

| Check | What It Detects | Severity |
|---|---|---|
| OCR text ≠ embedded text | Visible text differs from what's in the text layer — strong tampering indicator | Critical |
| Missing text layer regions | Parts of the page have visible text but no embedded text | High |
| Character-level mismatches | Specific characters differ, indicating selective text replacement | Critical |

**Dual-Explanation Example:**
- **User:** "Some text on this page appears different from what is stored inside the PDF file. This may happen if someone edited the document visually (for example by changing numbers or words using an image editor)."
- **Technical:** "OCR mismatch detected between rendered text and embedded text layer. Similarity score: 0.82. Detected difference near region (x=210, y=540)."

**Technique:**
1. Render page → Tesseract.js (`lang: 'eng'`) → OCR text + bounding boxes.
2. Extract embedded text via pdf.js.
3. Normalize both (whitespace, case).
4. Compute Levenshtein distance / similarity ratio.
5. Flag regions where similarity < threshold (e.g., 0.90).

### 6.6 Image Forensics Module

**ID:** `imageForensics` · **UI Label:** Image Analysis  
**Weight:** 0.20 · **Profiles:** Standard (ELA only), Deep (all sub-modules)  
**Input:** Rendered page `ImageData`  

#### 6.6.1 Error Level Analysis (ELA)

1. Take original rendered image.
2. Re-compress as JPEG at quality 95.
3. Compute per-pixel absolute difference between original and recompressed.
4. Regions with higher error levels indicate areas that were modified after the last save (different compression history).
5. Generate ELA heatmap overlay.

**Dual-Explanation Example:**
- **User:** "Some areas of this page show image compression differences. This can happen if parts of the document were modified after the file was originally created."
- **Technical:** "High error-level variance detected via ELA. Region (120,300)-(450,380) shows 3.2× average ELA intensity. Consistent with post-save pixel manipulation."

#### 6.6.2 Clone Detection (Deep Scan only)

1. Divide image into overlapping blocks (e.g., 16×16 px).
2. Compute feature vectors (DCT coefficients or pixel hashing) for each block.
3. Find blocks with near-identical features at different spatial locations.
4. Flag matched pairs as potential copy-paste regions.

**Dual-Explanation Example:**
- **User:** "Identical image content was found in two different locations on this page. This can indicate that part of the document was copied and pasted to cover original content."
- **Technical:** "Clone detection: 12 matched block pairs found between regions (50,200)-(120,250) and (300,200)-(370,250). DCT similarity: 0.97."

#### 6.6.3 Noise Consistency Analysis (Deep Scan only)

1. Extract noise residual using a high-pass filter (or Wiener filter via OpenCV).
2. Compute local noise variance in a sliding window.
3. Regions with significantly different noise variance indicate splicing or compositing.
4. Generate noise inconsistency map overlay.

**Dual-Explanation Example:**
- **User:** "Some parts of this page have a different image quality than the rest. This can happen when content from another source is pasted into the document."
- **Technical:** "Noise variance inconsistency detected. Region (200,100)-(400,300) has noise σ²=12.4 vs page average σ²=5.1 (2.4× deviation)."

**Output:** Score 0.0–1.0 + heatmap overlay data for each sub-technique.

### 6.7 Bounding Box Consistency Module (NEW)

**ID:** `bboxConsistency` · **UI Label:** Text Position Check  
**Weight:** 0.08 · **Profiles:** Standard, Deep  
**Input:** pdf.js text bounding boxes + OCR bounding boxes  

A very strong forensic signal used by professional document fraud detection systems.

| Check | What It Detects | Severity |
|---|---|---|
| BBox misalignment | pdf.js text position ≠ OCR detected text position | High |
| Whiteout + retype pattern | Large positional offset indicates someone covered original text with a white box and retyped new text as an image overlay | Critical |
| Selective region misalignment | Only certain text regions are misaligned while the rest match perfectly | Critical |

**Dual-Explanation Example:**
- **User:** "The position of text stored in the document doesn't match where the text actually appears on the page. This can happen if someone covered the original text and placed new text over it."
- **Technical:** "Text bounding box misalignment on page 2. pdf.js reports text at (210,540) but OCR locates corresponding text at (215,548). Offset: 8.5px. Threshold: 5px. Pattern consistent with image overlay tampering."

**Technique:**
1. Extract text item positions from pdf.js `getTextContent()` (each item has `transform` with x,y coordinates).
2. Extract OCR word bounding boxes from Tesseract.js output.
3. Match corresponding text items by content similarity.
4. Compute positional offset for each matched pair.
5. Flag pairs where offset exceeds threshold (accounting for render DPI scaling).

### 6.8 Digit Anomaly Detection Module (NEW)

**ID:** `digitAnomaly` · **UI Label:** Number Consistency  
**Weight:** 0.08 · **Profiles:** Standard, Deep  
**Input:** OCR results with bounding boxes  

Many real-world document frauds involve number manipulation: salaries, invoice totals, dates, account numbers.

| Check | What It Detects | Severity |
|---|---|---|
| Digit font inconsistency | Individual digits within a number rendered in a different font or weight | High |
| Digit spacing anomaly | Irregular spacing between digits compared to the surrounding text | High |
| Digit alignment anomaly | Digits that are vertically misaligned within a number sequence | Medium |
| Digit size variation | Individual digits that differ in size from their neighbors | Medium |

**Dual-Explanation Example:**
- **User:** "Some numbers in this document appear to have inconsistent spacing or alignment. This can happen when individual digits are changed after the document was created."
- **Technical:** "Digit spacing anomaly detected on page 1. Sequence '9000' at (310,205) has inter-digit spacing [8px, 12px, 8px] — middle gap deviates by 50% from mean. Consistent with single-digit replacement."

**Technique:**
1. From OCR output, extract all numeric sequences (regex: `/\d{2,}/`).
2. For each sequence, extract per-character bounding boxes.
3. Compute inter-character spacing, vertical alignment, and character height.
4. Detect outliers using z-score against the sequence's own statistics.
5. Cross-reference with font information from pdf.js when available.

### 6.9 Vector/Raster Detection Module (NEW)

**ID:** `vectorRaster` · **UI Label:** Content Type Check  
**Weight:** 0.05 · **Profiles:** Quick, Standard, Deep  
**Input:** pdf.js operator list per page  

Edited PDFs often convert text to images to hide manipulation. This module detects that pattern.

| Check | What It Detects | Severity |
|---|---|---|
| Full-page raster with no vector text | Page is entirely an image — may be a scanned document or a flattened edit | Medium |
| Mixed vector + covering raster | Page has vector text underneath a large raster image overlay | Critical |
| Inconsistent page types | Some pages are vector, others are rasterized, within the same document | High |

**Dual-Explanation Example:**
- **User:** "Some pages in this document are stored as images instead of text. This sometimes happens when a document is edited and then 'flattened' to hide the changes."
- **Technical:** "Page 3 contains 1 full-page raster image (1275×1650px) with only 2 vector text operations. Pages 1–2 and 4–5 are fully vector. Inconsistent page composition suggests selective flattening."

**Technique:**
1. Iterate pdf.js operator list for each page.
2. Count: `paintImageXObject` calls (raster) vs. `showText`/`showSpacedText` calls (vector).
3. Compute vector/raster ratio per page.
4. Flag pages where the ratio deviates significantly from the document average.

### 6.10 Layout Consistency Detection Module

**ID:** `layout` · **UI Label:** Layout Check  
**Weight:** 0.08 · **Profiles:** Quick, Standard, Deep  
**Input:** Text positions from pdf.js, OCR bounding boxes  

| Check | What It Detects | Severity |
|---|---|---|
| Margin deviations | Text blocks with different left/right margins than the page norm | Medium |
| Line spacing inconsistency | Lines with abnormal vertical spacing | Medium |
| Alignment breaks | Text that breaks the dominant alignment pattern | Medium |
| Overlapping text regions | Text placed on top of other content (whiteout + retype pattern) | High |

**Dual-Explanation Example:**
- **User:** "Text on this page is not aligned consistently. Some lines have different spacing or margins, which can indicate that text was added or changed."
- **Technical:** "Line spacing anomaly on page 3. Lines 12–14 have 18px spacing vs. document norm of 14px (28% deviation). Left margin at line 13: 82px vs. page norm 72px."

### 6.11 ML-Based Tamper Detection Module

**ID:** `mlDetection` · **UI Label:** AI Analysis  
**Weight:** 0.05 · **Profiles:** Deep  
**Input:** Rendered page images (resized to model input dimensions)  

**Model:** A lightweight CNN binary classifier (tampered vs. original). Trained on publicly available document forgery datasets. Converted to TensorFlow.js format (quantized, ≤ 5 MB).

**Inference pipeline:**
1. Resize page image to 224×224.
2. Normalize pixel values to [0, 1].
3. Run inference via TensorFlow.js (WebGL preferred, WASM fallback).
4. Output: per-page probability of tampering.

**Dual-Explanation Example:**
- **User:** "Our AI model detected patterns on this page that are commonly associated with document tampering."
- **Technical:** "CNN forgery classifier output: page 2 tampering probability 0.78 (threshold: 0.5). Model: TamperNet-v1 (MobileNetV2 backbone, 224×224 input)."

**Fallback chain:** TensorFlow.js backend selection uses a try/catch cascade to handle WebGL drivers that exist but crash at runtime:

```typescript
async function initTFBackend(): Promise<'webgl' | 'wasm' | null> {
  try {
    await tf.setBackend('webgl');
    await tf.ready();
    return 'webgl';
  } catch {
    try {
      await tf.setBackend('wasm');
      await tf.ready();
      return 'wasm';
    } catch {
      return null; // Module will be skipped
    }
  }
}
```

If both backends fail, the module is skipped (`status: 'skipped'`) and its weight is redistributed to surviving modules.

---

## 7. Tamper Score Engine

### 7.1 Weighted Scoring Formula

```
TamperScore = Σ (module_score × effective_weight × confidence) / Σ (effective_weight × confidence)
```

Where:
- `module_score` ∈ [0.0, 1.0] — per-module tamper indication
- `effective_weight` — base weight adjusted for failed/skipped modules (see §7.4)
- `confidence` ∈ [0.0, 1.0] — module's self-reported confidence

### 7.2 Default Weights

| Module | ID | Weight | Profiles | Rationale |
|---|---|---|---|---|
| Document Info Check | `metadata` | 0.08 | Q/S/D | Easy to spoof; supportive evidence only |
| Edit History | `revision` | 0.12 | Q/S/D | Strong structural indicator |
| Font Consistency | `fonts` | 0.08 | Q/S/D | Moderate signal |
| Text Verification | `ocr` | 0.18 | S/D | High-value — directly detects text replacement |
| Image Analysis | `imageForensics` | 0.20 | S/D | Strongest visual evidence of manipulation |
| Text Position Check | `bboxConsistency` | 0.08 | S/D | Very strong signal for overlay tampering |
| Number Consistency | `digitAnomaly` | 0.08 | S/D | Targets common fraud patterns |
| Content Type Check | `vectorRaster` | 0.05 | Q/S/D | Detects page flattening |
| Layout Check | `layout` | 0.08 | Q/S/D | Supportive structural signal |
| AI Analysis | `mlDetection` | 0.05 | D | Supplementary; model accuracy varies |
| **Total** | | **1.00** | | |

*Note: `textlayer` has no independent weight (feeds into OCR and BBox modules).*

### 7.3 Final Score Output

```typescript
interface TamperScore {
  value: number;                     // 0–100
  interpretation: ScoreInterpretation;
  confidence: ScoreConfidence;
  evidenceStrength: EvidenceStrength;
  breakdown: ModuleScoreBreakdown[];
  topFindings: Finding[];            // Top 5 most severe findings
  explanation: ScoreExplanation;     // "Why this score?" panel data
}

type ScoreInterpretation =
  | 'likely_original'     // 0–20
  | 'minor_edits'         // 21–40
  | 'suspicious'          // 41–70
  | 'likely_tampered';    // 71–100

type ScoreConfidence = 'low' | 'medium' | 'high';
type EvidenceStrength = 'weak' | 'moderate' | 'strong';

interface ScoreExplanation {
  userSummary: string;            // "This document shows signs of editing on page 2."
  primarySignals: string[];       // ["Possible text change on page 2", "Image differences detected"]
  modulesRan: number;
  modulesSkipped: number;
  modulesFailed: number;
}
```

### 7.4 Checkpoint-Aware Weight Redistribution

When modules are skipped or fail, their weights are redistributed proportionally:

```typescript
function computeEffectiveWeights(
  modules: DetectionModule[],
  results: Map<ModuleId, ModuleResult>
): Map<ModuleId, number> {
  // Sum weights of successful modules only
  const activeWeight = modules
    .filter(m => results.get(m.id)?.status === 'success')
    .reduce((sum, m) => sum + m.weight, 0);

  // Redistribute: each active module gets (original_weight / activeWeight)
  const effective = new Map<ModuleId, number>();
  for (const m of modules) {
    const result = results.get(m.id);
    if (result?.status === 'success') {
      effective.set(m.id, m.weight / activeWeight);
    }
  }
  return effective;
}
```

**Example:** If `ocr` (0.18) and `mlDetection` (0.05) both fail:
- Active weight = 1.0 − 0.18 − 0.05 = 0.77
- `metadata` effective weight = 0.08 / 0.77 = 0.104
- `imageForensics` effective weight = 0.20 / 0.77 = 0.260
- etc.

### 7.5 Confidence and Evidence Strength

**Score Confidence** depends on how many modules contributed:

| Modules Succeeded | Confidence |
|---|---|
| ≥ 80% of enabled modules | High |
| 50–79% of enabled modules | Medium |
| < 50% of enabled modules | Low |

**Evidence Strength** depends on the distribution of module scores:

| Condition | Strength |
|---|---|
| ≥ 3 modules agree (score > 0.5 or score < 0.2) | Strong |
| 1–2 modules disagree | Moderate |
| Modules produce conflicting signals | Weak |

### 7.6 Score Smoothing

Before applying interpretation bands, the raw weighted score is rounded to an integer:

```typescript
const finalScore = Math.round(rawWeightedScore * 100); // 0–100 integer
```

This prevents band-boundary oscillation (e.g., a raw score of 40.6 vs. 41.2 flipping between "Minor Edits" and "Suspicious" across identical runs). The rounded integer value is what gets stored, displayed, and exported.

### 7.7 Interpretation Bands

| Range | Label | Color | User-Facing Description |
|---|---|---|---|
| 0–20 | Likely Original | Green | "No significant signs of tampering detected." |
| 21–40 | Minor Edits | Yellow | "Some editing indicators detected. This could be normal (e.g., form filling) or could indicate changes." |
| 41–70 | Suspicious | Orange | "Multiple indicators of possible tampering found. We recommend manual review." |
| 71–100 | Likely Tampered | Red | "Strong evidence of document manipulation detected. This document may have been altered." |

### 7.8 Score Explanation Panel

The dashboard shows a "Why this score?" panel:

```
Tamper Score: 68 (Suspicious)

Confidence: High · Evidence Strength: Moderate

Why?
• Possible text change detected on page 2
• Image compression differences detected on page 1
• Inconsistent fonts detected in paragraphs 3–5

8 of 10 modules ran successfully.
1 module skipped (AI Analysis — WebGL unavailable).
1 module failed (Copy-Paste Detection — timeout).
```

### 7.9 Analysis Disclaimer

Every report — both in the dashboard UI and in exported PDF/JSON — must include this disclaimer:

> **Disclaimer:** This analysis provides automated indicators of possible tampering. It is not a definitive authenticity certification. Manual expert review may still be required.

This is rendered as a muted info box directly below the Score Explanation Panel in the dashboard, and as a dedicated section on the cover page of exported PDF reports.

---

## 8. UI Flow

### 8.1 User Journey Map

```
┌───────────┐     ┌───────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Landing   │────▶│  Upload   │────▶│  Processing  │────▶│   Report     │────▶│  Download    │
│  Page      │     │  Page     │     │  Screen      │     │  Dashboard   │     │  Report      │
└───────────┘     └───────────┘     └──────────────┘     └──────────────┘     └──────────────┘
                        │                                       │
                        │ (drag/drop or click)                  │ (click module)
                        │ (select profile)                      ▼
                        ▼                                 Module Detail
                  File Validation                         Page (dual explanation)
                  Profile Selection
                  Capability Detection
```

### 8.2 Page Specifications

#### 8.2.1 Landing Page (`/`)

- Hero section with product name, tagline, and primary CTA ("Scan a PDF").
- Three feature highlight cards: Privacy, Speed, Accuracy.
- How It Works section (3-step visual: Upload → Analyze → Report).
- "Scans happen entirely in your browser. Your files never leave your device." trust badge.
- Footer with links.

#### 8.2.2 Upload Page (`/scan`)

**Layout:**
- Large drop zone (drag-and-drop).
- "Browse files" button as fallback.
- File constraints displayed: "Max 50 MB · Max 200 pages · PDF only".
- After file selection: file name, size, and page count displayed.

**Analysis Profile Selector:**
```
┌─────────────────────────────────────────────────────────────────┐
│  Choose scan depth:                                             │
│                                                                 │
│  ┌─────────────┐  ┌──────────────────┐  ┌─────────────────┐   │
│  │ ⚡ Quick     │  │ 🔍 Standard      │  │ 🔬 Deep         │   │
│  │              │  │   (Recommended)   │  │                 │   │
│  │ Structure &  │  │ + Text & image   │  │ + AI analysis   │   │
│  │ metadata     │  │   verification   │  │ + full forensics│   │
│  │ only         │  │                  │  │                 │   │
│  │ ~2–5 sec     │  │ ~10–30 sec       │  │ ~30–90 sec      │   │
│  └─────────────┘  └──────────────────┘  └─────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

- **Large Document Warning** — If the PDF has > 30 pages, show an info banner after validation:
  ```
  ℹ This document has 150 pages.
  Only a sample of pages will be analyzed for image and text checks.
  Structural checks (metadata, fonts, revisions) will cover all pages.
  ```
  This sets expectations before the user clicks "Start Analysis".
- "Start Analysis" button enabled after file validation passes.
- On click: Stage 0 (capability detection) runs, then navigates to Processing Screen.

**Validation rules:**
| Rule | Check | Error Message |
|---|---|---|
| File type | MIME type `application/pdf` or `.pdf` extension | "Please select a PDF file." |
| Magic bytes | First 5 bytes = `%PDF-` | "This file does not appear to be a valid PDF." |
| File size | ≤ 50 MB | "File exceeds the 50 MB limit." |
| Decompression ratio | Decompressed size ≤ 200 MB; raw/compressed ratio ≤ 100:1 | "This file appears to be malformed (compression bomb detected)." |
| Page count | ≤ 200 (checked after pdf.js load) | "Document exceeds the 200-page limit." |

#### 8.2.3 Processing Screen (`/scan/processing`)

**Components:**
1. **Overall Progress Bar** — 0–100% with percentage label.
2. **Step Pipeline Tracker** — Horizontal (desktop) or vertical (mobile) pipeline showing active stages. Each stage shows: icon, user-friendly name (e.g., "Text Verification" not "OCR"), status (pending/running/complete/error/skipped).
3. **Cancel Scan Button** — Always visible during analysis. Red outline button: "Cancel Scan".
   - **On click:** Confirmation dialog ("Cancel analysis? Progress will be lost.").
   - **On confirm:** Calls `store.cancelAnalysis()` (sets `status: 'cancelled'`), then calls `taskQueue.cancelAll()`, terminates all active workers via `worker.terminate()`, clears the analysis store, navigates back to Upload Page (`/scan`).
   - **Behavior:** Immediate — does not wait for workers to finish gracefully.
   - **Race condition guard:** Setting `status: 'cancelled'` in the store **before** terminating workers ensures that any in-flight `postMessage` results arriving after cancellation are ignored by the store's event handler (which checks `if (status === 'cancelled') return`).
4. **Live Activity Log** — Scrolling log of events with timestamps. Auto-scrolls to latest entry. Color-coded by level (info=gray, warn=amber, detail=blue).
5. **Scan Timeline** — Chronological list of completed steps with elapsed time:
   ```
   00:00  Reading PDF                    ✓
   00:01  Checking document structure    ✓
   00:02  Analyzing document info        ✓
   00:02  Checking edit history          ✓
   00:03  Running text verification      ⏳ (in progress)
   ```
6. **Page Progress** — "Page 3 of 12" indicator for page-level operations.
7. **Estimated Time Remaining** — Computed from elapsed time and percent complete.

**Behavior:**
- User cannot navigate away without confirmation ("Analysis in progress. Leave?").
- If an error occurs in a non-critical module, analysis continues with a warning badge on that step ("⚠ Skipped — see report for details").
- If a critical error occurs (e.g., PDF cannot be parsed), analysis halts with an error message and a "Try Another File" button.
- If device tier is "low", a subtle banner appears: "Running in low-power mode for your device."
- **Reduced Analysis Mode Banner** — Displayed when `deviceTier === 'low'` OR `modulesSkipped > 2`:
  ```
  ⚠ Running in Reduced Analysis Mode
  Some advanced checks were skipped due to device limitations.
  Results may be less comprehensive.
  ```
  This prevents false trust in partial results. The banner links to the Scan Timeline for details on which modules were skipped and why.

#### 8.2.4 Forensic Report Dashboard (`/scan/report`)

**Layout (top to bottom):**

1. **Tamper Score Gauge** — Animated circular gauge, 0–100. Color matches interpretation band. Label shows interpretation text in plain language.
   ```
   ┌────────────────────────────────────┐
   │         Tamper Score: 68           │
   │        ┌─────────────┐            │
   │        │  ◕ GAUGE ◕  │            │
   │        └─────────────┘            │
   │         Suspicious                 │
   │    Confidence: High                │
   │    Evidence Strength: Moderate     │
   └────────────────────────────────────┘
   ```

2. **Score Explanation Panel** — "Why this score?" section:
   ```
   Why this score?
   • Possible text change detected on page 2
   • Image compression differences detected
   • Inconsistent fonts detected

   8 of 10 checks ran successfully.
   ```

3. **Analysis Disclaimer** — Displayed directly below the score explanation panel, in a muted/info-style box:
   ```
   ⓘ Disclaimer
   This analysis provides automated indicators of possible tampering.
   It is not a definitive authenticity certification.
   Manual expert review may still be required.
   ```
   This disclaimer also appears in all exported PDF and JSON reports.

4. **Key Findings Panel** — Top 5 findings sorted by severity. Each finding shows the user-friendly explanation by default:
   ```
   ┌────────────────────────────────────────────────────────┐
   │ 🔴 CRITICAL  Possible text modification detected       │
   │              Page 2                                    │
   │                                                        │
   │ Some text on this page may have been changed           │
   │ after the document was created.                        │
   │                                                        │
   │ Confidence: High                                       │
   │                                                        │
   │ [View technical details ▾]                             │
   │   OCR mismatch between rendered text and embedded      │
   │   text layer. Similarity score: 0.82.                  │
   │   Detected difference near region (x=210, y=540).      │
   └────────────────────────────────────────────────────────┘
   ```

5. **Document Information** — Table: filename, size, page count, creator, producer, creation date, modification date, document fingerprint (SHA-256).

6. **Module Results Grid** — Card for each module showing: user-friendly module name, module score (0–100), finding count, status (✓ / ⚠ skipped / ✗ failed). Clickable → navigates to Module Detail Page.

7. **Suspicious Region Viewer** — PDF page viewer with toggleable overlay layers:
   - ELA heatmap
   - Noise inconsistency map
   - OCR mismatch highlights (text regions with colored bounding boxes)
   - Layout anomaly markers
   - Click any highlighted region → tooltip with dual-explanation finding details.

8. **Scan Timeline** — "When did each check run?" collapsible section showing the chronological step log (same format as processing screen, but final).

9. **Export Actions** — "Download PDF Report" and "Download JSON" buttons.

#### 8.2.5 Module Detail Page (`/scan/report/:moduleId`)

- User-friendly module name and plain-language description.
- Module score gauge with confidence.
- **User view (default):** Findings displayed with user-friendly explanations.
- **Technical view (toggle):** Full technical details, raw data table (collapsible).
- Relevant overlays shown on the PDF viewer (filtered to this module).

#### 8.2.6 Download Report Page (`/scan/report/download`)

- Preview of the generated report.
- Format selection: PDF or JSON.
- **Report includes both** user-friendly and technical explanations (clearly labeled sections).
- "Download" button.
- The PDF report is generated client-side using a library like jsPDF or html2canvas + jsPDF.

---

## 9. Real-Time Progress System

### 9.1 Event Bus Architecture

```typescript
type ProgressEventType =
  | 'ANALYSIS_STARTED'
  | 'CAPABILITY_DETECTION_COMPLETE'
  | 'STEP_STARTED'
  | 'STEP_PROGRESS'
  | 'STEP_COMPLETED'
  | 'STEP_SKIPPED'
  | 'STEP_ERROR'
  | 'PAGE_PROGRESS'
  | 'LOG'
  | 'TIMELINE_ENTRY'
  | 'ANALYSIS_CANCELLED'
  | 'ANALYSIS_TIMEOUT'
  | 'ANALYSIS_COMPLETED'
  | 'ANALYSIS_ERROR';

interface ProgressEvent {
  type: ProgressEventType;
  timestamp: number;
  data: {
    step?: number;
    stepName?: string;            // User-friendly label (e.g., "Text Verification")
    moduleId?: ModuleId;
    progress?: number;            // 0–100
    page?: number;
    totalPages?: number;
    message?: string;
    level?: 'info' | 'warn' | 'detail';
    error?: string;
    capabilities?: DeviceCapabilities;  // For CAPABILITY_DETECTION_COMPLETE
    elapsed?: string;                   // For TIMELINE_ENTRY (e.g., "00:03")
  };
}
```

### 9.2 Event Flow

```
Detection Module (Worker)
    │
    ├── postMessage({ type: 'STEP_PROGRESS', progress: 45 })
    │
    ▼
Worker Coordinator (Main Thread)
    │
    ├── Translates worker messages to ProgressEvents
    ├── Emits TIMELINE_ENTRY for each step start/complete/fail/skip
    │
    ▼
EventBus
    │
    ├── Subscriber: AnalysisStore (Zustand) → updates global state
    ├── Subscriber: ActivityLog component → appends log entry
    ├── Subscriber: ScanTimeline component → appends timeline row
    └── Subscriber: TimeEstimator → recalculates ETA
```

### 9.3 Scan Timeline

The scan timeline is a chronological record of every step, designed to be maximally transparent:

```typescript
interface TimelineEntry {
  timestamp: number;
  elapsed: string;          // Time since analysis start: "00:03"
  label: string;            // User-friendly step name
  moduleId?: ModuleId;
  status: 'started' | 'completed' | 'failed' | 'skipped';
  durationMs?: number;      // Populated on completion
}
```

**UI Rendering (Processing Screen + Report Dashboard):**
```
Scan Timeline

00:00  Reading PDF                           ✓  (< 1s)
00:01  Checking document structure           ✓  (1.2s)
00:02  Checking document info                ✓  (0.3s)
00:02  Checking edit history                 ✓  (0.4s)
00:02  Checking font consistency             ✓  (0.2s)
00:03  Checking content types                ✓  (0.1s)
00:03  Rendering pages                       ✓  (3.1s)
00:06  Running text verification             ✓  (8.4s)
00:06  Running image analysis                ✓  (6.2s)
00:07  Checking text positions               ✓  (1.1s)
00:08  Checking number consistency           ✓  (0.8s)
00:09  Checking layout                       ✓  (0.5s)
00:14  AI analysis                           ⚠ skipped (WebGL unavailable)
00:14  Calculating results                   ✓  (0.1s)
                                Total: 14.4s
```

### 9.4 Worker Communication Protocol

Workers communicate with the main thread via structured `postMessage` calls:

```typescript
// Worker → Main Thread
interface WorkerMessage {
  type: 'progress' | 'result' | 'error' | 'log';
  moduleId: ModuleId;
  payload: {
    progress?: number;
    result?: ModuleResult;
    error?: string;
    log?: { level: string; message: string };
  };
}

// Main Thread → Worker
interface WorkerCommand {
  type: 'start' | 'cancel';  // 'cancel' sent when user clicks Cancel Scan
  moduleId: ModuleId;
  input: unknown;  // Module-specific input data (transferable objects preferred)
}

// On cancel: TaskQueueScheduler.cancelAll() is called, which sends 'cancel' to all
// active workers and then calls worker.terminate() for immediate cleanup.
```

### 9.5 Time Estimation

```
estimatedRemainingMs = (elapsedMs / progressPercent) × (100 - progressPercent)
```

Smoothed with an exponential moving average to avoid jitter. Only displayed after 10% progress to avoid wildly inaccurate early estimates.

---

## 10. Performance Strategy

### 10.1 Web Worker Architecture

| Worker Pool | Responsibilities | Count |
|---|---|---|
| **PDF Worker** | pdf.js document loading, structure parsing, text extraction | 1 (pdf.js manages its own worker) |
| **OCR Worker** | Tesseract.js recognition | 1 (Tesseract manages its own worker internally) |
| **Image Analysis Worker** | OpenCV.js operations: ELA, clone detection, noise analysis | 1–2 (pool based on device tier) |
| **ML Worker** | TensorFlow.js inference | 1 |

Total worker count is bounded by device tier (see §10.3).

### 10.2 Task Queue Scheduler

Instead of fixed worker dispatch, a priority task queue manages all analysis work:

```typescript
interface TaskQueueScheduler {
  enqueue(task: AnalysisTask): void;
  cancel(taskId: string): void;
  cancelAll(): void;
  pause(): void;
  resume(): void;
  getQueueStatus(): QueueStatus;
}

interface AnalysisTask {
  id: string;
  moduleId: ModuleId;
  priority: 'high' | 'normal' | 'low';
  workerType: 'pdf' | 'ocr' | 'image' | 'ml';
  input: unknown;
  onProgress: (pct: number) => void;
  onComplete: (result: ModuleResult) => void;
  onError: (err: Error) => void;
}
```

**Benefits:**
- **Pause/Resume:** User can pause analysis (e.g., on a video call) and resume later.
- **Cancel:** User can cancel and start a new file without waiting.
- **Priority:** Structural modules (metadata, revision, fonts) run at high priority; ML at low priority.
- **Reorder:** If a module fails, dependent tasks are automatically de-queued.

### 10.3 Device Heat Protection

Running OCR + OpenCV + TensorFlow simultaneously on laptops causes CPU 100%, fan noise, and thermal throttling. The system actively mitigates this:

**Throttle Rules:**

| Device Tier | Max Concurrent Workers | Inter-Task Delay | Notes |
|---|---|---|---|
| High (≥8 cores) | `min(4, cores)` | 0 ms | Full speed |
| Medium (4–7 cores) | `min(3, cores - 1)` | 50 ms | Leave 1 core for UI |
| Low (< 4 cores) | `min(2, cores / 2)` | 100 ms | Significant throttling |

**Large Document Throttling:** For documents > 30 pages, worker concurrency is further reduced by 1 to prevent sustained thermal load.

**Implementation:** The Task Queue Scheduler enforces concurrency limits and inserts `setTimeout` delays between task dispatches on lower tiers.

### 10.4 Smart Page Sampling

For large PDFs (> 30 pages), not every page needs full analysis. Smart sampling selects a representative subset:

**Sampling Strategy:**

| Document Size | Pages Sampled | Selection Method |
|---|---|---|
| 1–30 pages | All pages | No sampling |
| 31–80 pages | ~20 pages | First 3 + last 2 + evenly spaced middle + 3 random |
| 81–200 pages | ~15 pages | First 3 + last 2 + evenly spaced middle + 5 random |

**Always sampled:** First 3 pages (cover, title, first content) and last 2 pages (signature pages, appendices). These are the most commonly tampered pages.

**Randomization:** Random pages are selected using a deterministic seed (file hash), so re-scanning the same file produces the same sample.

**Note:** Structural modules (metadata, revision, fonts, vector/raster) always analyze ALL pages because they work from the PDF structure, not rendered images. Sampling only affects render-dependent modules (OCR, image forensics, ML).

The report clearly states: "12 of 100 pages were analyzed. Structural checks covered all pages."

### 10.5 Adaptive Render DPI

Instead of a fixed 150 DPI for all pages, DPI adapts based on page content and device capabilities:

| Condition | DPI | Rationale |
|---|---|---|
| Text-heavy page, high-tier device | 150 | Full quality for OCR accuracy |
| Text-heavy page, low-tier device | 120 | Reduced memory, still acceptable OCR |
| Image-heavy page | 150 | Needed for ELA/noise accuracy |
| Small pages (< A5) | 180 | Higher DPI needed for legible OCR |
| Device RAM < 4 GB | 100 | Prevents memory exhaustion |

**Detection:** Page type (text-heavy vs. image-heavy) is determined during Stage 6/7 by checking the vector/raster ratio from the operator list.

### 10.6 Parallel Execution Strategy

```
Sequential Dependencies:
  Stage 0 → Read File → Parse PDF → [Metadata|Revision|Fonts|VecRast|TextLayer] (parallel)
                                  → Render Pages → [OCR|Image|BBox|Digit|Layout|ML] (parallel)
                                  → Compute Score

Timeline (illustrative, 10-page Standard scan):
  ──────────────────────────────────────────────────────────────────────────▶ time
  [Cap] [Read] [Parse] [Meta|Rev|Font|VR|TL]  [Render P1..P10] [OCR|Img|BBox|Digit|Layout] [Score]
                        ├── parallel ────────┤                  ├───── parallel ─────────────┤
```

### 10.7 Memory Management

| Resource | Strategy |
|---|---|
| PDF ArrayBuffer | Held in memory for raw byte scanning; released after Stage 4 (revision detection). |
| Page ImageData | Rendered one page at a time. After analysis, only overlay data is retained; raw pixels are released. |
| OCR models — English only (~15 MB) | Loaded once, cached in IndexedDB for future sessions. Tesseract `lang: 'eng'` only in v1. |
| OpenCV WASM (~8 MB) | Loaded once, cached via Service Worker. |
| ML model (~5 MB) | Loaded lazily, cached in IndexedDB. |

### 10.8 Progressive Page Processing

Pages are not all rendered at once. Instead:

```
for page in selectedPages:         // Smart sampling applied
  render(page, adaptiveDPI)        // Adaptive DPI applied
  → imageData
  analyze(imageData)               // OCR + Image Forensics in parallel for this page
  release(imageData)               // Free memory
  emit(PAGE_PROGRESS)
  if (heatProtection) await delay  // Inter-task delay on low-tier devices
```

This keeps peak memory proportional to a single page, not the entire document.

### 10.9 Memory Watchdog

On Chrome, the `performance.memory` API is available. The pipeline checks heap usage between page iterations:

```typescript
function checkMemoryPressure(): boolean {
  const mem = (performance as any).memory;
  if (!mem) return false; // API not available (Firefox, Safari) — skip check
  return mem.usedJSHeapSize > 800 * 1024 * 1024; // 800 MB threshold
}

// Inside progressive page loop:
if (checkMemoryPressure()) {
  this.emit('ANALYSIS_ERROR', { message: 'Memory limit reached — returning partial results' });
  break; // Exit page loop, proceed to scoring with completed modules
}
```

This prevents browser tab crashes on memory-constrained devices. On non-Chrome browsers where the API is unavailable, the guard is a no-op — the existing page-level memory release strategy (§10.8) provides sufficient protection.

### 10.10 Lazy Loading

| Resource | When Loaded |
|---|---|
| pdf.js | Eagerly (required for all analysis) |
| Tesseract.js | When OCR module starts |
| OpenCV.js | When Image Forensics module starts |
| TensorFlow.js | When ML module starts (Deep Scan only) |
| jsPDF | When user clicks "Download PDF Report" |

Vite dynamic imports (`import()`) are used for all lazy-loaded libraries. This keeps the initial bundle small and reduces time-to-interactive.

---

## 11. Browser Compute Strategy

### 11.1 Resource Limits

| Limit | Value | Enforcement |
|---|---|---|
| Max file size | 50 MB | Checked before reading into memory |
| Max decompressed size | 200 MB | Checked after reading; rejects compression bombs |
| Max page count | 200 pages | Checked after pdf.js document load |
| Max worker count | Determined by device tier (see §10.3) | Task Queue Scheduler enforces pool size |
| Page render DPI | Adaptive: 100–180 (see §10.5) | Based on page type and device tier |
| Max single page dimension | 4096 px | Canvas size limit to avoid browser crashes |
| Analysis timeout | 5 minutes total | Pipeline calls `checkTimeout()` between stages; aborts with partial results after timeout. Score computed from completed modules only. |
| Per-module timeout | 60 seconds | Individual module aborted; status = 'failed' |
| Memory watchdog | 800 MB JS heap | Chrome only (`performance.memory`). If `usedJSHeapSize > 800 MB`, abort analysis with partial results. On other browsers, this guard is a no-op (API unavailable). |

### 11.2 Feature Detection and Fallbacks (Stage 0)

| Feature | Detection | Fallback |
|---|---|---|
| WebGL (for TF.js) | Canvas `getContext('webgl')` | Try WebGL backend → catch → try WASM backend → catch → skip ML module (see §6.11 fallback chain) |
| WASM | `typeof WebAssembly !== 'undefined'` | Skip OpenCV-dependent modules; basic ELA via Canvas API |
| OffscreenCanvas | `typeof OffscreenCanvas !== 'undefined'` | Use main-thread Canvas |
| SharedArrayBuffer | `typeof SharedArrayBuffer !== 'undefined'` | Copy buffers via postMessage (slower) |
| Device Memory | `navigator.deviceMemory` | Assume 4 GB if unavailable (Chrome-only API) |
| Hardware Concurrency | `navigator.hardwareConcurrency` | Assume 2 if unavailable |
| Service Worker | `'serviceWorker' in navigator` | No caching; libraries loaded fresh each session |
| IndexedDB | `'indexedDB' in window` | No model caching; redownload each session |

### 11.3 Model and Library Caching

```
┌────────────────────────────────────────────────┐
│              Caching Hierarchy                  │
│                                                │
│  1. Service Worker Cache                       │
│     ├── Static assets (HTML, JS, CSS)          │
│     ├── OpenCV WASM binary                     │
│     └── Tesseract worker script                │
│                                                │
│  2. IndexedDB                                  │
│     ├── Tesseract OCR trained data (~15 MB)    │
│     ├── TensorFlow.js model weights (~5 MB)    │
│     ├── Scan result cache (keyed by file hash) │
│     └── Version metadata (for cache busting)   │
│                                                │
│  3. Browser HTTP Cache                         │
│     └── pdf.js worker script                   │
└────────────────────────────────────────────────┘
```

**Cache versioning:** Each cached resource is stored with a version key. On app update, the Service Worker compares versions and re-fetches stale resources.

### 11.4 Scan Result Caching

When a scan completes, the full `AnalysisReport` (score, findings, module results) is stored in IndexedDB keyed by the file's SHA-256 hash (§5.3, Stage 1.5).

**On file upload**, after Stage 1.5 computes the hash:
1. Check IndexedDB for an existing result with the same hash.
2. If found, show a prompt on the Upload Page:
   ```
   ℹ This document was previously scanned.
   Score: 68 (Suspicious) · Scanned: 2 hours ago

   [View Previous Result]   [Scan Again]
   ```
3. "View Previous Result" loads the cached report instantly (skips analysis).
4. "Scan Again" runs a fresh analysis and overwrites the cached entry.

**Cache limits:**
- Maximum 20 cached results (LRU eviction).
- Each entry stores: `fileHash`, `scanId`, `timestamp`, `profile`, `tamperScore`, `findings`, `moduleResults`.
- No document content or images are cached — only the analysis output.

---

## 12. Security Considerations

### 12.1 Threat Model

| Threat | Vector | Mitigation |
|---|---|---|
| **Malicious PDF execution** | PDFs can contain JavaScript, launch actions, form submissions | pdf.js does not execute PDF JavaScript. Explicitly disable: `disableAutoFetch`, `disableStream` where needed. Render only; never execute embedded actions. |
| **Embedded file extraction** | PDFs can contain embedded files and attachments that could be malicious | Disable embedded file extraction in pdf.js configuration. Do not parse, render, or expose embedded attachments. |
| **Zip bomb / compression bomb** | Maliciously crafted PDF with extreme compression ratios | Validate decompressed content size ≤ 200 MB. Monitor memory during parsing; abort if growth exceeds threshold. |
| **XSS via PDF content** | PDF text or metadata containing `<script>` tags rendered into DOM | All text content is rendered via React (auto-escaped). Never use `dangerouslySetInnerHTML` with PDF-derived content. Sanitize metadata strings before display. |
| **File type spoofing** | Non-PDF file with `.pdf` extension | Validate magic bytes (`%PDF-`), not just MIME type or extension. |
| **Memory exhaustion** | Maliciously crafted PDF with extreme page sizes or counts | Enforce page count (200), page dimension (4096px), file size (50 MB), and decompressed size (200 MB) limits. |
| **Worker thread hijacking** | Crafted input causing infinite loops in workers | Per-module timeout (60 sec). Analysis timeout (5 min). Workers can be terminated via `worker.terminate()`. |
| **Supply chain** | Compromised npm packages | Lock dependencies (`package-lock.json`). Use `npm audit`. Pin major versions. Review updates. |
| **Data exfiltration** | Document data sent to external servers | No network requests are made after initial page load (enforced by CSP). All analysis is local. |

### 12.2 Content Security Policy

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'wasm-unsafe-eval';
  worker-src 'self' blob:;
  style-src 'self' 'unsafe-inline';
  img-src 'self' blob: data:;
  connect-src 'self';
  font-src 'self';
  object-src 'none';
  base-uri 'self';
  form-action 'none';
```

Key points:
- `wasm-unsafe-eval` required for OpenCV.js and TensorFlow.js WASM execution.
- `blob:` in `worker-src` required for dynamically created workers.
- `connect-src 'self'` prevents any external data exfiltration.
- `object-src 'none'` prevents PDF plugin embedding.
- `form-action 'none'` prevents form-based exfiltration.

### 12.3 Input Validation

All user-provided data (the PDF file) is validated at multiple levels:

1. **File selection:** MIME type and extension check.
2. **Before reading:** File size limit check (≤ 50 MB).
3. **After reading:** Magic byte validation (`%PDF-` header).
4. **Decompression check:** Ensure decompressed content ≤ 200 MB (zip bomb protection).
5. **After parsing:** Page count and dimension validation.
6. **During rendering:** Canvas dimension limits enforced (4096 px max).
7. **Embedded content:** Embedded files and attachments are ignored and never extracted.

### 12.4 PDF.js Security Configuration

```typescript
const pdfDocument = await getDocument({
  data: arrayBuffer,
  disableAutoFetch: true,          // Don't fetch external resources
  disableStream: true,             // Don't stream (all data is local)
  isEvalSupported: false,          // Disable eval() in PDF forms
  disableFontFace: false,          // Allow font rendering (needed for analysis)
  // Never enable: enableXfa, enableScripting
}).promise;
```

### 12.5 PDF Rendering Sandbox

All PDF rendering is isolated inside dedicated Web Workers via pdf.js. The PDF document is **never** injected into the DOM via `<embed>`, `<iframe>`, or `<object>` tags.

**Guarantees:**
- No browser PDF viewer plugin is ever invoked — prevents plugin-level code execution.
- PDF content is rendered to `<canvas>` elements only (pixel output, not DOM structure).
- Text content is extracted via pdf.js API (`getTextContent()`) and rendered through React's auto-escaped JSX — never via `innerHTML`.
- The CSP directive `object-src 'none'` enforces this at the browser level.

This is an explicit architectural decision: the application is a **PDF analyzer**, not a PDF viewer. The PDF is treated as untrusted data throughout.

### 12.6 No Server-Side Attack Surface

Since the app is statically hosted with zero server-side logic:
- No SQL injection, command injection, or SSRF vectors.
- No authentication or session management to compromise.
- No API endpoints to abuse.
- The only "server" is a CDN serving static files.

---

## 13. Project Structure

```
tamperscan/
├── public/
│   ├── models/                    # ML model files (TF.js format)
│   │   └── tamper-detector/
│   │       ├── model.json
│   │       └── weights.bin
│   ├── workers/
│   │   └── tesseract/             # Tesseract worker assets
│   └── favicon.svg
│
├── src/
│   ├── main.tsx                   # App entry point
│   ├── App.tsx                    # Root component with routing
│   ├── vite-env.d.ts
│   │
│   ├── components/                # Shared UI components
│   │   ├── ui/                    # Primitives (Button, Card, Badge, etc.)
│   │   ├── layout/                # Header, Footer, Layout shell
│   │   ├── ProgressBar.tsx
│   │   ├── TamperGauge.tsx        # Animated 0–100 gauge with color bands
│   │   ├── ConfidenceIndicator.tsx # Confidence + Evidence Strength display
│   │   ├── ScoreExplanation.tsx   # "Why this score?" panel
│   │   ├── StepTracker.tsx
│   │   ├── ScanTimeline.tsx       # Chronological step log
│   │   ├── ActivityLog.tsx
│   │   ├── ProfileSelector.tsx    # Quick / Standard / Deep picker
│   │   ├── FindingCard.tsx        # Dual-explanation finding card
│   │   ├── TechnicalDetail.tsx    # Expandable technical explanation
│   │   └── PDFViewer/
│   │       ├── PDFViewer.tsx
│   │       ├── PageCanvas.tsx
│   │       ├── OverlayLayer.tsx
│   │       └── RegionTooltip.tsx  # Dual-explanation tooltip
│   │
│   ├── pages/                     # Route-level page components
│   │   ├── LandingPage.tsx
│   │   ├── UploadPage.tsx
│   │   ├── ProcessingPage.tsx
│   │   ├── ReportDashboard.tsx
│   │   ├── ModuleDetailPage.tsx
│   │   └── DownloadReportPage.tsx
│   │
│   ├── analysis/                  # Core analysis engine
│   │   ├── pipeline.ts            # AnalysisPipeline orchestrator
│   │   ├── module-registry.ts     # Plugin-based module registration
│   │   ├── capability-detector.ts # Stage 0: device capability probing
│   │   ├── task-queue.ts          # Task queue scheduler (pause/cancel/reorder)
│   │   ├── worker-coordinator.ts  # Manages worker lifecycle + heat protection
│   │   ├── page-sampler.ts        # Smart page sampling logic
│   │   ├── event-bus.ts           # Pub/sub for progress events
│   │   ├── file-hash.ts           # SHA-256 fingerprint computation
│   │   ├── types.ts               # Shared analysis types (Finding, ModuleResult, etc.)
│   │   ├── profiles.ts            # Analysis profile definitions
│   │   │
│   │   ├── modules/               # Detection modules (self-registering plugins)
│   │   │   ├── metadata.ts
│   │   │   ├── revision.ts
│   │   │   ├── fonts.ts
│   │   │   ├── text-layer.ts
│   │   │   ├── vector-raster.ts       # NEW
│   │   │   ├── ocr-comparison.ts
│   │   │   ├── image-forensics.ts
│   │   │   ├── clone-detection.ts
│   │   │   ├── noise-analysis.ts
│   │   │   ├── bbox-consistency.ts    # NEW
│   │   │   ├── digit-anomaly.ts       # NEW
│   │   │   ├── layout-consistency.ts
│   │   │   └── ml-detection.ts
│   │   │
│   │   ├── scoring/               # Tamper score engine
│   │   │   ├── aggregator.ts      # Signal collection + weight redistribution
│   │   │   ├── interpreter.ts     # Score bands + confidence calculation
│   │   │   └── explainer.ts       # Dual-explanation generation
│   │   │
│   │   └── workers/               # Web Worker scripts
│   │       ├── pdf.worker.ts
│   │       ├── ocr.worker.ts
│   │       ├── image.worker.ts
│   │       └── ml.worker.ts
│   │
│   ├── lib/                       # Utility libraries
│   │   ├── pdf-utils.ts           # pdf.js helpers
│   │   ├── image-utils.ts         # Canvas / ImageData helpers
│   │   ├── cache.ts               # IndexedDB caching
│   │   ├── file-validation.ts     # Input validation (including zip bomb check)
│   │   ├── report-generator.ts    # PDF/JSON report generation (dual-explanation)
│   │   ├── analytics.ts           # Privacy-safe anonymous analytics (opt-in)
│   │   └── module-labels.ts       # Technical ID → user-friendly label mapping
│   │
│   ├── stores/                    # Zustand stores
│   │   └── analysis-store.ts
│   │
│   ├── hooks/                     # Custom React hooks
│   │   ├── useAnalysis.ts
│   │   ├── useProgress.ts
│   │   ├── useFileUpload.ts
│   │   └── useCapabilities.ts     # Device capability detection hook
│   │
│   └── styles/                    # Global styles
│       └── index.css              # Tailwind imports
│
├── index.html
├── vite.config.ts
├── tsconfig.json
├── tsconfig.node.json
├── tailwind.config.ts
├── postcss.config.js
├── package.json
├── .eslintrc.cjs
├── .prettierrc
├── .gitignore
└── PROJECT_ARCHITECTURE_PLAN.md
```

---

## 14. Development Roadmap

### Phase 1 — Core UI, Upload Flow, and Capability Detection
**Scope:** Project scaffolding, routing, landing page, upload page with file validation, profile selector, Stage 0 capability detection.

**Deliverables:**
- Vite + React + TypeScript project initialized
- Tailwind CSS configured
- React Router with all route stubs
- Landing page (static content with trust badge)
- Upload page with drag-and-drop zone
- Analysis Profile selector (Quick / Standard / Deep)
- File validation (type, size, magic bytes, zip bomb check)
- Capability Detector (Stage 0) — probes WebGL, WASM, cores, RAM
- Device tier classification (low / medium / high)
- Zustand store scaffolded with profile and capabilities state
- CI pipeline (lint, type-check, unit tests)

**Exit Criteria:** User can select a PDF, choose a profile, see validation errors for invalid files, and click "Start Analysis" (which runs capability detection and navigates to a placeholder processing page).

---

### Phase 2 — PDF Parsing, Metadata, and Structural Detection
**Scope:** pdf.js integration, structure parsing, metadata module, revision module, font module, vector/raster module, text layer module. Plugin-based module registry.

**Deliverables:**
- pdf.js integrated with security configuration (disableAutoFetch, disableStream, isEvalSupported=false, embedded file extraction disabled)
- PDF structure parsed (page count, dimensions)
- Plugin-based Module Registry (`registerModule()`) implemented
- Event bus implemented
- Metadata Analysis Module implemented and tested (with dual explanations)
- Revision Detection Module implemented and tested (with dual explanations)
- Font Anomaly Module implemented and tested (with dual explanations)
- Vector/Raster Detection Module implemented and tested
- Text Layer Detection Module implemented
- Basic processing page showing step progress with Scan Timeline
- User-friendly module labels applied throughout UI

**Exit Criteria:** Upload a PDF → Stages 0–7 execute → metadata, revision, font, and vector/raster findings displayed with user-friendly explanations on a minimal results view. Technical detail expandable.

---

### Phase 3 — OCR, Image Analysis, and New Detection Modules
**Scope:** Page rendering with adaptive DPI + smart sampling, Tesseract.js OCR, OpenCV.js image forensics, BBox consistency, digit anomaly detection, layout consistency, ML inference stub.

**Deliverables:**
- Page rendering pipeline with adaptive DPI (100–180 based on content type and device tier)
- Smart page sampling for documents > 30 pages
- Tesseract.js integration with worker
- OCR Comparison Module implemented (with dual explanations)
- OpenCV.js integration with worker
- ELA sub-module implemented
- Clone Detection sub-module implemented (Deep Scan only)
- Noise Consistency sub-module implemented (Deep Scan only)
- BBox Consistency Module implemented (with dual explanations) — NEW
- Digit Anomaly Detection Module implemented (with dual explanations) — NEW
- Layout Consistency Module implemented (with dual explanations)
- ML Detection Module implemented or stubbed with mock model (Deep Scan only)
- Progressive page processing (render → analyze → release)
- IndexedDB caching for OCR models and OpenCV WASM
- Pipeline Checkpointing (module failure → status='failed', weight redistributed)

**Exit Criteria:** Full pipeline runs end-to-end for all 3 profiles. All enabled modules produce results with dual-layer findings. Failed modules are checkpointed gracefully. Page-level progress reported. Smart sampling working for large documents.

---

### Phase 4 — Tamper Scoring Engine
**Scope:** Signal aggregation, weighted scoring with checkpoint-aware weight redistribution, confidence/evidence strength calculation, interpretation, dual-explanation score output.

**Deliverables:**
- Signal Aggregator collecting all ModuleResult objects (including failed/skipped)
- Checkpoint-aware weight redistribution implemented
- Weighted scoring formula implemented
- Confidence calculation (High/Medium/Low based on active module percentage)
- Evidence Strength calculation (Strong/Moderate/Weak based on signal agreement)
- Interpretation bands (original / minor edits / suspicious / tampered) with user-friendly descriptions
- Score Explanation Panel data generation ("Why this score?" with primary signals)
- Score breakdown by module
- Unit tests with known-score scenarios (including partial failure cases)

**Exit Criteria:** Given a set of module results (including some failed/skipped), the engine produces a correct tamper score with confidence, evidence strength, interpretation, and user-friendly explanation.

---

### Phase 5 — Forensic Dashboard UI with Dual-Explanation System
**Scope:** Full report dashboard, tamper gauge with confidence, dual-explanation findings, PDF viewer with overlays, scan timeline.

**Deliverables:**
- TamperGauge component (animated, color-coded, with confidence + evidence strength)
- Score Explanation Panel ("Why this score?" with primary signals)
- Confidence Indicator component
- Key Findings panel with FindingCard component:
  - User-friendly explanation shown by default
  - "View technical details" toggle for technical explanation
  - Severity badge, page number, confidence
- Document Information table
- Module Results grid (user-friendly names, clickable cards, status indicators for success/skipped/failed)
- PDF Viewer component with page navigation
- Overlay system: ELA heatmap, noise map, OCR mismatch, layout anomaly, BBox anomaly layers
- Region tooltip with dual-explanation (click highlighted area → user explanation + expandable technical detail)
- Scan Timeline component (chronological step log)
- Module Detail Page with user/technical view toggle
- Responsive layout for all dashboard components

**Exit Criteria:** After analysis completes, user sees a polished, interactive forensic report with user-friendly language by default, expandable technical details, confidence indicators, and all visual overlays functional.

---

### Phase 6 — Performance Optimization and Heat Protection
**Scope:** Task queue scheduler, device heat protection, worker pool tuning, memory optimization, caching, feature detection.

**Deliverables:**
- Task Queue Scheduler with pause/cancel/reorder capabilities
- Device Heat Protection: worker concurrency throttling based on device tier
- Inter-task delays on low-tier devices
- Large document throttling (reduced concurrency for > 30 pages)
- OffscreenCanvas support with fallback
- Memory profiling and leak fixes
- Service Worker for static asset caching
- Library lazy loading verified (bundle analysis)
- Per-module timeout enforcement (60 sec)
- Analysis timeout enforcement (5 min)
- Feature detection with graceful degradation
- Lighthouse performance audit (target: 90+)

**Exit Criteria:** 20-page PDF on Quick Scan completes in < 5 seconds. Standard Scan on a medium-tier device completes without UI jank. Memory usage stays under 500 MB. Subsequent visits load instantly from cache. Low-tier devices see "low-power mode" banner and analysis completes without crashes.

---

### Phase 7 — Report Generation and Analytics
**Scope:** Downloadable PDF and JSON reports with dual-explanation content. Privacy-safe anonymous analytics (opt-in).

**Deliverables:**
- JSON report export (all findings with both user and technical explanations, scores, metadata)
- PDF report generation (jsPDF + html2canvas)
  - Cover page with tamper score + interpretation
  - "Why this score?" summary
  - Findings table (user-friendly explanations with technical detail subsections)
  - Per-module summaries with status indicators
  - ELA/noise overlay screenshots
- Download Report page
- Report filename includes document name and timestamp
- Privacy-safe anonymous analytics (opt-in only):
  - Scan duration, PDF page count, browser type, profile selected, device tier
  - No document data or content
  - Clear opt-in UI with explanation

**Exit Criteria:** User can download a complete, well-formatted forensic report in PDF or JSON format. Report contains both user-friendly and technical explanations. Analytics tracking (when opted in) records anonymous performance metrics.

---

### Phase Summary

| Phase | Name | Key Outcome |
|---|---|---|
| 1 | Core UI, Upload, Capabilities | Project setup, routing, file validation, profile selector, Stage 0 |
| 2 | PDF Parsing & Structural Detection | pdf.js integration, module registry, 5 structural modules |
| 3 | OCR, Image & New Modules | Full detection pipeline (13 modules), smart sampling, adaptive DPI |
| 4 | Tamper Scoring | Checkpoint-aware scoring, confidence/evidence, dual explanations |
| 5 | Forensic Dashboard | Interactive report with dual-explanation UI, overlays, scan timeline |
| 6 | Performance & Heat Protection | Task queue, throttling, caching, memory optimization |
| 7 | Report Generation & Analytics | Downloadable dual-explanation reports, privacy-safe analytics |

---

## 15. Appendix

### 15.1 Glossary

| Term | Definition |
|---|---|
| **ELA** | Error Level Analysis — a technique that detects regions of an image with different compression histories |
| **Incremental update** | A PDF feature where changes are appended to the file without rewriting it, leaving a revision history |
| **Cross-reference table** | A PDF internal structure that maps object numbers to byte offsets |
| **WASM** | WebAssembly — a binary instruction format enabling near-native performance in browsers |
| **OffscreenCanvas** | A browser API allowing canvas rendering in Web Workers |
| **Tamper score** | A 0–100 numeric value representing the probability that a document has been manipulated |
| **BBox** | Bounding box — a rectangular region defined by coordinates that encloses a text element or image |
| **Dual-explanation** | A UX pattern where every finding has both a user-friendly explanation and a technical explanation |
| **Pipeline checkpointing** | A resilience pattern where individual module failures are recorded but do not halt the overall pipeline |
| **Device tier** | A classification (low/medium/high) based on hardware capabilities that determines analysis adaptations |

### 15.2 Reference Documents and Libraries

| Resource | URL |
|---|---|
| pdf.js | https://mozilla.github.io/pdf.js/ |
| Tesseract.js | https://tesseract.projectnaptha.com/ |
| OpenCV.js | https://docs.opencv.org/4.x/d5/d10/tutorial_js_root.html |
| TensorFlow.js | https://www.tensorflow.org/js |
| Vite | https://vitejs.dev/ |
| Zustand | https://zustand-demo.pmnd.rs/ |
| Tailwind CSS | https://tailwindcss.com/ |

### 15.3 Resolved Design Decisions

The following questions were raised during architecture review and have been resolved:

#### Decision 1 — ML Model Training Data
**Status:** Parked for Phase 3 / Deep Scan implementation.  
**Notes:** Evaluate DocTamper and PS-Battles subset. Final dataset selection deferred until ML module development begins. The module is designed to be skipped gracefully if unavailable.

#### Decision 2 — OCR Language Support
**Decision:** English only (`lang: 'eng'`) in v1.  
**Rationale:**
- Tesseract English model: ~15 MB. Multi-language: 100+ MB.
- Primary forgery targets (invoices, salary slips, bank statements, contracts) are predominantly English.
- Multi-language support is reserved as a future feature (§15.4) with a language selector on the Upload Page.

#### Decision 3 — PDF.js Version Pinning
**Decision:** Pin exact version. Example: `"pdfjs-dist": "4.2.67"`.  
**Rationale:**
- pdf.js occasionally introduces breaking API changes between minor versions.
- Worker compatibility and rendering behavior can change unexpectedly.
- Do **not** use `^4.x` or `~4.2.x`. Pin the exact patch version.
- Upgrade only after dedicated testing of the new version against the analysis pipeline.

#### Decision 4 — Accessibility (WCAG)
**Decision:** Target WCAG 2.1 AA compliance.  
**Requirements:**
- **Contrast:** Score gauge colors must pass contrast ratio ≥ 4.5:1.
- **Keyboard navigation:** Full tab navigation for: Upload button, Profile selector, Expand technical details toggle, Module cards, Download buttons.
- **Screen reader labels:** All interactive elements must have descriptive `aria-label` attributes. Example: `aria-label="Tamper score 68. Suspicious document."`
- **Accessible tooltips:** Region tooltips must support focus, keyboard open, and `aria-describedby`.
- **Dedicated review:** Accessibility audit scheduled as part of Phase 5 exit criteria.

#### Decision 5 — Browser Support Matrix
**Decision:** Officially supported browsers:

| Browser | Minimum Version |
|---|---|
| Chrome | 100+ |
| Edge | 100+ |
| Firefox | 100+ |
| Safari | 16+ |

**Rationale:** Older Safari versions (<16) have broken OffscreenCanvas support, poor WASM performance, and unreliable Web Worker messaging. Stage 0 capability detection will warn users on unsupported browsers.

#### Decision 6 — BBox Threshold Tuning
**Decision:** Base threshold = 6–8 px, scaled by render DPI.  
**Formula:** `effectiveThreshold = baseThreshold × (renderDPI / 100)`

| Render DPI | Effective Threshold |
|---|---|
| 100 | 6 px |
| 150 | 9 px |
| 180 | 11 px |

**Additional rule:** Ignore text with `fontSize < 8px` — OCR noise at very small sizes causes false positives.

#### Decision 7 — Digit Anomaly Detection Approach
**Decision:** Heuristic-based detection in v1 — no ML training data needed.  
**Technique:** Statistical outlier detection on digit sequences:
- Measure: inter-digit spacing variance, digit height variance, vertical alignment.
- Compute per-sequence mean and flag deviations.
- **Threshold:** Flag anomaly when any digit's spacing deviates > 1.35× from the sequence mean.
- **Example:** Mean spacing = 8px, sequence = [8, 12, 8] → deviation = 12/8 = 1.5× → flagged.
- This approach catches most salary slip and invoice digit edits without requiring a trained model.

### 15.4 Future Features (Architecture Reserved)

The following features are explicitly out of scope for v1 but the architecture has been designed to accommodate them in future phases:

| Feature | Architecture Reservation | Estimated Complexity |
|---|---|---|
| **Digital Signature Verification** | New module via `registerModule()`. Would verify PKCS#7 / CMS signatures embedded in PDF. Requires a PKCS#7 parsing library (e.g., `pkijs`). | Medium |
| **Document Comparison** | New page (`/compare`) with dual PDF viewer. Diff engine compares two PDFs page-by-page using image diff and text diff. | High |
| **Multi-Language OCR** | Tesseract supports 100+ languages. Add language selector on Upload Page. Cache trained data per language in IndexedDB. | Low |
| **Mobile Camera Scan** | New upload mode using `getUserMedia()` to capture document photos. Run the same analysis pipeline on the captured image converted to a single-page PDF. | Medium |
| **Batch Document Scanning** | Queue multiple PDFs for sequential analysis. Results stored in IndexedDB. Summary dashboard showing all scanned documents. | Medium |
| **API / Embeddable Widget** | Export the analysis engine as a standalone ES module. Third-party apps can embed TamperScan as a widget. | Medium |

### 15.5 Privacy-Safe Analytics Specification

Analytics are **opt-in only** and collect **zero document content**.

**Collected (when opted in):**
- Scan duration (seconds)
- PDF page count
- File size bucket (0–1MB, 1–5MB, 5–20MB, 20–50MB)
- Browser + OS (from user agent)
- Device tier (low/medium/high)
- Profile selected (quick/standard/deep)
- Modules run / skipped / failed counts
- Final tamper score band (not exact value)

**Never collected:**
- File name, file content, file hash
- Metadata content (title, author, etc.)
- Finding details
- Page images or text
- IP address (use privacy-preserving analytics services like Plausible or Umami)

---

*End of document. Version 2.3 incorporates all production hardening, reliability, forensic accuracy, performance, UX, security improvements, and resolved design decisions. This plan is ready for engineering review. Development should not begin until this document is approved.*
