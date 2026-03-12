import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAnalysisStore } from '../stores/analysis-store';
import TamperGauge from '../components/TamperGauge';
import ConfidenceIndicator from '../components/ConfidenceIndicator';
import ScoreExplanationPanel from '../components/ScoreExplanation';
import FindingCard from '../components/FindingCard';
import ScanTimeline from '../components/ScanTimeline';
import { PDFViewer } from '../components/PDFViewer';
import { Card } from '../components/ui';
import { getModuleLabel } from '../lib/module-labels';
import { formatFileSize } from '../lib/file-validation';
import { getInterpretationDescription } from '../analysis/scoring/explainer';
import { downloadPDF, downloadJSON, type ReportData } from '../lib/report-generator';
import AnalyticsOptIn from '../components/AnalyticsOptIn';
import type { ModuleId, ModuleResult, OverlayData, ScoreInterpretation } from '../analysis/types';

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function ReportDashboard() {
  const navigate = useNavigate();
  const {
    file,
    fileInfo,
    fileHash,
    profile,
    status,
    tamperScore,
    moduleResults,
    findings,
    scanTimeline,
    scanId,
  } = useAnalysisStore();

  const [showTimeline, setShowTimeline] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);

  // Compute derived data (hooks must run unconditionally)
  const score = tamperScore ?? {
    value: 0,
    interpretation: 'likely_original' as ScoreInterpretation,
    confidence: 'low' as const,
    evidenceStrength: 'weak' as const,
    breakdown: [],
    topFindings: [],
    explanation: {
      userSummary: 'Analysis complete.',
      primarySignals: [],
      modulesRan: 0,
      modulesSkipped: 0,
      modulesFailed: 0,
    },
  };

  const sortedFindings = useMemo(() => {
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    return [...findings].sort(
      (a, b) =>
        (severityOrder[a.severity] ?? 5) - (severityOrder[b.severity] ?? 5)
    );
  }, [findings]);
  const topFindings = sortedFindings.slice(0, 5);

  // Collect all overlays from module results
  const allOverlays = useMemo(() => {
    const overlays: OverlayData[] = [];
    for (const result of moduleResults.values()) {
      if (result.status === 'success' && result.overlays) {
        overlays.push(...result.overlays);
      }
    }
    return overlays;
  }, [moduleResults]);

  const reportData: ReportData = useMemo(
    () => ({
      fileName: fileInfo?.name ?? file?.name ?? '',
      fileSize: fileInfo?.size ?? file?.size ?? 0,
      pageCount: fileInfo?.pageCount ?? 0,
      fileHash,
      scanId,
      profile,
      scanDate: new Date().toLocaleDateString(),
      tamperScore: score,
      findings,
      moduleResults,
    }),
    [file, fileInfo, fileHash, scanId, profile, tamperScore, findings, moduleResults]
  );

  // Redirect if no data
  if (status !== 'complete' || !file) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <span className="material-symbols-outlined text-6xl text-slate-300 dark:text-slate-600">
            assignment
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            No Results Available
          </h2>
          <p className="text-slate-500 dark:text-slate-400">
            Upload and analyze a PDF to see forensic results.
          </p>
          <Link
            to="/scan"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-lg hover:bg-primary/90 transition-colors"
          >
            Go to Upload
          </Link>
        </div>
      </div>
    );
  }

  const interpretationBadge = getInterpretationBadgeConfig(score.interpretation);

  return (
    <div className="flex-1 flex flex-col items-center py-6 md:py-10 px-4 md:px-6">
      <div className="flex flex-col max-w-[1200px] w-full gap-6 md:gap-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Forensic Analysis Report
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              Scan completed •{' '}
              {capitalize(profile)} Scan
              {fileHash && (
                <span className="hidden md:inline">
                  {' '}
                  • ID: {fileHash.substring(0, 8)}...
                </span>
              )}
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              to="/scan"
              className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <span className="material-symbols-outlined text-lg">add</span>
              New Scan
            </Link>
            <button
              onClick={() => downloadPDF(reportData)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-bold shadow-sm hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-lg">
                download
              </span>
              Download PDF
            </button>
          </div>
        </div>

        {/* Score + Key Findings Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Score Card */}
          <div className="xl:col-span-5 space-y-6">
            {/* Tamper Score */}
            <Card padding="lg">
              <div className="flex flex-col items-center gap-4">
                <TamperGauge
                  score={score.value}
                  interpretation={score.interpretation}
                  size="lg"
                />
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${interpretationBadge.classes}`}
                >
                  <span className="material-symbols-outlined text-sm">
                    {interpretationBadge.icon}
                  </span>
                  {interpretationBadge.label}
                </div>
                <h3 className="text-lg md:text-xl font-bold text-slate-900 dark:text-slate-100 text-center">
                  {getInterpretationDescription(score.interpretation)}
                </h3>
                <ConfidenceIndicator
                  confidence={score.confidence}
                  evidenceStrength={score.evidenceStrength}
                />
              </div>
            </Card>

            {/* Key Finding Summary Cards */}
            <div className="grid grid-cols-3 gap-3">
              {score.breakdown
                .filter((b) => b.score > 0.3)
                .slice(0, 3)
                .map((b) => {
                  const label = getModuleLabel(b.moduleId);
                  return (
                    <button
                      key={b.moduleId}
                      onClick={() =>
                        navigate(`/scan/report/${b.moduleId}`)
                      }
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-left hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md transition-all"
                    >
                      <div className="text-primary mb-2">
                        <span className="material-symbols-outlined text-xl">
                          {label.icon}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight">
                        {label.displayName}
                      </h4>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {b.score > 0.5
                          ? 'Anomalies detected'
                          : 'Minor indicators'}
                      </p>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Right: Score Explanation + Key Findings */}
          <div className="xl:col-span-7 space-y-6">
            <ScoreExplanationPanel explanation={score.explanation} />

            {/* Key Findings */}
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">
                  flag
                </span>
                Key Findings ({topFindings.filter((f) => f.severity !== 'info').length})
              </h2>
              {topFindings.length === 0 ? (
                <Card padding="md">
                  <div className="text-center py-8">
                    <span className="material-symbols-outlined text-4xl text-green-400 mb-2">
                      verified
                    </span>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No significant findings detected.
                    </p>
                  </div>
                </Card>
              ) : (
                <div className="space-y-3">
                  {topFindings.map((finding) => (
                    <FindingCard key={`${finding.severity}-${finding.title}-${finding.page ?? 'all'}`} finding={finding} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Document Information */}
        <Card padding="none">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between md:items-center gap-2">
            <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-lg">
                description
              </span>
              Document Information
            </h3>
            {fileHash && (
              <span className="text-xs text-slate-400 font-mono">
                SHA-256: {fileHash.substring(0, 16)}...
              </span>
            )}
          </div>
          <div className="p-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              <InfoField label="File Name" value={fileInfo?.name ?? file.name} />
              <InfoField
                label="File Size"
                value={formatFileSize(fileInfo?.size ?? file.size)}
              />
              <InfoField
                label="Page Count"
                value={`${fileInfo?.pageCount ?? 'Unknown'} Pages`}
              />
              <InfoField
                label="Profile"
                value={capitalize(profile)}
              />
            </div>
          </div>
        </Card>

        {/* Module Results Grid */}
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">
              grid_view
            </span>
            Module Results
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...moduleResults.entries()].map(([id, result]) => (
              <ModuleResultCard
                key={id}
                moduleId={id}
                result={result}
                onClick={() => navigate(`/scan/report/${id}`)}
              />
            ))}
          </div>
        </div>

        {/* Suspicious Region Viewer */}
        {(allOverlays.length > 0 || findings.some((f) => f.region)) && (
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">
                image_search
              </span>
              Suspicious Region Viewer
            </h2>
            <PDFViewer
              pageCount={fileInfo?.pageCount ?? 1}
              overlays={allOverlays}
              findings={findings.filter((f) => f.region)}
            />
          </div>
        )}

        {/* Scan Timeline - Collapsible */}
        <div>
          <button
            onClick={() => setShowTimeline(!showTimeline)}
            className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100 mb-4 hover:text-primary transition-colors"
            aria-expanded={showTimeline}
          >
            <span className="material-symbols-outlined text-primary">
              {showTimeline ? 'expand_less' : 'expand_more'}
            </span>
            Scan Timeline
          </button>
          {showTimeline && <ScanTimeline entries={scanTimeline} />}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row justify-center gap-3 pb-8">
          <Link
            to="/scan"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">add</span>
            Scan Another File
          </Link>
          <button
            onClick={() => downloadJSON(reportData)}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">
              data_object
            </span>
            Download JSON
          </button>
          <Link
            to="/scan/report/download"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-white rounded-lg text-sm font-bold shadow-sm hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-lg">
              download
            </span>
            Full Report Options
          </Link>
        </div>

        {/* Analytics Opt-In */}
        <div className="flex justify-center">
          <button
            onClick={() => setShowAnalytics(!showAnalytics)}
            className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500 hover:text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-sm">analytics</span>
            {showAnalytics ? 'Hide analytics settings' : 'Help improve TamperScan'}
          </button>
        </div>
        {showAnalytics && (
          <div className="flex justify-center">
            <AnalyticsOptIn onClose={() => setShowAnalytics(false)} />
          </div>
        )}
      </div>
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">
        {label}
      </p>
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">
        {value}
      </p>
    </div>
  );
}

function ModuleResultCard({
  moduleId,
  result,
  onClick,
}: {
  moduleId: ModuleId;
  result: ModuleResult;
  onClick: () => void;
}) {
  const label = getModuleLabel(moduleId);
  const moduleScore = Math.round(result.score * 100);

  return (
    <button
      onClick={onClick}
      className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:border-primary/30 dark:hover:border-primary/30 hover:shadow-md transition-all text-left w-full"
      aria-label={`${label.displayName} - ${result.status}, score ${moduleScore}`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="bg-slate-100 dark:bg-slate-800 w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-400">
            <span className="material-symbols-outlined text-lg">
              {label.icon}
            </span>
          </div>
          <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
            {label.displayName}
          </h4>
        </div>
        <ModuleStatusBadge status={result.status} />
      </div>
      {result.status === 'success' && (
        <div className="flex items-center gap-4">
          <div className="flex-1">
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  moduleScore > 50
                    ? 'bg-red-500'
                    : moduleScore > 20
                      ? 'bg-amber-500'
                      : 'bg-green-500'
                }`}
                style={{ width: `${moduleScore}%` }}
              />
            </div>
          </div>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {result.findings.length} finding
            {result.findings.length !== 1 ? 's' : ''}
          </span>
        </div>
      )}
      {result.status === 'failed' && result.error && (
        <p className="text-xs text-red-400 mt-1 truncate">{result.error}</p>
      )}
      {result.status === 'skipped' && (
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
          Skipped for this scan
        </p>
      )}
      <div className="mt-2 flex items-center gap-1 text-[10px] text-primary font-semibold">
        View details
        <span className="material-symbols-outlined text-xs">
          chevron_right
        </span>
      </div>
    </button>
  );
}

