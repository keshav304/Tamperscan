import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useFileUpload } from '../hooks/useFileUpload';
import { useCapabilities } from '../hooks/useCapabilities';
import { useAnalysisStore } from '../stores/analysis-store';
import { formatFileSize } from '../lib/file-validation';
import { loadPDF, getPDFInfo } from '../lib/pdf-utils';
import { computeFileHash } from '../analysis/file-hash';
import { getCachedScanResult, type CachedScanResult } from '../lib/cache';
import ProfileSelector from '../components/ProfileSelector';
import type { AnalysisProfile } from '../analysis/types';

export default function UploadPage() {
  const navigate = useNavigate();
  const {
    file,
    error,
    isDragging,
    isValidating,
    handleDrop,
    handleDragOver,
    handleDragEnter,
    handleDragLeave,
    handleFileSelect,
    openFilePicker,
    removeFile,
    inputRef,
  } = useFileUpload();

  const { detect, isDetecting } = useCapabilities();
  const store = useAnalysisStore();
  const [profile, setProfile] = useState<AnalysisProfile>('standard');
  const [startError, setStartError] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [cachedResult, setCachedResult] = useState<CachedScanResult | null>(null);

  // Quick page count check + cache lookup when file changes
  useEffect(() => {
    if (!file) {
      setPageCount(null);
      setCachedResult(null);
      return;
    }
    let cancelled = false;
    file.arrayBuffer().then(async (buf) => {
      try {
        const pdf = await loadPDF(buf);
        const info = await getPDFInfo(pdf);
        if (!cancelled) setPageCount(info.pageCount);
        pdf.destroy();
      } catch {
        if (!cancelled) setPageCount(null);
      }
      // Check cache for previous scan
      try {
        const hash = await computeFileHash(buf);
        if (!cancelled) {
          const cached = await getCachedScanResult(hash);
          setCachedResult(cached);
        }
      } catch {
        // Cache miss is fine
      }
    });
    return () => { cancelled = true; };
  }, [file]);

  const handleStartAnalysis = useCallback(async () => {
    if (!file) return;
    setStartError(null);

    try {
      // Set file and profile in store
      store.setFile(file);
      store.setFileInfo({ name: file.name, size: file.size, pageCount: pageCount ?? 0 });
      store.setProfile(profile);
      store.setStatus('detecting-capabilities');

      // Run Stage 0: Capability Detection
      const caps = await detect();
      store.setCapabilities(caps);

      // Navigate to processing page
      navigate('/scan/processing');
    } catch {
      setStartError('Failed to detect device capabilities. Please try again.');
      store.setStatus('idle');
    }
  }, [file, profile, store, detect, navigate]);

  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="max-w-2xl w-full flex flex-col gap-8">
        {/* Page Header */}
        <div className="text-center space-y-2">
          <h2 className="text-4xl font-black tracking-tight text-slate-900 dark:text-slate-100">PDF Forensic Analysis</h2>
          <p className="text-slate-500 dark:text-slate-400 text-lg">Examine metadata, hidden layers, and structural integrity.</p>
        </div>

        {/* Main Upload Card */}
        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl shadow-slate-200/50 dark:shadow-black/20 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-8">
            {/* Upload Zone */}
            <div className="relative group">
              <div
                role="button"
                tabIndex={0}
                onClick={openFilePicker}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openFilePicker(); }}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                className={`flex flex-col items-center justify-center gap-6 rounded-xl border-2 border-dashed px-6 py-16 transition-all cursor-pointer ${
                  isDragging
                    ? 'border-primary bg-primary/10'
                    : 'border-slate-300 dark:border-slate-600 bg-slate-50/50 dark:bg-slate-800/50 hover:border-primary/50 hover:bg-primary/5'
                }`}
              >
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center text-primary">
                  <span className="material-symbols-outlined text-4xl">upload_file</span>
                </div>
                <div className="flex flex-col items-center gap-2 text-center">
                  <p className="text-slate-900 dark:text-slate-100 text-xl font-bold">Drop your PDF here or click to upload</p>
                  <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">PDF only, 50MB limit</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); openFilePicker(); }}
                  className="mt-2 px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-sm shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
                >
                  Select File
                </button>
              </div>
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={handleFileSelect}
              />
            </div>

            {/* Validation Error */}
            {error && (
              <div className="mt-4 p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center gap-3">
                <span className="material-symbols-outlined text-red-500">error</span>
                <p className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
              </div>
            )}

            {/* Validating indicator */}
            {isValidating && (
              <div className="mt-4 p-4 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 flex items-center gap-3">
                <span className="material-symbols-outlined text-primary animate-spin">progress_activity</span>
                <p className="text-sm font-medium text-blue-700 dark:text-blue-400">Validating file...</p>
              </div>
            )}

            {/* Selected File Info */}
            {file && !error && (
              <div className="mt-8 space-y-6">
                <div className="flex flex-1 flex-col items-start justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-5 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-white dark:bg-slate-700 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-600 shadow-sm">
                      <span className="material-symbols-outlined text-primary">picture_as_pdf</span>
                    </div>
                    <div className="flex flex-col">
                      <p className="text-slate-900 dark:text-slate-100 text-base font-bold leading-tight">{file.name}</p>
                      <p className="text-slate-500 dark:text-slate-400 text-sm font-normal">
                        {formatFileSize(file.size)} • Ready to analyze
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={removeFile}
                      className="flex-1 sm:flex-none px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-sm font-bold rounded-lg hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400 transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {/* Previously Scanned Banner */}
                {cachedResult && (
                  <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 flex items-start gap-3">
                    <span className="material-symbols-outlined text-primary mt-0.5">history</span>
                    <div className="flex-1">
                      <p className="text-sm font-bold text-blue-800 dark:text-blue-300">Previously Scanned</p>
                      <p className="text-sm text-blue-700 dark:text-blue-400 mt-1">
                        This file was analyzed on{' '}
                        {new Date(cachedResult.timestamp).toLocaleDateString()} with a{' '}
                        <span className="font-semibold capitalize">{cachedResult.profile}</span> scan.
                        Tamper score: <span className="font-bold">{cachedResult.tamperScore}</span>,{' '}
                        {cachedResult.findingsCount} finding{cachedResult.findingsCount !== 1 ? 's' : ''}.
                      </p>
                      <p className="text-xs text-blue-600 dark:text-blue-500 mt-2">
                        You can re-scan to get updated results or choose a different scan profile.
                      </p>
                    </div>
                  </div>
                )}

                {/* Profile Selector */}
                <ProfileSelector selected={profile} onChange={setProfile} />

                {/* Large Document Warning */}
                {pageCount !== null && pageCount > 30 && (
                  <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 flex items-start gap-3">
                    <span className="material-symbols-outlined text-amber-500 mt-0.5">info</span>
                    <div>
                      <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Large document ({pageCount} pages)</p>
                      <p className="text-sm text-amber-700 dark:text-amber-400 mt-1">
                        Only a representative sample of pages will be analyzed for visual checks (OCR, image forensics).
                        Structural checks (metadata, fonts, revisions) will still cover all pages.
                      </p>
                    </div>
                  </div>
                )}

                {/* Start Error */}
                {startError && (
                  <div className="p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center gap-3">
                    <span className="material-symbols-outlined text-red-500">error</span>
                    <p className="text-sm font-medium text-red-700 dark:text-red-400">{startError}</p>
                  </div>
                )}

                {/* Start Analysis Button */}
                <button
                  type="button"
                  onClick={handleStartAnalysis}
                  disabled={isDetecting}
                  className="w-full px-6 py-3 bg-primary text-white text-base font-bold rounded-lg hover:bg-primary/90 transition-colors shadow-md shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isDetecting ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-xl">progress_activity</span>
                      Detecting capabilities...
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-xl">play_arrow</span>
                      Start Analysis
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Bottom Privacy Banner */}
          <div className="bg-slate-50 dark:bg-slate-800 px-8 py-4 border-t border-slate-200 dark:border-slate-700 flex items-center gap-3">
            <div className="text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px] font-bold">shield_with_heart</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm leading-relaxed">
              <span className="font-bold text-slate-800 dark:text-slate-200">Privacy First:</span> This tool analyzes documents entirely in your browser. Your file is never uploaded to any server.
            </p>
          </div>
        </div>

        {/* Secondary Info Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 opacity-80">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary">encrypted</span>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Encrypted Analysis</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">Local-only processing for maximum security.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary">troubleshoot</span>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Deep Scan</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">Detects hidden scripts and suspicious objects.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary">description</span>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Detailed Reports</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">Downloadable forensic integrity summaries.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
