# TamperScan — Implementation Phases

**Derived from:** PROJECT_ARCHITECTURE_PLAN.md v2.3  
**Date:** 2026-03-12  

---

## Overview

The implementation is divided into **7 phases**, each building on the previous. Every phase has specific deliverables, files to create, dependencies, and exit criteria.

```
Phase 1 ──▶ Phase 2 ──▶ Phase 3 ──▶ Phase 4 ──▶ Phase 5 ──▶ Phase 6 ──▶ Phase 7
Scaffold     Parse &     Detection    Scoring      Dashboard    Perf &       Reports &
& Upload     Structure   Pipeline     Engine       UI           Optimization Analytics
```

---

## Phase 1 — Project Scaffold, Upload Flow & Capability Detection

**Goal:** Get the project running with routing, the landing page, upload page with validation, profile selector, and Stage 0 device capability detection.

### 1.1 Tasks

| # | Task | Files | Arch Section |
|---|---|---|---|
| 1.1 | Initialize Vite + React + TypeScript project | `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `index.html` | §3.1 |
| 1.2 | Configure Tailwind CSS + PostCSS | `tailwind.config.ts`, `postcss.config.js`, `src/styles/index.css` | §3.1 |
| 1.3 | Configure ESLint + Prettier | `.eslintrc.cjs`, `.prettierrc` | §3.4 |
| 1.4 | Set up React Router with all route stubs | `src/App.tsx`, `src/main.tsx` | §4.6 |
| 1.5 | Build Layout shell (Header, Footer) | `src/components/layout/Header.tsx`, `Footer.tsx`, `Layout.tsx` | §4.1 |
| 1.6 | Build Landing Page | `src/pages/LandingPage.tsx` | §8.2.1 |
| 1.7 | Build Upload Page — drop zone + file picker | `src/pages/UploadPage.tsx`, `src/hooks/useFileUpload.ts` | §8.2.2 |
| 1.8 | Implement file validation (type, size, magic bytes, zip bomb) | `src/lib/file-validation.ts` | §8.2.2, §12.3 |
| 1.9 | Build Profile Selector component (Quick / Standard / Deep) | `src/components/ProfileSelector.tsx` | §4.5, §8.2.2 |
| 1.10 | Implement Stage 0 Capability Detector | `src/analysis/capability-detector.ts` | §5.2 |
| 1.11 | Scaffold Zustand AnalysisStore (file, profile, capabilities, status) | `src/stores/analysis-store.ts` | §4.4 |
| 1.12 | Create `useCapabilities` hook | `src/hooks/useCapabilities.ts` | §4.4 |
| 1.13 | Wire "Start Analysis" button → run Stage 0 → navigate to `/scan/processing` stub | `src/pages/ProcessingPage.tsx` (stub) | §8.2.2 |
| 1.14 | Set up CI (lint + type-check + unit tests via Vitest) | `.github/workflows/ci.yml`, `vitest.config.ts` | §3.4 |

### 1.2 Dependencies

- None (greenfield)

### 1.3 Key Architecture Sections

- §1 Product Overview
- §3 Technology Stack
- §4.1 Component Architecture (skeleton)
- §4.4 State Management (store scaffold)
- §4.5 Analysis Profiles
- §4.6 Routing
- §5.2 Stage 0 — Capability Detection
- §8.2.1 Landing Page
- §8.2.2 Upload Page
- §12.3 Input Validation

### 1.4 Exit Criteria

- [ ] User can navigate Landing → Upload
- [ ] Drag-and-drop and file picker both work
- [ ] Invalid files show appropriate error messages (wrong type, too large, bad magic bytes)
- [ ] User can select Quick / Standard / Deep profile
- [ ] "Start Analysis" runs capability detection and navigates to processing stub
- [ ] Device tier (low/medium/high) is computed and stored
- [ ] CI pipeline passes (lint, types, tests)

---

## Phase 2 — PDF Parsing & Structural Detection Modules

**Goal:** Integrate pdf.js, build the event bus, module registry, and implement the 5 structural detection modules (metadata, revision, fonts, vector/raster, text layer). Display results on a basic processing + results view.

### 2.1 Tasks

| # | Task | Files | Arch Section |
|---|---|---|---|
| 2.1 | Install and configure pdf.js with security settings | `src/lib/pdf-utils.ts` | §3.2, §12.4, §12.5 |
| 2.2 | Implement Event Bus (pub/sub for progress events) | `src/analysis/event-bus.ts` | §9.1 |
| 2.3 | Implement Plugin-Based Module Registry | `src/analysis/module-registry.ts` | §5.6 |
| 2.4 | Define shared analysis types | `src/analysis/types.ts` | §5.5 |
| 2.5 | Define analysis profile configurations | `src/analysis/profiles.ts` | §4.5 |
| 2.6 | Implement File Fingerprint (SHA-256 hash) | `src/analysis/file-hash.ts` | §5.3 Stage 1.5 |
| 2.7 | Implement Metadata Analysis Module | `src/analysis/modules/metadata.ts` | §6.1 |
| 2.8 | Implement Revision Detection Module | `src/analysis/modules/revision.ts` | §6.2 |
| 2.9 | Implement Font Anomaly Module | `src/analysis/modules/fonts.ts` | §6.3 |
| 2.10 | Implement Vector/Raster Detection Module | `src/analysis/modules/vector-raster.ts` | §6.9 |
| 2.11 | Implement Text Layer Detection Module | `src/analysis/modules/text-layer.ts` | §6.4 |
| 2.12 | Create user-friendly module label mapping | `src/lib/module-labels.ts` | §4.3 |
| 2.13 | Build basic Processing Page (step tracker, activity log, scan timeline) | `src/pages/ProcessingPage.tsx`, `src/components/StepTracker.tsx`, `src/components/ActivityLog.tsx`, `src/components/ScanTimeline.tsx` | §8.2.3 |
| 2.14 | Build basic results view showing module findings with dual explanations | `src/components/FindingCard.tsx`, `src/components/TechnicalDetail.tsx` | §4.2 |
| 2.15 | Wire Stages 0–7 into a basic pipeline executor | `src/analysis/pipeline.ts` (partial) | §5.7 |
| 2.16 | Update AnalysisStore with moduleResults, findings, timeline | `src/stores/analysis-store.ts` | §4.4 |

### 2.2 Dependencies

- Phase 1 complete
- npm: `pdfjs-dist` (pinned exact version per §15.3 Decision 3)

### 2.3 Key Architecture Sections

- §5.1 Pipeline Overview (Stages 1–7)
- §5.3 Stage Definitions (Stages 1–7)
- §5.5 Module Interface Contract
- §5.6 Plugin-Based Module Registry
- §6.1–6.4, §6.9 Module specifications
- §9.1–9.3 Event Bus & Scan Timeline
- §12.4–12.5 pdf.js Security Configuration

### 2.4 Exit Criteria

- [ ] Upload a PDF → Stages 0–7 execute end-to-end
- [ ] Metadata, revision, font, vector/raster, and text layer modules produce results
- [ ] Each finding has both user-friendly and technical explanations
- [ ] Processing page shows step progress and scan timeline
- [ ] Module registry accepts plugins via `registerModule()`
- [ ] Events flow correctly through the event bus
- [ ] File SHA-256 hash is computed and stored
- [ ] pdf.js security configuration enforced (no eval, no auto-fetch, no embedded files)

---

## Phase 3 — OCR, Image Analysis & Advanced Detection Modules

**Goal:** Add page rendering with adaptive DPI, smart page sampling, and implement the remaining 8 detection modules (OCR, image forensics, clone detection, noise analysis, bbox consistency, digit anomaly, layout consistency, ML detection). Complete the full pipeline.

### 3.1 Tasks

| # | Task | Files | Arch Section |
|---|---|---|---|
| 3.1 | Implement adaptive DPI page renderer | `src/analysis/workers/pdf.worker.ts` | §10.5 |
| 3.2 | Implement smart page sampling logic | `src/analysis/page-sampler.ts` | §10.4 |
| 3.3 | Implement progressive page processing (render → analyze → release) | `src/analysis/pipeline.ts` (extend) | §10.8 |
| 3.4 | Integrate Tesseract.js with lazy loading + worker | `src/analysis/workers/ocr.worker.ts` | §3.2, §10.10 |
| 3.5 | Implement OCR Comparison Module | `src/analysis/modules/ocr-comparison.ts` | §6.5 |
| 3.6 | Integrate OpenCV.js with lazy loading + worker | `src/analysis/workers/image.worker.ts` | §3.2, §10.10 |
| 3.7 | Implement Image Forensics Module — ELA sub-module | `src/analysis/modules/image-forensics.ts` | §6.6.1 |
| 3.8 | Implement Clone Detection sub-module (Deep Scan only) | `src/analysis/modules/clone-detection.ts` | §6.6.2 |
| 3.9 | Implement Noise Consistency sub-module (Deep Scan only) | `src/analysis/modules/noise-analysis.ts` | §6.6.3 |
| 3.10 | Implement BBox Consistency Module | `src/analysis/modules/bbox-consistency.ts` | §6.7 |
| 3.11 | Implement Digit Anomaly Detection Module | `src/analysis/modules/digit-anomaly.ts` | §6.8 |
| 3.12 | Implement Layout Consistency Module | `src/analysis/modules/layout-consistency.ts` | §6.10 |
| 3.13 | Implement ML Detection Module (stub or with initial model) | `src/analysis/modules/ml-detection.ts`, `src/analysis/workers/ml.worker.ts` | §6.11 |
| 3.14 | Implement TF.js backend fallback chain (WebGL → WASM → skip) | `src/analysis/modules/ml-detection.ts` | §6.11 |
| 3.15 | Implement IndexedDB caching for OCR models & WASM binaries | `src/lib/cache.ts` | §11.3 |
| 3.16 | Implement pipeline checkpointing (module fail → weight redistribute) | `src/analysis/pipeline.ts` | §5.4 |
| 3.17 | Implement worker communication protocol | `src/analysis/worker-coordinator.ts` | §9.4 |
| 3.18 | Add large document warning on Upload Page (> 30 pages) | `src/pages/UploadPage.tsx` | §8.2.2 |
| 3.19 | Add page-level progress ("Page 3 of 12") to Processing Page | `src/pages/ProcessingPage.tsx` | §8.2.3 |
| 3.20 | Add Cancel Scan button with confirmation dialog | `src/pages/ProcessingPage.tsx` | §8.2.3 |

### 3.2 Dependencies

- Phase 2 complete
- npm: `tesseract.js`, `opencv.js` (or `@siemens/opencv.js`), `@tensorflow/tfjs`
- Public assets: ML model files in `public/models/`

### 3.3 Key Architecture Sections

- §5.1 Pipeline Overview (Stages 8–14)
- §5.3 Stage Definitions (Stages 8–14)
- §5.4 Pipeline Checkpointing
- §6.5–6.11 All remaining module specifications
- §9.4 Worker Communication Protocol
- §10.4 Smart Page Sampling
- §10.5 Adaptive Render DPI
- §10.8 Progressive Page Processing
- §10.10 Lazy Loading
- §11.3 Model and Library Caching
- §15.3 Decisions 6 & 7 (BBox threshold, digit anomaly approach)

### 3.4 Exit Criteria

- [ ] Full pipeline (Stages 0–15) runs end-to-end for all 3 profiles
- [ ] All 13 detection modules produce results with dual-layer findings
- [ ] Failed modules are checkpointed gracefully (status = 'failed', no pipeline crash)
- [ ] Smart sampling works correctly for documents > 30 pages
- [ ] Adaptive DPI selects appropriate resolution based on content + device
- [ ] Page-level progress reported during rendering and per-page analysis
- [ ] Cancel scan works correctly (terminates workers, resets state)
- [ ] OCR models and WASM binaries cached in IndexedDB for reuse

---

## Phase 4 — Tamper Score Engine

**Goal:** Build the scoring engine that aggregates module signals into a final tamper score with confidence, evidence strength, interpretation bands, and dual-explanation output.

### 4.1 Tasks

| # | Task | Files | Arch Section |
|---|---|---|---|
| 4.1 | Implement Signal Aggregator (collect all ModuleResult objects) | `src/analysis/scoring/aggregator.ts` | §7.1 |
| 4.2 | Implement checkpoint-aware weight redistribution | `src/analysis/scoring/aggregator.ts` | §7.4 |
| 4.3 | Implement weighted scoring formula | `src/analysis/scoring/aggregator.ts` | §7.1, §7.2 |
| 4.4 | Implement score smoothing (round to integer 0–100) | `src/analysis/scoring/aggregator.ts` | §7.6 |
| 4.5 | Implement confidence calculation (based on active module %) | `src/analysis/scoring/interpreter.ts` | §7.5 |
| 4.6 | Implement evidence strength calculation (signal agreement) | `src/analysis/scoring/interpreter.ts` | §7.5 |
| 4.7 | Implement interpretation bands (original/minor/suspicious/tampered) | `src/analysis/scoring/interpreter.ts` | §7.7 |
| 4.8 | Implement Score Explanation generator ("Why this score?") | `src/analysis/scoring/explainer.ts` | §7.8 |
| 4.9 | Implement dual-explanation finding generation | `src/analysis/scoring/explainer.ts` | §7.3 |
| 4.10 | Integrate scoring engine into pipeline Stage 15 | `src/analysis/pipeline.ts` | §5.3 Stage 15 |
| 4.11 | Update AnalysisStore with TamperScore type | `src/stores/analysis-store.ts` | §4.4 |
| 4.12 | Write unit tests with known-score scenarios | Tests directory | §7 |
| 4.13 | Test weight redistribution with various failure combinations | Tests directory | §7.4 |

### 4.2 Dependencies

- Phase 3 complete (needs ModuleResult objects to aggregate)

### 4.3 Key Architecture Sections

- §7 Tamper Score Engine (entire section)
- §7.1 Weighted Scoring Formula
- §7.2 Default Weights
- §7.3 Final Score Output (TamperScore interface)
- §7.4 Checkpoint-Aware Weight Redistribution
- §7.5 Confidence and Evidence Strength
- §7.6 Score Smoothing
- §7.7 Interpretation Bands
- §7.8 Score Explanation Panel
- §7.9 Analysis Disclaimer

### 4.4 Exit Criteria

- [ ] Given module results, produces a correct tamper score (0–100)
- [ ] Weight redistribution works correctly when modules fail or are skipped
- [ ] Confidence levels (Low/Medium/High) computed correctly
- [ ] Evidence strength (Weak/Moderate/Strong) computed correctly
- [ ] Interpretation band matches score value
- [ ] "Why this score?" explanation generated with primary signals
- [ ] Unit tests pass for: all modules succeed, some fail, many skipped, edge cases

---

## Phase 5 — Forensic Report Dashboard UI

**Goal:** Build the full interactive dashboard: tamper gauge, dual-explanation findings panel, PDF viewer with overlays, module detail pages, and scan timeline.

### 5.1 Tasks

| # | Task | Files | Arch Section |
|---|---|---|---|
| 5.1 | Build TamperGauge component (animated circular gauge, color-coded) | `src/components/TamperGauge.tsx` | §8.2.4 |
| 5.2 | Build ConfidenceIndicator component | `src/components/ConfidenceIndicator.tsx` | §7.5 |
| 5.3 | Build ScoreExplanation panel ("Why this score?") | `src/components/ScoreExplanation.tsx` | §7.8 |
| 5.4 | Build Analysis Disclaimer component | (inline in ReportDashboard) | §7.9 |
| 5.5 | Build Key Findings panel with severity-sorted FindingCards | `src/pages/ReportDashboard.tsx` | §8.2.4 |
| 5.6 | Enhance FindingCard with dual-explanation toggle | `src/components/FindingCard.tsx` | §4.2 |
| 5.7 | Build Document Information table (metadata + SHA-256) | `src/pages/ReportDashboard.tsx` | §8.2.4 |
| 5.8 | Build Module Results grid (user-friendly names, clickable) | `src/pages/ReportDashboard.tsx` | §8.2.4 |
| 5.9 | Build PDF Viewer component with page navigation | `src/components/PDFViewer/PDFViewer.tsx`, `PageCanvas.tsx` | §8.2.4 |
| 5.10 | Build Overlay system (ELA, noise, OCR, layout, BBox layers) | `src/components/PDFViewer/OverlayLayer.tsx` | §8.2.4 |
| 5.11 | Build RegionTooltip with dual-explanation on click | `src/components/PDFViewer/RegionTooltip.tsx` | §8.2.4 |
| 5.12 | Build complete ReportDashboard page (compose all components) | `src/pages/ReportDashboard.tsx` | §8.2.4 |
| 5.13 | Build Module Detail Page with user/technical view toggle | `src/pages/ModuleDetailPage.tsx` | §8.2.5 |
| 5.14 | Finalize Scan Timeline component for the report | `src/components/ScanTimeline.tsx` | §9.3 |
| 5.15 | Add "Reduced Analysis Mode" banner when applicable | `src/pages/ProcessingPage.tsx` | §8.2.3 |
| 5.16 | Implement responsive design (mobile-first, 360px min) | All components | §4.7 |
| 5.17 | Accessibility audit (WCAG 2.1 AA): contrast, keyboard nav, aria labels | All components | §15.3 Decision 4 |
| 5.18 | Build UI primitives (Button, Card, Badge, etc.) | `src/components/ui/` | §4.1 |
| 5.19 | Implement theme toggle (light/dark) | `src/components/layout/Header.tsx` | §4.1 |
| 5.20 | Wire scan result caching prompt ("Previously scanned") | `src/pages/UploadPage.tsx` | §11.4 |

### 5.2 Dependencies

- Phase 4 complete (needs TamperScore + findings data to display)

### 5.3 Key Architecture Sections

- §4.1 Component Architecture (full tree)
- §4.2 Dual-Explanation System
- §4.3 User-Friendly Module Labels
- §4.7 Responsive Design
- §7.7–7.9 Interpretation Bands, Explanation Panel, Disclaimer
- §8.2.3–8.2.5 Processing Screen, Report Dashboard, Module Detail
- §9.3 Scan Timeline
- §11.4 Scan Result Caching
- §15.3 Decision 4 (WCAG Accessibility)

### 5.4 Exit Criteria

- [ ] Report dashboard renders with animated tamper gauge + correct colors
- [ ] "Why this score?" explanation panel shows primary signals
- [ ] Findings displayed with user-friendly language by default
- [ ] "View technical details" toggle expands technical explanation
- [ ] PDF viewer displays pages with toggleable overlay layers
- [ ] Clicking a highlighted region shows dual-explanation tooltip
- [ ] Module cards are clickable → navigate to module detail page
- [ ] Scan timeline shows complete chronological log
- [ ] Disclaimer displayed below score explanation
- [ ] Layout is responsive down to 360px width
- [ ] WCAG 2.1 AA accessibility audit passes (contrast, keyboard, aria)
- [ ] Previously scanned documents show cached result prompt

---

## Phase 6 — Performance Optimization & Heat Protection

**Goal:** Implement the task queue scheduler, device heat protection, worker pool management, memory optimization, service worker caching, lazy loading verification, and all resource limits.

### 6.1 Tasks

| # | Task | Files | Arch Section |
|---|---|---|---|
| 6.1 | Implement Task Queue Scheduler (pause/cancel/reorder/priority) | `src/analysis/task-queue.ts` | §10.2 |
| 6.2 | Implement device heat protection (concurrency throttling) | `src/analysis/worker-coordinator.ts` | §10.3 |
| 6.3 | Implement inter-task delays on low-tier devices | `src/analysis/task-queue.ts` | §10.3 |
| 6.4 | Implement large document throttling (> 30 pages → reduced concurrency) | `src/analysis/worker-coordinator.ts` | §10.3 |
| 6.5 | Implement OffscreenCanvas rendering with main-thread fallback | `src/analysis/workers/pdf.worker.ts` | §11.2 |
| 6.6 | Implement Memory Watchdog (800 MB threshold, Chrome only) | `src/analysis/pipeline.ts` | §10.9 |
| 6.7 | Enforce per-module timeout (60 seconds) | `src/analysis/pipeline.ts` | §11.1 |
| 6.8 | Enforce analysis timeout (5 minutes) with partial results | `src/analysis/pipeline.ts` | §11.1 |
| 6.9 | Implement Service Worker for static asset caching | `public/sw.js` or via Vite PWA plugin | §11.3 |
| 6.10 | Verify lazy loading (Tesseract, OpenCV, TF.js, jsPDF) | Vite bundle analysis | §10.10 |
| 6.11 | Memory profiling and leak fixes (ensure page image release) | `src/analysis/pipeline.ts` | §10.7, §10.8 |
| 6.12 | Implement Content Security Policy headers | `index.html` or hosting config | §12.2 |
| 6.13 | Add "Low-power mode" banner for low-tier devices | `src/pages/ProcessingPage.tsx` | §8.2.3 |
| 6.14 | Browser support detection + warning for unsupported browsers | `src/analysis/capability-detector.ts` | §15.3 Decision 5 |
| 6.15 | Lighthouse performance audit (target: 90+) | — | §10 |

### 6.2 Dependencies

- Phase 5 complete (full UI in place to test performance against)

### 6.3 Key Architecture Sections

- §10 Performance Strategy (entire section)
- §10.1 Web Worker Architecture
- §10.2 Task Queue Scheduler
- §10.3 Device Heat Protection
- §10.7 Memory Management
- §10.9 Memory Watchdog
- §11 Browser Compute Strategy (entire section)
- §11.1 Resource Limits
- §11.2 Feature Detection and Fallbacks
- §11.3 Model and Library Caching
- §12.2 Content Security Policy
- §15.3 Decision 5 (Browser Support Matrix)

### 6.4 Exit Criteria

- [ ] Task queue supports pause, resume, cancel, and reorder
- [ ] Worker concurrency respects device tier limits
- [ ] Low-tier devices see "low-power mode" banner
- [ ] Per-module 60-second timeout terminates stuck modules
- [ ] Analysis 5-minute timeout returns partial results
- [ ] Memory watchdog aborts on Chrome when heap > 800 MB
- [ ] Service Worker caches static assets for fast reload
- [ ] Lazy-loaded libraries are not in the initial bundle (verified via build analysis)
- [ ] 20-page Quick Scan completes in < 5 seconds on a mid-tier machine
- [ ] Standard Scan runs without UI jank
- [ ] Memory stays under 500 MB for typical documents
- [ ] CSP headers block all external network requests
- [ ] Lighthouse performance score ≥ 90

---

## Phase 7 — Report Export & Anonymous Analytics

**Goal:** Implement downloadable PDF and JSON forensic reports with dual-explanation content. Add opt-in privacy-safe anonymous analytics.

### 7.1 Tasks

| # | Task | Files | Arch Section |
|---|---|---|---|
| 7.1 | Implement JSON report export (full findings + both explanation layers) | `src/lib/report-generator.ts` | §8.2.6 |
| 7.2 | Implement PDF report generation (jsPDF + html2canvas) | `src/lib/report-generator.ts` | §8.2.6 |
| 7.3 | PDF report cover page: tamper score + interpretation + disclaimer | `src/lib/report-generator.ts` | §7.9, §8.2.6 |
| 7.4 | PDF report findings section: user explanations + technical subsections | `src/lib/report-generator.ts` | §4.2 |
| 7.5 | PDF report module summaries with status indicators | `src/lib/report-generator.ts` | §8.2.6 |
| 7.6 | PDF report includes ELA/noise overlay screenshots | `src/lib/report-generator.ts` | §8.2.6 |
| 7.7 | Include SHA-256 file fingerprint in all reports | `src/lib/report-generator.ts` | §5.3 Stage 1.5 |
| 7.8 | Build Download Report page with format selector | `src/pages/DownloadReportPage.tsx` | §8.2.6 |
| 7.9 | Report filename includes document name + timestamp | `src/lib/report-generator.ts` | §8.2.6 |
| 7.10 | Implement opt-in anonymous analytics (scan duration, page count, device tier, etc.) | `src/lib/analytics.ts` | §15.5 |
| 7.11 | Build analytics opt-in UI with clear explanation | `src/components/AnalyticsOptIn.tsx` | §15.5 |
| 7.12 | Verify zero document content is ever sent in analytics | `src/lib/analytics.ts` | §15.5 |
| 7.13 | Final end-to-end testing across all profiles and document types | — | — |
| 7.14 | Production build optimization and deployment setup | `vite.config.ts` | §3.5 |

### 7.2 Dependencies

- Phase 6 complete
- npm: `jspdf`, `html2canvas`
- Analytics: Plausible or Umami (self-hosted or SaaS)

### 7.3 Key Architecture Sections

- §8.2.6 Download Report Page
- §7.9 Analysis Disclaimer (in reports)
- §15.5 Privacy-Safe Analytics Specification

### 7.4 Exit Criteria

- [ ] JSON report export contains all findings with user + technical explanations
- [ ] PDF report is well-formatted with cover page, score, findings, and module summaries
- [ ] PDF report includes disclaimer on cover page
- [ ] PDF report includes file SHA-256 fingerprint
- [ ] Report filenames are descriptive (e.g., `TamperScan_Report_document-name_2026-03-12.pdf`)
- [ ] Analytics opt-in dialog explains what is collected
- [ ] Analytics sends zero document content (verified)
- [ ] Full end-to-end flow works: upload → analyze → view report → download

---

## Phase Dependency Graph

```
Phase 1: Scaffold & Upload
    │
    ▼