function ModuleStatusBadge({ status }: { status: ModuleResult['status'] }) {
  switch (status) {
    case 'success':
      return (
        <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400 text-xs font-bold">
          <span className="material-symbols-outlined text-sm">
            check_circle
          </span>
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 text-red-500 text-xs font-bold">
          <span className="material-symbols-outlined text-sm">error</span>
          Failed
        </span>
      );
    case 'skipped':
      return (
        <span className="inline-flex items-center gap-1 text-amber-500 text-xs font-bold">
          <span className="material-symbols-outlined text-sm">warning</span>
          Skipped
        </span>
      );
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function getInterpretationBadgeConfig(interpretation: ScoreInterpretation) {
  switch (interpretation) {
    case 'likely_original':
      return {
        classes:
          'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
        icon: 'check_circle',
        label: 'Likely Original',
      };
    case 'minor_edits':
      return {
        classes:
          'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
        icon: 'edit',
        label: 'Minor Edits',
      };
    case 'suspicious':
      return {
        classes:
          'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
        icon: 'warning',
        label: 'Suspicious',
      };
    case 'likely_tampered':
      return {
        classes:
          'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
        icon: 'error',
        label: 'Likely Tampered',
      };
    default: {
      const _exhaustive: never = interpretation;
      return _exhaustive;
    }
  }
}
