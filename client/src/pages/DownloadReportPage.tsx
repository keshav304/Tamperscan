import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAnalysisStore } from '../stores/analysis-store';
import { Card } from '../components/ui';
import TamperGauge from '../components/TamperGauge';
import {
  downloadJSON,
  downloadPDF,
  buildReportFilename,
  generateJSONReport,
  type ReportData,
} from '../lib/report-generator';
import { getInterpretationDescription } from '../analysis/scoring/explainer';
import { formatFileSize } from '../lib/file-validation';

type ReportFormat = 'pdf' | 'json';

export default function DownloadReportPage() {
  const {
    file,
    fileInfo,
    fileHash,
    scanId,
    profile,
    status,
    tamperScore,
    moduleResults,
    findings,
  } = useAnalysisStore();

  const [format, setFormat] = useState<ReportFormat>('pdf');
  const [downloading, setDownloading] = useState(false);

  const reportData: ReportData = useMemo(
    () => ({
      fileName: fileInfo?.name ?? file?.name ?? '',
      fileSize: fileInfo?.size ?? file?.size ?? 0,
      pageCount: fileInfo?.pageCount ?? 0,
      fileHash,
      scanId,
      profile,
      scanDate: new Date().toLocaleDateString(),
      tamperScore: tamperScore ?? undefined!,
      findings,
      moduleResults,
    }),
    [file, fileInfo, fileHash, scanId, profile, tamperScore, findings, moduleResults]
  );

  const previewJSON = useMemo(() => {
    if (format !== 'json' || !tamperScore) return null;
    const report = generateJSONReport(reportData as ReportData);
    return JSON.stringify(report, null, 2);
  }, [format, reportData, tamperScore]);

  // Redirect if no data
  if (status !== 'complete' || !file || !tamperScore) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <span className="material-symbols-outlined text-6xl text-slate-300 dark:text-slate-600">
            file_download_off
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            No Report Available
          </h2>
          <p className="text-slate-500 dark:text-slate-400">
            Complete a scan to generate a downloadable report.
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

  const filename = buildReportFilename(reportData.fileName, format);

  async function handleDownload() {
    setDownloading(true);
    try {
      if (format === 'json') {
        downloadJSON(reportData as ReportData);
      } else {
        downloadPDF(reportData as ReportData);
      }
    } catch (err) {
      console.error('Download error:', err);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col items-center py-6 md:py-10 px-4 md:px-6">
      <div className="flex flex-col max-w-[900px] w-full gap-6 md:gap-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Download Report
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              Export your forensic analysis as PDF or JSON
            </p>
          </div>
          <Link
            to="/scan/report"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">arrow_back</span>
            Back to Dashboard
          </Link>
        </div>

        {/* Score Summary */}
        <Card padding="lg">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <TamperGauge
              score={tamperScore.value}
              interpretation={tamperScore.interpretation}
              size="sm"
            />
            <div className="flex-1 text-center sm:text-left">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {getInterpretationDescription(tamperScore.interpretation)}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                {fileInfo?.name ?? file.name} •{' '}
                {formatFileSize(fileInfo?.size ?? file.size)} •{' '}
                {fileInfo?.pageCount ?? 0} pages
              </p>
              {fileHash && (
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-mono">
                  SHA-256: {fileHash.substring(0, 24)}...
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* Format Selection */}
        <div>
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-3">
            Report Format
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormatCard
              selected={format === 'pdf'}
              onSelect={() => setFormat('pdf')}
              title="PDF Report"
              description="Formatted report with cover page, score visualization, findings, and module summaries. Ideal for sharing."
              icon="picture_as_pdf"
            />
            <FormatCard
              selected={format === 'json'}
              onSelect={() => setFormat('json')}
              title="JSON Data"
              description="Machine-readable data export with all findings, scores, and both user and technical explanations."
              icon="data_object"
            />
          </div>
        </div>

        {/* Report Preview */}
        <Card padding="none">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-lg">
                preview
              </span>
              Report Preview
            </h3>
            <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
              {filename}
            </span>
          </div>
          <div className="p-6">
            {format === 'pdf' ? (
              <PDFPreview reportData={reportData} />
            ) : (
              <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4 max-h-96 overflow-auto">
                <pre className="text-xs text-slate-700 dark:text-slate-300 font-mono whitespace-pre-wrap">
                  {previewJSON?.substring(0, 3000)}
                  {(previewJSON?.length ?? 0) > 3000 && '\n\n... (truncated preview)'}
                </pre>
              </div>
            )}
          </div>
        </Card>

        {/* Report Contents Summary */}
        <Card padding="md">
          <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-lg">
              checklist
            </span>
            Report Contains
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-slate-600 dark:text-slate-400">
            <ReportContentItem icon="shield" label="Tamper Score & Interpretation" />
            <ReportContentItem icon="flag" label={`${findings.length} Finding${findings.length !== 1 ? 's' : ''} with Dual Explanations`} />
            <ReportContentItem icon="grid_view" label={`${moduleResults.size} Module Summaries`} />
            <ReportContentItem icon="fingerprint" label="SHA-256 File Fingerprint" />
            <ReportContentItem icon="description" label="Document Information" />
            <ReportContentItem icon="info" label="Analysis Disclaimer" />
          </div>
        </Card>

        {/* Download Button */}
        <div className="flex justify-center pb-8">
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-3 px-8 py-4 bg-primary text-white font-bold rounded-xl text-lg shadow-lg hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-2xl">
              {downloading ? 'hourglass_empty' : 'download'}
            </span>
            {downloading ? 'Generating...' : `Download ${format.toUpperCase()} Report`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Sub-Components ───────────────────────────────────────

function FormatCard({
  selected,
  onSelect,
  title,
  description,
  icon,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description: string;
  icon: string;
}) {
  return (
    <button
      onClick={onSelect}
      className={`p-5 rounded-xl border-2 text-left transition-all ${
        selected
          ? 'border-primary bg-primary/5 dark:bg-primary/10 shadow-md'
          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
      }`}
    >
      <div className="flex items-center gap-3 mb-2">
        <div
          className={`w-10 h-10 rounded-lg flex items-center justify-center ${
            selected
              ? 'bg-primary text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
          }`}
        >
          <span className="material-symbols-outlined">{icon}</span>
        </div>
        <h4 className="font-bold text-slate-900 dark:text-slate-100">
          {title}
        </h4>
        {selected && (
          <span className="material-symbols-outlined text-primary ml-auto">
            check_circle
          </span>
        )}
      </div>
      <p className="text-sm text-slate-500 dark:text-slate-400">{description}</p>
    </button>
  );
}

function PDFPreview({ reportData }: { reportData: ReportData }) {
  const score = reportData.tamperScore;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
      {/* Simulated cover page preview */}
      <div className="bg-slate-900 text-white rounded-lg p-4">
        <h4 className="text-lg font-bold">TamperScan</h4>
        <p className="text-slate-300 text-sm">Forensic Analysis Report</p>
      </div>
      <div className="text-center py-4">
        <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
          {score.value}
          <span className="text-sm text-slate-400">/100</span>
        </div>
        <p className="text-sm text-slate-500 mt-1">
          {score.explanation.userSummary}
        </p>
      </div>
      <div className="text-xs text-slate-400 dark:text-slate-500 space-y-1">
        <p>File: {reportData.fileName}</p>
        <p>Pages: {reportData.pageCount}</p>
        <p>Findings: {reportData.findings.length}</p>
        <p>Modules: {reportData.moduleResults.size}</p>
      </div>
      <div className="text-[10px] text-slate-400 dark:text-slate-500 italic border-t border-slate-100 dark:border-slate-800 pt-2">
        This is a simplified preview. The downloaded PDF includes full findings, module summaries,
        and score breakdown.
      </div>
    </div>
  );
}

function ReportContentItem({ icon, label }: { icon: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="material-symbols-outlined text-green-500 text-lg">
        {icon}
      </span>
      <span>{label}</span>
    </div>
  );
}
