/**
 * Analysis Pipeline — §5.7
 * Orchestrates Stages 1-14 for Phase 2 (structural) + Phase 3 (visual/ML).
 *
 * Stages 1-2: File read, hash, PDF parse
 * Stages 3-7: Structural analysis (metadata, revision, fonts, vectorRaster, textlayer)
 * Stage 8:    Page sampling + adaptive DPI selection
 * Stages 9-14: Per-page progressive processing (render → OCR → image → bbox → digit → layout → ML)
 */
import type {
  AnalysisProfile,
  DeviceCapabilities,
  ModuleId,
  ModuleInput,
  ModuleResult,
  PDFMetadata,
  Finding,
  TamperScore,
} from './types';
import { computeTamperScore } from './scoring/explainer';
import { EventBus } from './event-bus';
import { ModuleRegistry } from './module-registry';
import { loadPDF, getPDFInfo, extractMetadata } from '../lib/pdf-utils';
import { computeFileHash } from './file-hash';
import { selectPages, getAdaptiveDPI } from './page-sampler';
import { WorkerCoordinator } from './worker-coordinator';
import {
  checkMemoryPressure,
  withModuleTimeout,
  isAnalysisTimedOut,
  ANALYSIS_TIMEOUT_MS,
  MODULE_TIMEOUT_MS,
  clampCanvasDimensions,
  releaseCanvas,
} from './performance-monitor';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

// Import Phase 2 modules
import { MetadataAnalysisModule } from './modules/metadata';
import { RevisionDetectionModule } from './modules/revision';
import { FontAnomalyModule } from './modules/fonts';
import { VectorRasterModule } from './modules/vector-raster';
import { TextLayerModule } from './modules/text-layer';

// Import Phase 3 modules
import { OCRComparisonModule } from './modules/ocr-comparison';
import { ImageForensicsModule } from './modules/image-forensics';
import { CloneDetectionModule } from './modules/clone-detection';
import { NoiseAnalysisModule } from './modules/noise-analysis';
import { BBoxConsistencyModule } from './modules/bbox-consistency';
import { DigitAnomalyModule } from './modules/digit-anomaly';
import { LayoutConsistencyModule } from './modules/layout-consistency';
import { MLDetectionModule } from './modules/ml-detection';

export interface PipelineResult {
  fileHash: string;
  moduleResults: Map<ModuleId, ModuleResult>;
  findings: Finding[];
  metadata: PDFMetadata;
  pageCount: number;
  pdfVersion: string;
  tamperScore: TamperScore;
}

// Phase 2 structural module IDs (Stages 3-7)
export const STRUCTURAL_MODULES: ModuleId[] = [
  'metadata',
  'revision',
  'fonts',
  'vectorRaster',
  'textlayer',
];

// Phase 3 page-level module IDs (Stages 9-14)
export const PAGE_MODULES: ModuleId[] = [
  'ocr',
  'imageForensics',
  'cloneDetection',
  'noiseAnalysis',
  'bboxConsistency',
  'digitAnomaly',
  'layout',
  'mlDetection',
];

export class AnalysisPipeline {
  private registry: ModuleRegistry;
  private eventBus: EventBus;
  private cancelled = false;
  private abortController = new AbortController();

  constructor(registry: ModuleRegistry, eventBus: EventBus) {
    this.registry = registry;
    this.eventBus = eventBus;

    // Register Phase 2 modules
    this.registerIfMissing('metadata', () => new MetadataAnalysisModule());
    this.registerIfMissing('revision', () => new RevisionDetectionModule());
    this.registerIfMissing('fonts', () => new FontAnomalyModule());
    this.registerIfMissing('vectorRaster', () => new VectorRasterModule());
    this.registerIfMissing('textlayer', () => new TextLayerModule());

    // Register Phase 3 modules
    this.registerIfMissing('ocr', () => new OCRComparisonModule());
    this.registerIfMissing('imageForensics', () => new ImageForensicsModule());
    this.registerIfMissing('cloneDetection', () => new CloneDetectionModule());
    this.registerIfMissing('noiseAnalysis', () => new NoiseAnalysisModule());
    this.registerIfMissing('bboxConsistency', () => new BBoxConsistencyModule());
    this.registerIfMissing('digitAnomaly', () => new DigitAnomalyModule());
    this.registerIfMissing('layout', () => new LayoutConsistencyModule());
    this.registerIfMissing('mlDetection', () => new MLDetectionModule());
  }

