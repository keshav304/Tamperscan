import { useState, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAnalysisStore } from '../stores/analysis-store';
import TamperGauge from '../components/TamperGauge';
import FindingCard from '../components/FindingCard';
import { PDFViewer } from '../components/PDFViewer';
import { Card } from '../components/ui';
import { getModuleLabel } from '../lib/module-labels';
import type { ModuleId, ScoreInterpretation } from '../analysis/types';

export default function ModuleDetailPage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const { moduleResults, tamperScore, fileInfo } = useAnalysisStore();
  const [viewMode, setViewMode] = useState<'user' | 'technical'>('user');

  const id = moduleId as ModuleId;
  const result = moduleResults.get(id);
  const label = id ? getModuleLabel(id) : null;

  // Get module breakdown from tamper score
  const breakdown = tamperScore?.breakdown.find((b) => b.moduleId === id);

  // Module-specific overlays
  const moduleOverlays = useMemo(() => {
    if (!result?.overlays) return [];
    return result.overlays;
  }, [result]);

  if (!result || !label) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <span className="material-symbols-outlined text-6xl text-slate-300 dark:text-slate-600">
            search_off
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Module Not Found
          </h2>
          <p className="text-slate-500 dark:text-slate-400">
            The requested module &quot;{moduleId}&quot; was not found in this analysis.
          </p>
          <Link
            to="/scan/report"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-lg hover:bg-primary/90 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">
              arrow_back
            </span>
            Back to Report
          </Link>
        </div>
      </div>
    );
  }

  const moduleScore = Math.round(result.score * 100);
  const interpretation: ScoreInterpretation =
    moduleScore <= 20
      ? 'likely_original'
      : moduleScore <= 40
        ? 'minor_edits'
        : moduleScore <= 70
          ? 'suspicious'
          : 'likely_tampered';

  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  const sortedFindings = [...result.findings].sort(
    (a, b) =>
      (severityOrder[a.severity] ?? 5) - (severityOrder[b.severity] ?? 5)
  );

  return (
    <div className="flex-1 flex flex-col items-center py-6 md:py-10 px-4 md:px-6">
      <div className="flex flex-col max-w-[1000px] w-full gap-6 md:gap-8">
        {/* Back navigation */}
        <Link
          to="/scan/report"
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-primary transition-colors self-start"
        >
          <span className="material-symbols-outlined text-base">
            arrow_back
          </span>
          Back to Report
        </Link>

        {/* Module Header */}
        <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-6">
          <div className="bg-primary/10 dark:bg-primary/20 w-14 h-14 rounded-xl flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-3xl text-primary">
              {label.icon}
            </span>
          </div>
          <div className="flex-1">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {label.displayName}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              {label.description}
            </p>
          </div>
          {/* View toggle */}
          <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-1 self-start">
            <button
              onClick={() => setViewMode('user')}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${
                viewMode === 'user'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              User View
            </button>
            <button
              onClick={() => setViewMode('technical')}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${
                viewMode === 'technical'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              Technical View
            </button>
          </div>
        </div>

        {/* Score + Status */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Module Score Gauge */}
          <Card padding="lg" className="flex flex-col items-center">
            <TamperGauge
              score={moduleScore}
              interpretation={interpretation}
              size="sm"
            />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2 uppercase tracking-wider">
              Module Score
            </p>
          </Card>

          {/* Confidence */}
          <Card padding="lg" className="flex flex-col justify-center">
            <div className="space-y-3">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Confidence
                </p>
                <p className="text-lg font-bold text-slate-900 dark:text-slate-100 capitalize">
                  {(result.confidence * 100).toFixed(0)}%
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Weight
                </p>
                <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {breakdown
                    ? `${(breakdown.effectiveWeight * 100).toFixed(1)}%`
                    : 'N/A'}
                </p>
              </div>
            </div>
          </Card>

          {/* Execution info */}
          <Card padding="lg" className="flex flex-col justify-center">
            <div className="space-y-3">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Status
                </p>
                <StatusBadge status={result.status} />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Execution Time
                </p>
                <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {result.executionTimeMs < 1000
                    ? `${result.executionTimeMs}ms`
                    : `${(result.executionTimeMs / 1000).toFixed(1)}s`}
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Findings */}
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">
            Findings ({sortedFindings.length})
          </h2>
          {sortedFindings.length === 0 ? (
            <Card padding="md">
              <div className="text-center py-8">
                <span className="material-symbols-outlined text-4xl text-green-400 mb-2">
                  verified
                </span>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No anomalies detected by this module.
                </p>
              </div>
            </Card>
          ) : viewMode === 'user' ? (
            <div className="space-y-3">
              {sortedFindings.map((finding, i) => (
                <FindingCard key={i} finding={finding} />
              ))}
            </div>
          ) : (
            /* Technical view - table format */
            <Card padding="none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                      <th className="text-left p-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        Severity
                      </th>
                      <th className="text-left p-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        Finding
                      </th>
                      <th className="text-left p-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        Page
                      </th>
                      <th className="text-left p-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        Technical Detail
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedFindings.map((f, i) => (
                      <tr
                        key={i}
                        className="border-b border-slate-100 dark:border-slate-800 last:border-0"
                      >
                        <td className="p-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${getSeverityClasses(f.severity)}`}
                          >
                            {f.severity}
                          </span>
                        </td>
                        <td className="p-4 font-medium text-slate-900 dark:text-slate-100">
                          {f.title}
                        </td>
                        <td className="p-4 text-slate-500 font-mono text-xs">
                          {f.page ?? '—'}
                        </td>
                        <td className="p-4 text-slate-600 dark:text-slate-400 font-mono text-xs max-w-xs truncate">
                          {f.technicalExplanation}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>

        {/* PDF Viewer with module-specific overlays */}
        {moduleOverlays.length > 0 && (
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">
              Affected Regions
            </h2>
            <PDFViewer
              pageCount={fileInfo?.pageCount ?? 1}
              overlays={moduleOverlays}
              findings={result.findings.filter((f) => f.region)}
            />
          </div>
        )}

        {/* Raw data (technical view only) */}
        {viewMode === 'technical' && result.raw && Object.keys(result.raw).length > 0 && (
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">
              Raw Module Data
            </h2>
            <Card padding="md">
              <pre className="text-xs font-mono text-slate-600 dark:text-slate-400 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
                {JSON.stringify(result.raw, null, 2)}
              </pre>
            </Card>
          </div>
        )}

        {/* Back button */}
        <div className="flex justify-center pb-8">
          <Link
            to="/scan/report"
            className="inline-flex items-center gap-2 px-6 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">
              arrow_back
            </span>
            Back to Full Report
          </Link>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const config =
    status === 'success'
      ? { text: 'Success', classes: 'text-green-600 dark:text-green-400' }
      : status === 'failed'
        ? { text: 'Failed', classes: 'text-red-500' }
        : { text: 'Skipped', classes: 'text-amber-500' };

  return (
    <span className={`text-lg font-bold capitalize ${config.classes}`}>
      {config.text}
    </span>
  );
}

function getSeverityClasses(severity: string): string {
  switch (severity) {
    case 'critical':
      return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400';
    case 'high':
      return 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400';
    case 'medium':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
    case 'low':
      return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400';
    default:
      return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';
  }
}
