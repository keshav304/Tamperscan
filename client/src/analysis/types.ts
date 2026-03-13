export type AnalysisProfile = 'quick' | 'standard' | 'deep';

export type ModuleId =
  | 'metadata'
  | 'revision'
  | 'fonts'
  | 'textlayer'
  | 'ocr'
  | 'imageForensics'
  | 'cloneDetection'
  | 'noiseAnalysis'
  | 'bboxConsistency'
  | 'digitAnomaly'
  | 'vectorRaster'
  | 'layout'
  | 'mlDetection';

export type ModuleStatus = 'success' | 'skipped' | 'failed';

export interface DeviceCapabilities {
  webgl: boolean;
  wasm: boolean;
  hardwareConcurrency: number;
  deviceMemoryGB: number | null;
  offscreenCanvas: boolean;
  sharedArrayBuffer: boolean;
  indexedDB: boolean;
  serviceWorker: boolean;
  tier: 'low' | 'medium' | 'high';
}

export interface TimelineEntry {
  timestamp: number;
  elapsed: string;
  label: string;
  status: 'started' | 'completed' | 'failed' | 'skipped';
}

export interface LogEntry {
  timestamp: number;
  level: 'info' | 'warn' | 'detail';
  module: string;
  message: string;
}

export interface AnalysisProgress {
  totalSteps: number;
  completedSteps: number;
  currentStep: string;
  currentModuleId: ModuleId | null;
  progressPercent: number;
  stepProgress: number;
  pageProgress: {
    currentPage: number;
    totalPages: number;
  } | null;
  activityLog: LogEntry[];
  startTime: number;
  estimatedRemainingMs: number | null;
}

export interface EvidenceItem {
  label: string;
  value: string;
  type?: 'expected' | 'found' | 'comparison' | 'detail' | 'warning';
}

export interface Finding {
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  title: string;
  userExplanation: string;
  technicalExplanation: string;
  whyItMatters?: string;
  evidenceItems?: EvidenceItem[];
  page?: number;
  region?: BoundingBox;
  evidence?: string;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OverlayData {
  type: string;
  page: number;
  regions: BoundingBox[];
  data?: unknown;
}

export interface ModuleResult {
  moduleId: ModuleId;
  status: ModuleStatus;
  score: number;
  confidence: number;
  findings: Finding[];
  overlays: OverlayData[];
  raw: Record<string, unknown>;
  executionTimeMs: number;
  error?: string;
}

export type ScoreInterpretation =
  | 'likely_original'
  | 'minor_edits'
  | 'suspicious'
  | 'likely_tampered';

export type ScoreConfidence = 'low' | 'medium' | 'high';
export type EvidenceStrength = 'weak' | 'moderate' | 'strong';

export interface ScoreExplanation {
  userSummary: string;
  primarySignals: string[];
  modulesRan: number;
  modulesSkipped: number;
  modulesFailed: number;
}

export interface ModuleScoreBreakdown {
  moduleId: ModuleId;
  displayName: string;
  score: number;
  weight: number;
  effectiveWeight: number;
  status: ModuleStatus;
}

export interface TamperScore {
  value: number;
  interpretation: ScoreInterpretation;
  confidence: ScoreConfidence;
  evidenceStrength: EvidenceStrength;
  breakdown: ModuleScoreBreakdown[];
  topFindings: Finding[];
  explanation: ScoreExplanation;
}

// --- Module Interface Contract (§5.5) ---

export interface ModuleInput {
  pdfDocument: unknown; // PDFDocumentProxy from pdf.js
  rawBytes: ArrayBuffer;
  pageImages: unknown[]; // PageImage[] — empty for structural modules
  ocrResults: unknown[]; // OCRPageResult[] — empty until Phase 3
  renderedPages?: HTMLCanvasElement[]; // Canvas elements from page rendering (Phase 3)
  metadata: PDFMetadata;
  capabilities: DeviceCapabilities;
  emit: (event: AnalysisProgressEvent) => void;
  signal?: AbortSignal; // Cancellation signal for long-running modules
}

export interface PDFMetadata {
  title?: string;
  author?: string;
  subject?: string;
  creator?: string;
  producer?: string;
  creationDate?: string;
  modDate?: string;
  keywords?: string;
  pdfVersion?: string;
  pageCount: number;
}

export interface DetectionModule {
  id: ModuleId;
  name: string;
  displayName: string;
  description: string;
  weight: number;
  profiles: AnalysisProfile[];
  analyze(input: ModuleInput): Promise<ModuleResult>;
}

// --- Event Bus Types (§9.1) ---

export type ProgressEventType =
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

export interface ProgressEventData {
  step?: number;
  stepName?: string;
  moduleId?: ModuleId;
  progress?: number;
  page?: number;
  totalPages?: number;
  message?: string;
  level?: 'info' | 'warn' | 'detail';
  error?: string;
  capabilities?: DeviceCapabilities;
  elapsed?: string;
}

export interface AnalysisProgressEvent {
  type: ProgressEventType;
  timestamp: number;
  data: ProgressEventData;
}