Phase 2: PDF Parsing & Structural Modules ──────────────────────┐
    │                                                            │
    ▼                                                            │
Phase 3: OCR, Image & Advanced Modules                          │
    │                                                            │
    ▼                                                            │
Phase 4: Tamper Scoring Engine                                   │
    │                                                            │
    ▼                                                            │
Phase 5: Dashboard UI ◀─────────────────────────────────────────┘
    │                    (UI primitives from Phase 2 reused)
    ▼
Phase 6: Performance & Optimization
    │
    ▼
Phase 7: Reports & Analytics
```

---

## Module-to-Phase Mapping

| Module | ID | Phase Built | Phase Tested End-to-End |
|---|---|---|---|
| Capability Detector | (Stage 0) | Phase 1 | Phase 1 |
| File Validation | (Stage 1) | Phase 1 | Phase 1 |
| File Fingerprint (SHA-256) | (Stage 1.5) | Phase 2 | Phase 2 |
| PDF Structure Parser | (Stage 2) | Phase 2 | Phase 2 |
| Metadata Analysis | `metadata` | Phase 2 | Phase 2 |
| Revision Detection | `revision` | Phase 2 | Phase 2 |
| Font Anomaly | `fonts` | Phase 2 | Phase 2 |
| Vector/Raster Detection | `vectorRaster` | Phase 2 | Phase 2 |
| Text Layer Detection | `textlayer` | Phase 2 | Phase 2 |
| OCR Comparison | `ocr` | Phase 3 | Phase 3 |
| Image Forensics (ELA) | `imageForensics` | Phase 3 | Phase 3 |
| Clone Detection | `cloneDetection` | Phase 3 | Phase 3 |
| Noise Analysis | `noiseAnalysis` | Phase 3 | Phase 3 |
| BBox Consistency | `bboxConsistency` | Phase 3 | Phase 3 |
| Digit Anomaly | `digitAnomaly` | Phase 3 | Phase 3 |
| Layout Consistency | `layout` | Phase 3 | Phase 3 |
| ML Detection | `mlDetection` | Phase 3 | Phase 3 |
| Tamper Score Engine | (Stage 15) | Phase 4 | Phase 4 |
| Dashboard UI | — | Phase 5 | Phase 5 |
| Task Queue / Heat Protection | — | Phase 6 | Phase 6 |
| Report Export | — | Phase 7 | Phase 7 |
| Analytics | — | Phase 7 | Phase 7 |

---

## Risk & Mitigation per Phase

| Phase | Key Risk | Mitigation |
|---|---|---|
| 1 | None significant (greenfield setup) | Follow standard Vite + React template |
| 2 | pdf.js version compatibility | Pin exact version (§15.3 Decision 3); test API against analysis needs |
| 3 | Tesseract.js / OpenCV.js WASM size and load time | Lazy load; cache in IndexedDB; test on low-tier devices early |
| 3 | ML model accuracy | Module designed to be skippable; weight is only 0.05 |
| 4 | Scoring edge cases (all modules fail) | Unit test all failure combinations; ensure graceful minimal output |
| 5 | Overlay rendering performance with many regions | Throttle overlay drawing; virtualize tooltip list |
| 6 | Thermal throttling on laptops during heavy compute | Heat protection built in; test on actual low-tier hardware |
| 7 | PDF report generation quality/layout | Use html2canvas for accurate visual capture; test across browsers |

---

*This document provides the implementation roadmap. Each phase should be reviewed and approved before development begins. Reference the corresponding architecture sections in PROJECT_ARCHITECTURE_PLAN.md for full technical specifications.*
