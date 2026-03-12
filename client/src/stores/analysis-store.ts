import { create } from 'zustand';
import type {
  AnalysisProfile,
  AnalysisProgress,
  DeviceCapabilities,
  Finding,
  LogEntry,
  ModuleId,
  ModuleResult,
  TamperScore,
  TimelineEntry,
} from '../analysis/types';

type AnalysisStatus =
  | 'idle'
  | 'detecting-capabilities'
  | 'validating'
  | 'analyzing'
  | 'cancelled'
  | 'complete'
  | 'error';

interface AnalysisState {
  // File
  file: File | null;
  fileInfo: { name: string; size: number; pageCount: number } | null;
  fileHash: string | null;
  scanId: string | null;

  // Profile
  profile: AnalysisProfile;

  // Device capabilities (from Stage 0)
  capabilities: DeviceCapabilities | null;

  // Status
  status: AnalysisStatus;
  error: string | null;

  // Progress
  progress: AnalysisProgress;

  // Results
  moduleResults: Map<ModuleId, ModuleResult>;
  tamperScore: TamperScore | null;
  findings: Finding[];

  // Scan timeline
  scanTimeline: TimelineEntry[];
}

interface AnalysisActions {
  setFile: (file: File) => void;
  setFileInfo: (info: { name: string; size: number; pageCount: number }) => void;
  setFileHash: (hash: string) => void;
  setProfile: (profile: AnalysisProfile) => void;
  setCapabilities: (caps: DeviceCapabilities) => void;
  setStatus: (status: AnalysisStatus) => void;
  setError: (error: string | null) => void;
  startAnalysis: () => void;
  cancelAnalysis: () => void;
  updateProgress: (update: Partial<AnalysisProgress>) => void;
  addLogEntry: (entry: LogEntry) => void;
  setModuleResult: (id: ModuleId, result: ModuleResult) => void;
  addFinding: (finding: Finding) => void;
  addFindings: (findings: Finding[]) => void;
  setTamperScore: (score: TamperScore) => void;
  addTimelineEntry: (entry: TimelineEntry) => void;
  reset: () => void;
}

const initialProgress: AnalysisProgress = {
  totalSteps: 0,
  completedSteps: 0,
  currentStep: '',
  currentModuleId: null,
  progressPercent: 0,
  stepProgress: 0,
  pageProgress: null,
  activityLog: [],
  startTime: 0,
  estimatedRemainingMs: null,
};

const initialState: AnalysisState = {
  file: null,
  fileInfo: null,
  fileHash: null,
  scanId: null,
  profile: 'standard',
  capabilities: null,
  status: 'idle',
  error: null,
  progress: initialProgress,
  moduleResults: new Map(),
  tamperScore: null,
  findings: [],
  scanTimeline: [],
};

export const useAnalysisStore = create<AnalysisState & AnalysisActions>((set) => ({
  ...initialState,

  setFile: (file) => set({ file }),

  setFileInfo: (info) => set({ fileInfo: info }),

  setFileHash: (hash) => set({ fileHash: hash }),

  setProfile: (profile) => set({ profile }),

  setCapabilities: (caps) => set({ capabilities: caps }),

  setStatus: (status) => set({ status }),

  setError: (error) => set(error ? { error, status: 'error' } : { error: null }),

  startAnalysis: () =>
    set({
      scanId: crypto.randomUUID(),
      status: 'analyzing',
      error: null,
      progress: { ...initialProgress, startTime: Date.now() },
      moduleResults: new Map(),
      tamperScore: null,
      findings: [],
      scanTimeline: [],
    }),

  cancelAnalysis: () =>
    set({
      status: 'cancelled',
    }),

  updateProgress: (update) =>
    set((state) => ({
      progress: { ...state.progress, ...update },
    })),

  addLogEntry: (entry) =>
    set((state) => ({
      progress: {
        ...state.progress,
        activityLog: [...state.progress.activityLog, entry],
      },
    })),

  setModuleResult: (id, result) =>
    set((state) => {
      const newMap = new Map(state.moduleResults);
      newMap.set(id, result);
      return { moduleResults: newMap };
    }),

  addFinding: (finding) =>
    set((state) => ({
      findings: [...state.findings, finding],
    })),

  addFindings: (findings) =>
    set((state) => ({
      findings: [...state.findings, ...findings],
    })),

  setTamperScore: (score) => set({ tamperScore: score }),

  addTimelineEntry: (entry) =>
    set((state) => ({
      scanTimeline: [...state.scanTimeline, entry],
    })),

  reset: () => set(initialState),
}));