  private registerIfMissing(id: ModuleId, factory: () => import('./types').DetectionModule): void {
    if (!this.registry.getModule(id)) {
      this.registry.registerModule(factory());
    }
  }

  cancel(): void {
    this.cancelled = true;
    this.abortController.abort();
  }

  async execute(
    file: File,
    profile: AnalysisProfile,
    capabilities: DeviceCapabilities,
    onModuleResult: (id: ModuleId, result: ModuleResult) => void,
    onHashComputed: (hash: string) => void,
    onFileInfo: (info: { name: string; size: number; pageCount: number }) => void
  ): Promise<PipelineResult> {
    this.cancelled = false;
    this.abortController = new AbortController();
    const startTime = Date.now();

    const moduleResults = new Map<ModuleId, ModuleResult>();
    const allFindings: Finding[] = [];

    this.eventBus.emit('ANALYSIS_STARTED', {
      message: 'Starting forensic analysis',
    });

    // --- Stage 1: Read PDF File ---
    this.eventBus.emit('STEP_STARTED', {
      step: 1,
      stepName: 'Reading PDF file',
    });

    const buffer = await file.arrayBuffer();
    // Keep a safe copy for modules that inspect raw bytes (e.g. revision).
    // pdf.js may transfer/detach the original buffer via its worker.
    const rawBytesCopy = buffer.slice(0);
    if (this.cancelled) throw new PipelineCancelledError();

    this.eventBus.emit('STEP_COMPLETED', {
      step: 1,
      stepName: 'Reading PDF file',
      elapsed: formatElapsed(startTime),
    });

    // --- Stage 1.5: File Fingerprint (SHA-256) ---
    this.eventBus.emit('STEP_STARTED', {
      step: 1.5,
      stepName: 'Computing document fingerprint',
    });

    const fileHash = await computeFileHash(buffer);
    onHashComputed(fileHash);

    this.eventBus.emit('LOG', {
      message: `Document hash: ${fileHash.substring(0, 16)}...`,
      level: 'info',
    });
    this.eventBus.emit('STEP_COMPLETED', {
      step: 1.5,
      stepName: 'Computing document fingerprint',
      elapsed: formatElapsed(startTime),
    });

    if (this.cancelled) throw new PipelineCancelledError();

    // --- Stage 2: Parse PDF Structure ---
    this.eventBus.emit('STEP_STARTED', {
      step: 2,
      stepName: 'Parsing PDF structure',
    });

    let pdfDocument: PDFDocumentProxy;
    try {
      pdfDocument = await loadPDF(buffer);
    } catch (err) {
      this.eventBus.emit('ANALYSIS_ERROR', {
        error: `Failed to parse PDF: ${String(err)}`,
      });
      throw new Error(`Critical: PDF parsing failed — ${String(err)}`);
    }

    try {
    const pdfInfo = await getPDFInfo(pdfDocument);

    // Validate page count
    if (pdfInfo.pageCount > 200) {
      this.eventBus.emit('ANALYSIS_ERROR', {
        error: `Document exceeds the 200-page limit (${pdfInfo.pageCount} pages).`,
      });
      throw new Error(
        `Document exceeds the 200-page limit (${pdfInfo.pageCount} pages).`
      );
    }

    onFileInfo({
      name: file.name,
      size: file.size,
      pageCount: pdfInfo.pageCount,
    });

    this.eventBus.emit('LOG', {
      message: `PDF structure validated (version ${pdfInfo.pdfVersion})`,
      level: 'info',
    });
    this.eventBus.emit('STEP_COMPLETED', {
      step: 2,
      stepName: 'Parsing PDF structure',
      elapsed: formatElapsed(startTime),
    });

    if (this.cancelled) throw new PipelineCancelledError();

    // Build base metadata
    const rawMeta = await extractMetadata(pdfDocument);
    const metadata: PDFMetadata = {
      pageCount: pdfInfo.pageCount,
      pdfVersion: pdfInfo.pdfVersion,
      title: rawMeta.Title ? String(rawMeta.Title) : undefined,
      author: rawMeta.Author ? String(rawMeta.Author) : undefined,
      creator: rawMeta.Creator ? String(rawMeta.Creator) : undefined,
      producer: rawMeta.Producer ? String(rawMeta.Producer) : undefined,
      creationDate: rawMeta.CreationDate ? String(rawMeta.CreationDate) : undefined,
      modDate: rawMeta.ModDate ? String(rawMeta.ModDate) : undefined,
      subject: rawMeta.Subject ? String(rawMeta.Subject) : undefined,
      keywords: rawMeta.Keywords ? String(rawMeta.Keywords) : undefined,
    };

    // --- Stages 3-7: Structural Analysis (parallel) ---
    const enabledStructural = this.registry
      .getModulesForProfile(profile)
      .filter((m) => STRUCTURAL_MODULES.includes(m.id));

    // Build module input (structural — no rendered pages yet)
    const structuralInput: ModuleInput = {
      pdfDocument,
      rawBytes: rawBytesCopy,
      pageImages: [],
      ocrResults: [],
      metadata,
      capabilities,
      emit: (event) => this.eventBus.emit(event.type, event.data),
      signal: this.abortController.signal,
    };

    // Run structural modules in parallel
    const structuralPromises = enabledStructural.map(async (mod) => {
      if (this.cancelled) return;
      this.eventBus.emit('STEP_STARTED', {
        stepName: mod.displayName,
        moduleId: mod.id,
      });

      try {
        // Per-module timeout enforcement — §11.1
        const result = await withModuleTimeout(
          mod.analyze(structuralInput),
          mod.displayName,
          MODULE_TIMEOUT_MS
        );
        moduleResults.set(mod.id, result);
        allFindings.push(...result.findings);
        onModuleResult(mod.id, result);

        if (result.status === 'success') {
          this.eventBus.emit('STEP_COMPLETED', {
            stepName: mod.displayName,
            moduleId: mod.id,
            elapsed: formatElapsed(startTime),
          });
          this.eventBus.emit('LOG', {
            message: `${mod.displayName}: ${result.findings.length} finding(s)`,
            level: result.score > 0.3 ? 'warn' : 'info',
            moduleId: mod.id,
          });
        } else {
          this.eventBus.emit('STEP_ERROR', {
            stepName: mod.displayName,
            moduleId: mod.id,
            error: result.error,
          });
        }
      } catch (err) {
        const failedResult: ModuleResult = {
          moduleId: mod.id,
          status: 'failed',
          score: 0,
          confidence: 0,
          findings: [],
          overlays: [],
          raw: {},
          executionTimeMs: 0,
          error: String(err),
        };
        moduleResults.set(mod.id, failedResult);
        onModuleResult(mod.id, failedResult);

        this.eventBus.emit('STEP_ERROR', {
          stepName: mod.displayName,
          moduleId: mod.id,
          error: String(err),
        });
      }
    });

    await Promise.allSettled(structuralPromises);

    // Check timeout after structural analysis — §11.1
    if (isAnalysisTimedOut(startTime)) {
      this.eventBus.emit('ANALYSIS_TIMEOUT', {
        message: 'Analysis timeout — returning partial results',
      });
      const partialScore = computeTamperScore(
        this.registry.getModulesForProfile(profile),
        moduleResults
      );
      return buildResult(partialScore);
    }

    if (this.cancelled) throw new PipelineCancelledError();

    // --- Stages 8-14: Page-Level Analysis (Phase 3) ---
    const enabledPageModules = this.registry
      .getModulesForProfile(profile)
      .filter((m) => PAGE_MODULES.includes(m.id));

    if (enabledPageModules.length > 0) {
      // Stage 8: Smart page sampling
      this.eventBus.emit('STEP_STARTED', {
        step: 8,
        stepName: 'Selecting pages for analysis',
      });

      const sampling = selectPages(pdfInfo.pageCount, fileHash);

      if (sampling.isSampled) {
        this.eventBus.emit('LOG', {
          message: sampling.samplingMessage,
          level: 'info',
        });
      }

      this.eventBus.emit('STEP_COMPLETED', {
        step: 8,
        stepName: 'Selecting pages for analysis',
        elapsed: formatElapsed(startTime),
      });

      if (this.cancelled) throw new PipelineCancelledError();

      // Create worker coordinator with large document throttling — §10.3
      const coordinator = new WorkerCoordinator(capabilities, pdfInfo.pageCount);

      // Progressive page processing: render → analyze → release per page (§10.8)
      this.eventBus.emit('STEP_STARTED', {
        step: 9,
        stepName: 'Rendering & analyzing pages',
      });

      const pagesToProcess = sampling.pages;
      const renderedCanvases: HTMLCanvasElement[] = [];

      for (let idx = 0; idx < pagesToProcess.length; idx++) {
        if (this.cancelled) throw new PipelineCancelledError();

        // Check analysis-level timeout — §11.1
        if (isAnalysisTimedOut(startTime)) {
          this.eventBus.emit('ANALYSIS_TIMEOUT', {
            message: `Analysis timeout (${Math.round(ANALYSIS_TIMEOUT_MS / 60000)}min) after processing ${idx} of ${pagesToProcess.length} pages — returning partial results`,
          });
          break;
        }

        // Memory watchdog — §10.9 (800 MB threshold, Chrome only)
        if (checkMemoryPressure()) {
          this.eventBus.emit('ANALYSIS_ERROR', {
            message: 'Memory limit reached — returning partial results',
          });
          this.eventBus.emit('LOG', {
            message: `Memory pressure detected after page ${idx}. Stopping page analysis.`,
            level: 'warn',
          });
          break;
        }

        const pageNum = pagesToProcess[idx]!;
        this.eventBus.emit('PAGE_PROGRESS', {
          page: idx + 1,
          totalPages: pagesToProcess.length,
          message: `Processing page ${pageNum}`,
        });

        // Render page to canvas
        let canvas: HTMLCanvasElement;
        try {
          const pdfPage = await pdfDocument.getPage(pageNum);
          canvas = await renderPageToCanvas(pdfPage, capabilities);
          canvas.dataset.pageNum = String(pageNum);
          renderedCanvases.push(canvas);
        } catch (err) {
          this.eventBus.emit('LOG', {
            message: `Failed to render page ${pageNum}: ${String(err)}`,
            level: 'warn',
          });
          continue;
        }

        // Build per-page input for modules — extract ImageData for modules that need it
        const ctx = canvas.getContext('2d');
        const imageData = ctx
          ? ctx.getImageData(0, 0, canvas.width, canvas.height)
          : null;
        const pageImage = imageData
          ? { page: pageNum, imageData, width: canvas.width, height: canvas.height }
          : null;

        const pageInput: ModuleInput = {
          pdfDocument,
          rawBytes: rawBytesCopy,
          pageImages: pageImage ? [pageImage] : [],
          ocrResults: [],
          renderedPages: [canvas],
          metadata,
          capabilities,
          emit: (event) => this.eventBus.emit(event.type, event.data),
          signal: this.abortController.signal,
        };

        // Run enabled page modules on this page
        for (const mod of enabledPageModules) {
          if (this.cancelled) break;

          try {
            // Per-module timeout enforcement — §11.1
            const result = await withModuleTimeout(
              mod.analyze(pageInput),
              mod.displayName,
              MODULE_TIMEOUT_MS
            );

            // Merge results: accumulate findings, keep highest score
            const existing = moduleResults.get(mod.id);
            if (existing && existing.status === 'success') {
              existing.findings.push(...result.findings);
              existing.score = Math.max(existing.score, result.score);
              existing.confidence = Math.max(existing.confidence, result.confidence);
              existing.executionTimeMs += result.executionTimeMs;
              existing.overlays.push(...result.overlays);
            } else {
              moduleResults.set(mod.id, { ...result });
            }

            allFindings.push(...result.findings);
          } catch (err) {
            // Module failure on a single page — log and continue
            this.eventBus.emit('LOG', {
              message: `Module ${mod.id} failed on page ${pageNum}: ${String(err)}`,
              level: 'warn',
              moduleId: mod.id,
            });
          }
        }

        // Release canvas to free GPU/memory resources — §10.8
        releaseCanvas(canvas);

        // Inter-task delay for heat protection on lower-tier devices
        if (coordinator.getInterTaskDelay() > 0) {
          await delay(coordinator.getInterTaskDelay());
        }
      }

      // Emit completion for page modules
      for (const mod of enabledPageModules) {
        const result = moduleResults.get(mod.id);
        if (result) {
          onModuleResult(mod.id, result);
          this.eventBus.emit('STEP_COMPLETED', {
            stepName: mod.displayName,
            moduleId: mod.id,
            elapsed: formatElapsed(startTime),
          });
          this.eventBus.emit('LOG', {
            message: `${mod.displayName}: ${result.findings.length} finding(s)`,
            level: result.score > 0.3 ? 'warn' : 'info',
            moduleId: mod.id,
          });
        }
      }

      this.eventBus.emit('STEP_COMPLETED', {
        step: 9,
        stepName: 'Rendering & analyzing pages',
        elapsed: formatElapsed(startTime),
      });

      // Clear remaining canvas references
      renderedCanvases.length = 0;
    }

    // Mark any remaining modules as skipped
    const allProfileModules = this.registry.getModulesForProfile(profile);
    for (const mod of allProfileModules) {
      if (!moduleResults.has(mod.id)) {
        const skippedResult: ModuleResult = {
          moduleId: mod.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [],
          overlays: [],
          raw: {},
          executionTimeMs: 0,
        };
        moduleResults.set(mod.id, skippedResult);
        onModuleResult(mod.id, skippedResult);
      }
    }

    // --- Stage 15: Compute Tamper Score (§7) ---
    this.eventBus.emit('STEP_STARTED', {
      step: 15,
      stepName: 'Computing tamper score',
    });

    const enabledModules = this.registry.getModulesForProfile(profile);
    const tamperScore = computeTamperScore(enabledModules, moduleResults);

    this.eventBus.emit('LOG', {
      message: `Tamper score: ${tamperScore.value}/100 (${tamperScore.interpretation})`,
      level: tamperScore.value > 40 ? 'warn' : 'info',
    });
    this.eventBus.emit('STEP_COMPLETED', {
      step: 15,
      stepName: 'Computing tamper score',
      elapsed: formatElapsed(startTime),
    });

    this.eventBus.emit('ANALYSIS_COMPLETED', {
      message: 'Analysis complete',
      elapsed: formatElapsed(startTime),
    });

    return buildResult(tamperScore);

    function buildResult(score: TamperScore): PipelineResult {
      return {
        fileHash,
        moduleResults,
        findings: allFindings,
        metadata,
        pageCount: pdfInfo.pageCount,
        pdfVersion: pdfInfo.pdfVersion,
        tamperScore: score,
      };
    }
    } finally {
      pdfDocument.destroy();
    }
  }
}

