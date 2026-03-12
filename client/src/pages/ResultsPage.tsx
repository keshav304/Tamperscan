import { Link } from 'react-router-dom';
import { useAnalysisStore } from '../stores/analysis-store';
import FindingCard from '../components/FindingCard';
import ScanTimeline from '../components/ScanTimeline';
import { getModuleLabel } from '../lib/module-labels';
import { formatFileSize } from '../lib/file-validation';
import type { ModuleId, ModuleResult } from '../analysis/types';

export default function ResultsPage() {
  const {
    file,
    fileInfo,
    fileHash,
    profile,
    status,
    moduleResults,
    findings,
    scanTimeline,
  } = useAnalysisStore();

  if (status !== 'complete' || !file) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <span className="material-symbols-outlined text-6xl text-slate-300">
            assignment
          </span>
          <h2 className="text-2xl font-bold text-slate-900">No Results Available</h2>
          <p className="text-slate-500">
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

  // Compute summary stats
  const successModules = [...moduleResults.values()].filter(
    (r) => r.status === 'success'
  );
  const failedModules = [...moduleResults.values()].filter(
    (r) => r.status === 'failed'
  );
  const skippedModules = [...moduleResults.values()].filter(
    (r) => r.status === 'skipped'
  );

  // Sort findings by severity
  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  const sortedFindings = [...findings].sort(
    (a, b) =>
      (severityOrder[a.severity] ?? 5) - (severityOrder[b.severity] ?? 5)
  );

  // Compute a basic preliminary score (Phase 4 will implement the full scoring engine)
  const avgScore =
    successModules.length > 0
      ? successModules.reduce((s, r) => s + r.score * (r.confidence || 0.5), 0) /
        successModules.reduce((s, r) => s + (r.confidence || 0.5), 0)
      : 0;
  const preliminaryScore = Math.round(avgScore * 100);
  const scoreDetails = getScoreDetails(preliminaryScore);
  const scoreLabel = scoreDetails.label;
  const scoreColor = scoreDetails.color;

  return (
    <div className="flex-1 flex flex-col items-center py-10 px-6">
      <div className="flex flex-col max-w-[1000px] w-full gap-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Forensic Analysis Report
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Scan completed • {profile.charAt(0).toUpperCase() + profile.slice(1)} Scan
            </p>
          </div>
          <Link
            to="/scan"
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-bold shadow-sm hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-lg">add</span>
            Scan Another File
          </Link>
        </div>

        {/* Score Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-sm">
          <div className="flex flex-col md:flex-row items-center gap-8">
            {/* Score Gauge */}
            <div className="relative flex items-center justify-center h-40 w-40 shrink-0">
              <svg className="h-40 w-40 transform -rotate-90">
                <circle
                  className="text-slate-100"
                  cx="80"
                  cy="80"
                  fill="transparent"
                  r="70"
                  stroke="currentColor"
                  strokeWidth="12"
                />
                <circle
                  className={scoreColor}
                  cx="80"
                  cy="80"
                  fill="transparent"
                  r="70"
                  stroke="currentColor"
                  strokeDasharray="440"
                  strokeDashoffset={440 - (440 * preliminaryScore) / 100}
                  strokeWidth="12"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-4xl font-black text-slate-900">
                  {preliminaryScore}
                </span>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-tighter">
                  / 100
                </span>
              </div>
            </div>
            <div className="flex-1 text-center md:text-left">
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3 ${scoreDetails.badgeClasses}`}
              >
                <span className="material-symbols-outlined text-sm">
                  {preliminaryScore > 40 ? 'warning' : 'check_circle'}
                </span>
                {scoreLabel}
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-2">
                {scoreDetails.description}
              </h3>
              <p className="text-slate-500 text-sm leading-relaxed max-w-md">
                {successModules.length} of {moduleResults.size} checks ran
                successfully.
                {skippedModules.length > 0 &&
                  ` ${skippedModules.length} skipped.`}
                {failedModules.length > 0 &&
                  ` ${failedModules.length} failed.`}
              </p>
            </div>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
          <span className="material-symbols-outlined text-blue-500 mt-0.5">info</span>
          <p className="text-xs text-blue-700 leading-relaxed">
            <strong>Disclaimer:</strong> This analysis provides automated
            indicators of possible tampering. It is not a definitive
            authenticity certification. Manual expert review may still be
            required.
          </p>
        </div>

        {/* Key Findings */}
        <div>
          <h2 className="text-xl font-bold text-slate-900 mb-4">
            Key Findings ({sortedFindings.filter((f) => f.severity !== 'info').length})
          </h2>
          {sortedFindings.filter((f) => f.severity !== 'info').length === 0 ? (
            <p className="text-slate-400">No findings to display.</p>
          ) : (
            <div className="space-y-3">
              {sortedFindings.filter((f) => f.severity !== 'info').map((finding, i) => (
                <FindingCard key={i} finding={finding} />
              ))}
            </div>
          )}
        </div>

        {/* Document Overview */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
            <h3 className="font-bold text-slate-900">Document Overview</h3>
            {fileHash && (
              <span className="text-xs text-slate-400 font-mono">
                SHA-256: {fileHash.substring(0, 12)}...
              </span>
            )}
          </div>
          <div className="p-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  File Name
                </p>
                <p className="text-sm font-semibold text-slate-700 truncate">
                  {fileInfo?.name ?? file.name}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  File Size
                </p>
                <p className="text-sm font-semibold text-slate-700">
                  {formatFileSize(fileInfo?.size ?? file.size)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Page Count
                </p>
                <p className="text-sm font-semibold text-slate-700">
                  {fileInfo?.pageCount ?? 'Unknown'} Pages
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Profile
                </p>
                <p className="text-sm font-semibold text-slate-700 capitalize">
                  {profile}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Module Results Grid */}
        <div>
          <h2 className="text-xl font-bold text-slate-900 mb-4">
            Module Results
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...moduleResults.entries()].map(([id, result]) => (
              <ModuleCard key={id} moduleId={id} result={result} />
            ))}
          </div>
        </div>

        {/* Scan Timeline */}
        <ScanTimeline entries={scanTimeline} />

        {/* Footer Actions */}
        <div className="flex justify-center gap-4 pb-8">
          <Link
            to="/scan"
            className="inline-flex items-center gap-2 px-6 py-3 bg-white border border-slate-200 rounded-lg text-sm font-bold shadow-sm hover:bg-slate-50 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">add</span>
            Scan Another File
          </Link>
        </div>
      </div>
    </div>
  );
}

function ModuleCard({
  moduleId,
  result,
}: {
  moduleId: ModuleId;
  result: ModuleResult;
}) {
  const label = getModuleLabel(moduleId);
  const moduleScore = Math.round(result.score * 100);

  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:border-slate-300 transition-colors">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="bg-slate-100 w-8 h-8 rounded-lg flex items-center justify-center text-slate-600">
            <span className="material-symbols-outlined text-lg">
              {label.icon}
            </span>
          </div>
          <h4 className="font-bold text-slate-900 text-sm">
            {label.displayName}
          </h4>
        </div>
        <ModuleStatusBadge status={result.status} />
      </div>
      {result.status === 'success' && (
        <div className="flex items-center gap-4">
          <div className="flex-1">
            <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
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
          <span className="text-xs font-bold text-slate-500">
            {result.findings.length} finding{result.findings.length !== 1 ? 's' : ''}
          </span>
        </div>
      )}
      {result.status === 'failed' && result.error && (
        <p className="text-xs text-red-400 mt-1 truncate">{result.error}</p>
      )}
      {result.status === 'skipped' && (
        <p className="text-xs text-slate-400 mt-1">
          Not available in this phase
        </p>
      )}
    </div>
  );
}

function ModuleStatusBadge({
  status,
}: {
  status: ModuleResult['status'];
}) {
  switch (status) {
    case 'success':
      return (
        <span className="inline-flex items-center gap-1 text-green-600 text-xs font-bold">
          <span className="material-symbols-outlined text-sm">check_circle</span>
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
      return (
        <span className="inline-flex items-center gap-1 text-slate-400 text-xs font-bold">
          {String(_exhaustive)}
        </span>
      );
    }
  }
}

function getScoreDetails(score: number): {
  label: string;
  color: string;
  badgeClasses: string;
  description: string;
} {
  if (score <= 20) return {
    label: 'Likely Original',
    color: 'text-green-500',
    badgeClasses: 'bg-green-100 text-green-700',
    description: 'No significant signs of tampering detected.',
  };
  if (score <= 40) return {
    label: 'Minor Edits',
    color: 'text-yellow-500',
    badgeClasses: 'bg-yellow-100 text-yellow-700',
    description: 'Some editing indicators detected.',
  };
  if (score <= 70) return {
    label: 'Suspicious',
    color: 'text-amber-500',
    badgeClasses: 'bg-amber-100 text-amber-700',
    description: 'Multiple indicators of possible tampering found.',
  };
  return {
    label: 'Likely Tampered',
    color: 'text-red-500',
    badgeClasses: 'bg-red-100 text-red-700',
    description: 'Strong evidence of document manipulation detected.',
  };
}
