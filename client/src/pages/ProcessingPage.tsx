import { useEffect, useRef, useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAnalysisStore } from '../stores/analysis-store';
import StepTracker from '../components/StepTracker';
import type { PipelineStep } from '../components/StepTracker';
import ActivityLog from '../components/ActivityLog';
import ScanTimeline from '../components/ScanTimeline';
import { AnalysisPipeline, STRUCTURAL_MODULES, PAGE_MODULES } from '../analysis/pipeline';
import { EventBus } from '../analysis/event-bus';
import { ModuleRegistry } from '../analysis/module-registry';
import { profileConfigs } from '../analysis/profiles';
import type { ModuleId, AnalysisProgressEvent } from '../analysis/types';
import { getModuleLabel } from '../lib/module-labels';
import { trackScanCompleted } from '../lib/analytics';

export default function ProcessingPage() {
  const navigate = useNavigate();
  const store = useAnalysisStore();
  const {
    file,
    fileInfo,
    profile,
    capabilities,
    status,
    progress,
    scanTimeline,
  } = store;

  const pipelineRef = useRef<AnalysisPipeline | null>(null);
  const hasStarted = useRef(false);
  const [steps, setSteps] = useState<PipelineStep[]>([]);
  const [pageProgress, setPageProgress] = useState<{ current: number; total: number } | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Build the pipeline steps from profile config
  const initSteps = useCallback((): PipelineStep[] => {
    const profileConfig = profileConfigs[profile];
    const baseSteps: PipelineStep[] = [
      { name: 'Reading PDF file', status: 'pending' },
      { name: 'Computing document fingerprint', status: 'pending' },
      { name: 'Parsing PDF structure', status: 'pending' },
    ];

    // Add structural module steps
    for (const modId of STRUCTURAL_MODULES) {
      if (profileConfig.modules.includes(modId)) {
        const label = getModuleLabel(modId);
        baseSteps.push({
          moduleId: modId,
          name: label.displayName,
          status: 'pending',
        });
      }
    }

    // Add page rendering step
    const hasPageModules = profileConfig.modules.some((m) => PAGE_MODULES.includes(m as ModuleId));
    if (hasPageModules) {
      baseSteps.push({
        name: 'Rendering & analyzing pages',
        status: 'pending',
      });
    }

    // Add page-level module steps
    for (const modId of profileConfig.modules) {
      if (!STRUCTURAL_MODULES.includes(modId)) {
        const label = getModuleLabel(modId);
        baseSteps.push({
          moduleId: modId,
          name: label.displayName,
          status: 'pending',
        });
      }
    }

    return baseSteps;
  }, [profile]);

  // Run pipeline
  useEffect(() => {
    if (!file || !capabilities || hasStarted.current) return;
    // Read status from store snapshot to avoid depending on it reactively
    const currentStatus = useAnalysisStore.getState().status;
    if (currentStatus !== 'analyzing' && currentStatus !== 'detecting-capabilities') return;

    hasStarted.current = true;
    const initialSteps = initSteps();
    setSteps(initialSteps);

    const eventBus = new EventBus();
    const registry = new ModuleRegistry();
    const pipeline = new AnalysisPipeline(registry, eventBus);
    pipelineRef.current = pipeline;

    // Subscribe to events → update store
    eventBus.onAll((event: AnalysisProgressEvent) => {
      const s = useAnalysisStore.getState();
      if (s.status === 'cancelled') return;

      switch (event.type) {
        case 'STEP_STARTED': {
          const stepName = event.data.stepName ?? '';
          s.addLogEntry({
            timestamp: event.timestamp,
            level: 'info',
            module: event.data.moduleId ?? 'pipeline',
            message: `Starting: ${stepName}`,
          });
          s.addTimelineEntry({
            timestamp: event.timestamp,
            elapsed: event.data.elapsed ?? '00:00',
            label: stepName,
            status: 'started',
          });
          // Update step tracker
          setSteps((prev) =>
            prev.map((step) => {
              if (
                (event.data.moduleId && step.moduleId === event.data.moduleId) ||
                step.name === stepName
              ) {
                return { ...step, status: 'running', detail: 'Processing...' };
              }
              return step;
            })
          );
          break;
        }
        case 'STEP_COMPLETED': {
          const stepName = event.data.stepName ?? '';
          s.addTimelineEntry({
            timestamp: event.timestamp,
            elapsed: event.data.elapsed ?? '',
            label: stepName,
            status: 'completed',
          });
          setSteps((prev) => {
            const updated = prev.map((step) => {
              if (
                (event.data.moduleId && step.moduleId === event.data.moduleId) ||
                step.name === stepName
              ) {
                return { ...step, status: 'completed' as const, detail: 'Done' };
              }
              return step;
            });
            // Derive progress counts from the new state
            const completed = updated.filter((st) => st.status === 'completed').length;
            const total = updated.length;
            // Schedule progress update outside the setter
            queueMicrotask(() => {
              s.updateProgress({
                completedSteps: completed,
                totalSteps: total,
                progressPercent: Math.round((completed / total) * 100),
                currentStep: stepName,
              });
            });
            return updated;
          });
          break;
        }
        case 'STEP_ERROR': {
          s.addLogEntry({
            timestamp: event.timestamp,
            level: 'warn',
            module: event.data.moduleId ?? 'pipeline',
            message: `Error: ${event.data.error ?? 'Unknown error'}`,
          });
          setSteps((prev) =>
            prev.map((step) => {
              if (
                (event.data.moduleId && step.moduleId === event.data.moduleId) ||
                step.name === (event.data.stepName ?? '')
              ) {
                return {
                  ...step,
                  status: 'failed',
                  detail: event.data.error ?? 'Error occurred',
                };
              }
              return step;
            })
          );
          break;
        }
        case 'LOG': {
          s.addLogEntry({
            timestamp: event.timestamp,
            level: (event.data.level as 'info' | 'warn' | 'detail') ?? 'info',
            module: event.data.moduleId ?? 'pipeline',
            message: event.data.message ?? '',
          });
          break;
        }
        case 'ANALYSIS_COMPLETED': {
          s.addLogEntry({
            timestamp: event.timestamp,
            level: 'info',
            module: 'pipeline',
            message: 'Analysis complete',
          });
          break;
        }
        case 'PAGE_PROGRESS': {
          const page = event.data.page ?? 0;
          const totalPages = event.data.totalPages ?? 0;
          setPageProgress({ current: page, total: totalPages });
          s.updateProgress({
            pageProgress: { currentPage: page, totalPages },
          });
          s.addLogEntry({
            timestamp: event.timestamp,
            level: 'detail',
            module: 'pipeline',
            message: event.data.message ?? `Page ${page} of ${totalPages}`,
          });
          break;
        }
        case 'ANALYSIS_ERROR': {
          s.addLogEntry({
            timestamp: event.timestamp,
            level: 'warn',
            module: 'pipeline',
            message: event.data.error ?? event.data.message ?? 'Analysis error',
          });
          break;
        }
      }
    });

    // Start analysis (use snapshot to avoid reactive dependency on store)
    useAnalysisStore.getState().startAnalysis();
    useAnalysisStore.getState().updateProgress({ totalSteps: initialSteps.length });

    pipeline
      .execute(
        file,
        profile,
        capabilities,
        (id, result) => {
          const s = useAnalysisStore.getState();
          if (s.status === 'cancelled') return;
          s.setModuleResult(id, result);
          if (result.findings.length > 0) {
            s.addFindings(result.findings);
          }
        },
        (hash) => {
          useAnalysisStore.getState().setFileHash(hash);
        },
        (info) => {
          useAnalysisStore.getState().setFileInfo(info);
        }
      )
      .then((result) => {
        const s = useAnalysisStore.getState();
        if (s.status !== 'cancelled') {
          s.setTamperScore(result.tamperScore);
          s.setStatus('complete');
          s.updateProgress({ progressPercent: 100 });

          // Track analytics (privacy-safe, opt-in only)
          trackScanCompleted({
            scanDurationMs: Date.now() - s.progress.startTime,
            pageCount: result.pageCount,
            fileSize: file.size,
            deviceTier: capabilities.tier,
            profile,
            moduleResults: result.moduleResults,
            tamperScoreValue: result.tamperScore.value,
          });

          navigate('/scan/report');
        }
      })
      .catch((err) => {
        const s = useAnalysisStore.getState();
        if (s.status !== 'cancelled') {
          if (err.name !== 'PipelineCancelledError') {
            s.setError(String(err.message ?? err));
          }
        }
      });

    return () => {
      // Reset so React StrictMode re-mount can restart the pipeline
      hasStarted.current = false;
      if (pipelineRef.current) {
        pipelineRef.current.cancel();
        pipelineRef.current = null;
      }
      eventBus.removeAllListeners();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, capabilities, profile, initSteps, navigate]);

  const handleCancelRequest = useCallback(() => {
    setShowCancelConfirm(true);
  }, []);

  const handleCancelConfirm = useCallback(() => {
    setShowCancelConfirm(false);
    if (pipelineRef.current) {
      pipelineRef.current.cancel();
    }
    store.cancelAnalysis();
    navigate('/scan');
  }, [store, navigate]);

  const handleCancelDismiss = useCallback(() => {
    setShowCancelConfirm(false);
  }, []);

  // If no file is loaded, redirect hint
  if (!file && status === 'idle') {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <span className="material-symbols-outlined text-6xl text-slate-300">
            hourglass_empty
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">No Document Loaded</h2>
          <p className="text-slate-500 dark:text-slate-400">
            Please upload a PDF to start the forensic analysis.
          </p>
          <Link
            to="/scan"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-lg hover:bg-primary/90 transition-colors"
          >
            <span className="material-symbols-outlined">arrow_back</span>
            Go to Upload
          </Link>
        </div>
      </div>
    );
  }

  // Error state
  if (status === 'error') {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <span className="material-symbols-outlined text-6xl text-red-400">
            error
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Analysis Failed</h2>
          <p className="text-red-500 dark:text-red-400">{store.error}</p>
          <Link
            to="/scan"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-lg hover:bg-primary/90 transition-colors"
          >
            Try Another File
          </Link>
        </div>
      </div>
    );
  }

  const progressPercent = progress.progressPercent;

  return (
    <div className="flex-1 flex flex-col items-center py-10 px-6">
      <div className="flex flex-col max-w-[800px] w-full gap-8">
        {/* Main Status Title */}
        <div className="flex flex-col gap-2">
          <h1 className="text-slate-900 dark:text-slate-100 text-3xl font-bold leading-tight">
            Analyzing Your Document...
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-base font-normal">
            Running forensic checks on{' '}
            <span className="font-medium italic">
              {fileInfo?.name ?? file?.name}
            </span>
          </p>
        </div>

        {/* Low-power mode banner — §10.3 / Task 6.13 */}
        {capabilities?.tier === 'low' && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 flex items-start gap-3">
            <span className="material-symbols-outlined text-amber-500 mt-0.5">speed</span>
            <div>
              <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Low-Power Mode Active</p>
              <p className="text-sm text-amber-700 dark:text-amber-400">
                Your device has limited resources. Analysis will use reduced concurrency
                and inter-task delays to prevent overheating. Some intensive checks may be
                simplified to ensure smooth performance.
              </p>
            </div>
          </div>
        )}

        {/* Overall Progress Bar */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-end">
              <span className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Overall Progress
              </span>
              <span className="text-2xl font-bold text-primary">
                {progressPercent}%
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-3 rounded-full overflow-hidden">
              <div
                className="bg-primary h-full rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            {/* Page-level progress */}
            {pageProgress && (
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                <span className="material-symbols-outlined text-base text-primary">auto_stories</span>
                <span className="font-medium">
                  Page {pageProgress.current} of {pageProgress.total}
                </span>
              </div>
            )}
            {fileInfo && (
              <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400">
                <span>
                  {fileInfo.pageCount > 0
                    ? `${fileInfo.pageCount} pages · ${(fileInfo.size / 1024 / 1024).toFixed(1)} MB`
                    : `${(fileInfo.size / 1024 / 1024).toFixed(1)} MB`}
                </span>
                <span className="font-mono capitalize">{profile} scan</span>
              </div>
            )}
          </div>
        </div>

        {/* Capability Detection Results */}
        {capabilities && (
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-slate-900 dark:text-slate-100 text-lg font-bold mb-4">
              Device Capabilities
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div className="space-y-1">
                <p className="text-slate-500 dark:text-slate-400 font-medium">Device Tier</p>
                <p
                  className={`font-bold capitalize ${
                    capabilities.tier === 'high'
                      ? 'text-green-600'
                      : capabilities.tier === 'medium'
                        ? 'text-yellow-600'
                        : 'text-red-600'
                  }`}
                >
                  {capabilities.tier}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-slate-500 dark:text-slate-400 font-medium">CPU Cores</p>
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  {capabilities.hardwareConcurrency}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-slate-500 dark:text-slate-400 font-medium">Memory</p>
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  {capabilities.deviceMemoryGB
                    ? `${capabilities.deviceMemoryGB} GB`
                    : 'Unknown'}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-slate-500 dark:text-slate-400 font-medium">WebGL</p>
                <p
                  className={`font-bold ${capabilities.webgl ? 'text-green-600' : 'text-red-600'}`}
                >
                  {capabilities.webgl ? 'Available' : 'Unavailable'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Pipeline Step Tracker */}
        <StepTracker steps={steps} />

        {/* Scan Timeline */}
        <ScanTimeline entries={scanTimeline} />

        {/* Activity Log */}
        <ActivityLog entries={progress.activityLog} />

        {/* Footer Action */}
        <div className="flex justify-between items-center px-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Secure Scan Environment • AES-256 Encrypted
          </p>
          <button
            onClick={handleCancelRequest}
            className="text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-sm">cancel</span>
            Cancel Scan
          </button>
        </div>

        {/* Cancel Confirmation Dialog */}
        {showCancelConfirm && (
          <div
            className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-dialog-title"
            aria-describedby="cancel-dialog-desc"
            onKeyDown={(e) => {
              if (e.key === 'Escape') handleCancelDismiss();
            }}
          >
            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl p-6 max-w-sm w-full mx-4 space-y-4">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-amber-500 text-3xl" aria-hidden="true">warning</span>
                <h3 id="cancel-dialog-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">Cancel Analysis?</h3>
              </div>
              <p id="cancel-dialog-desc" className="text-sm text-slate-600 dark:text-slate-400">
                The analysis is still in progress. Cancelling will discard all results gathered so far.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  onClick={handleCancelDismiss}
                  autoFocus
                  className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  Continue Scan
                </button>
                <button
                  onClick={handleCancelConfirm}
                  className="px-4 py-2 text-sm font-semibold text-white bg-red-500 rounded-lg hover:bg-red-600 transition-colors"
                >
                  Cancel Scan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