/**
 * Render a PDF page to a canvas with adaptive DPI and canvas dimension clamping.
 */
async function renderPageToCanvas(
  pdfPage: PDFPageProxy,
  capabilities: DeviceCapabilities
): Promise<HTMLCanvasElement> {
  const viewport = pdfPage.getViewport({ scale: 1.0 });

  const dpi = getAdaptiveDPI(
    'mixed',
    capabilities.tier,
    capabilities.deviceMemoryGB,
    viewport.width,
    viewport.height
  );

  const scale = dpi / 72;
  const scaledViewport = pdfPage.getViewport({ scale });

  // Clamp canvas dimensions to prevent browser crashes — §11.1
  const clamped = clampCanvasDimensions(scaledViewport.width, scaledViewport.height);

  const canvas = document.createElement('canvas');
  canvas.width = clamped.width;
  canvas.height = clamped.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context not available');

  // If clamped, use a scaled-down viewport
  const renderViewport =
    clamped.scale < 1
      ? pdfPage.getViewport({ scale: scale * clamped.scale })
      : scaledViewport;

  await pdfPage.render({
    canvasContext: ctx,
    viewport: renderViewport,
  }).promise;

  return canvas;
}

export class PipelineCancelledError extends Error {
  constructor() {
    super('Analysis was cancelled by the user.');
    this.name = 'PipelineCancelledError';
  }
}

function formatElapsed(startTime: number): string {
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
