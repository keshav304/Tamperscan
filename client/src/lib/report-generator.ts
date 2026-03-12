/**
 * Report Generator — Phase 7
 *
 * Produces JSON and PDF forensic reports with dual-explanation content.
 * Reports include cover page, tamper score, findings, module summaries,
 * file fingerprint, and analysis disclaimer per §7.9, §8.2.6.
 */
import { jsPDF } from 'jspdf';
import type {
  AnalysisProfile,
  Finding,
  ModuleId,
  ModuleResult,
  ModuleScoreBreakdown,
  TamperScore,
} from '../analysis/types';
import { ANALYSIS_DISCLAIMER } from '../analysis/scoring/explainer';
import { moduleLabels } from './module-labels';

// ── Types ──────────────────────────────────────────────

export interface ReportData {
  fileName: string;
  fileSize: number;
  pageCount: number;
  fileHash: string | null;
  scanId: string | null;
  profile: AnalysisProfile;
  scanDate: string;
  tamperScore: TamperScore;
  findings: Finding[];
  moduleResults: Map<ModuleId, ModuleResult>;
}

export interface JSONReport {
  meta: {
    generator: string;
    version: string;
    generatedAt: string;
    scanId: string | null;
    disclaimer: string;
  };
  document: {
    fileName: string;
    fileSize: number;
    pageCount: number;
    sha256: string | null;
    profile: AnalysisProfile;
    scanDate: string;
  };
  score: {
    value: number;
    interpretation: string;
    confidence: string;
    evidenceStrength: string;
    explanation: {
      userSummary: string;
      primarySignals: string[];
      modulesRan: number;
      modulesSkipped: number;
      modulesFailed: number;
    };
    breakdown: ModuleScoreBreakdown[];
  };
  findings: Array<{
    severity: string;
    title: string;
    userExplanation: string;
    technicalExplanation: string;
    page?: number;
    evidence?: string;
  }>;
  modules: Array<{
    moduleId: string;
    displayName: string;
    status: string;
    score: number;
    confidence: number;
    findingsCount: number;
    executionTimeMs: number;
    error?: string;
  }>;
}

// ── Report filename ──────────────────────────────────

function sanitizeFilename(name: string): string {
  return name
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .substring(0, 60);
}

function getTimestamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function buildReportFilename(
  docName: string,
  format: 'pdf' | 'json'
): string {
  const safe = sanitizeFilename(docName);
  const ts = getTimestamp();
  return `TamperScan_Report_${safe}_${ts}.${format}`;
}

// ── JSON Export ─────────────────────────────────────────

export function generateJSONReport(data: ReportData): JSONReport {
  const modules: JSONReport['modules'] = [];

  for (const [id, result] of data.moduleResults) {
    const label = moduleLabels[id];
    modules.push({
      moduleId: id,
      displayName: label?.displayName ?? id,
      status: result.status,
      score: Math.round(result.score * 100),
      confidence: Math.round(result.confidence * 100),
      findingsCount: result.findings.length,
      executionTimeMs: result.executionTimeMs,
      error: result.error,
    });
  }

  return {
    meta: {
      generator: 'TamperScan',
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      scanId: data.scanId,
      disclaimer: ANALYSIS_DISCLAIMER,
    },
    document: {
      fileName: data.fileName,
      fileSize: data.fileSize,
      pageCount: data.pageCount,
      sha256: data.fileHash,
      profile: data.profile,
      scanDate: data.scanDate,
    },
    score: {
      value: data.tamperScore.value,
      interpretation: data.tamperScore.interpretation,
      confidence: data.tamperScore.confidence,
      evidenceStrength: data.tamperScore.evidenceStrength,
      explanation: { ...data.tamperScore.explanation },
      breakdown: data.tamperScore.breakdown,
    },
    findings: data.findings.map((f) => ({
      severity: f.severity,
      title: f.title,
      userExplanation: f.userExplanation,
      technicalExplanation: f.technicalExplanation,
      page: f.page,
      evidence: f.evidence,
    })),
    modules,
  };
}

export function downloadJSON(data: ReportData): void {
  const report = generateJSONReport(data);
  const json = JSON.stringify(report, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  triggerDownload(blob, buildReportFilename(data.fileName, 'json'));
}

// ── PDF Export ──────────────────────────────────────────

const PAGE_W = 210; // A4 width mm
const MARGIN = 20;
const CONTENT_W = PAGE_W - 2 * MARGIN;

function addPageFooter(doc: jsPDF, pageNum: number) {
  const h = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.setTextColor(160);
  doc.text(
    `TamperScan Forensic Report — Page ${pageNum}`,
    PAGE_W / 2,
    h - 10,
    { align: 'center' }
  );
}

function ensureSpace(doc: jsPDF, y: number, needed: number, pageNum: { n: number }): number {
  const maxY = doc.internal.pageSize.getHeight() - 25;
  if (y + needed > maxY) {
    addPageFooter(doc, pageNum.n);
    doc.addPage();
    pageNum.n++;
    return MARGIN + 5;
  }
  return y;
}

export function generatePDFReport(data: ReportData): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageNum = { n: 1 };

  // ── Cover Page ──────────────────────────────────
  doc.setFillColor(17, 24, 39); // slate-900
  doc.rect(0, 0, PAGE_W, 60, 'F');

  // Title
  doc.setTextColor(255);
  doc.setFontSize(24);
  doc.setFont('helvetica', 'bold');
  doc.text('TamperScan', MARGIN, 28);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text('Forensic Analysis Report', MARGIN, 38);

  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, MARGIN, 50);

  // Score circle area
  let y = 75;
  doc.setTextColor(50);

  // Score
  const scoreColor = getScoreRGB(data.tamperScore.value);
  doc.setFillColor(...scoreColor);
  doc.circle(PAGE_W / 2, y + 12, 18, 'F');
  doc.setTextColor(255);
  doc.setFontSize(28);
  doc.setFont('helvetica', 'bold');
  doc.text(String(data.tamperScore.value), PAGE_W / 2, y + 15, { align: 'center' });
  doc.setFontSize(8);
  doc.text('/100', PAGE_W / 2, y + 22, { align: 'center' });

  y += 40;

  // Interpretation
  doc.setTextColor(50);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  const interpLabel = formatInterpretation(data.tamperScore.interpretation);
  doc.text(interpLabel, PAGE_W / 2, y, { align: 'center' });

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const summaryLines = doc.splitTextToSize(
    data.tamperScore.explanation.userSummary,
    CONTENT_W
  ) as string[];
  doc.text(summaryLines, PAGE_W / 2, y, { align: 'center' });
  y += summaryLines.length * 5 + 5;

  // Confidence + evidence
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(
    `Confidence: ${data.tamperScore.confidence.toUpperCase()} | Evidence: ${data.tamperScore.evidenceStrength.toUpperCase()}`,
    PAGE_W / 2,
    y,
    { align: 'center' }
  );
  y += 12;

  // Document info
  doc.setDrawColor(220);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  y += 8;

  doc.setTextColor(50);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Document Information', MARGIN, y);
  y += 7;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const docInfo: [string, string][] = [
    ['File Name', data.fileName],
    ['File Size', formatBytes(data.fileSize)],
    ['Page Count', String(data.pageCount)],
    ['Profile', data.profile.charAt(0).toUpperCase() + data.profile.slice(1)],
    ['Scan Date', data.scanDate],
    ['SHA-256', data.fileHash ?? 'Not computed'],
  ];
  for (const [label, value] of docInfo) {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label}:`, MARGIN, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, MARGIN + 35, y);
    y += 5;
  }
  y += 5;

  // Disclaimer box
  doc.setFillColor(250, 250, 250);
  doc.setDrawColor(200);
  const disclaimerLines: string[] = doc.splitTextToSize(ANALYSIS_DISCLAIMER, CONTENT_W - 10) as string[];
  const disclaimerH = disclaimerLines.length * 4.5 + 10;
  doc.roundedRect(MARGIN, y, CONTENT_W, disclaimerH, 2, 2, 'FD');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(120);
  doc.text('DISCLAIMER', MARGIN + 5, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(disclaimerLines, MARGIN + 5, y + 10);

  addPageFooter(doc, pageNum.n);

  // ── Findings Page ───────────────────────────────
  doc.addPage();
  pageNum.n++;
  y = MARGIN;

  doc.setTextColor(50);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Findings', MARGIN, y + 5);
  y += 14;

  if (data.findings.length === 0) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('No significant findings detected.', MARGIN, y);
    y += 10;
  } else {
    const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    const sorted = [...data.findings].sort(
      (a, b) => (severityOrder[a.severity] ?? 5) - (severityOrder[b.severity] ?? 5)
    );

    for (const finding of sorted) {
      y = ensureSpace(doc, y, 35, pageNum);

      // Severity badge
      const sevColor = getSeverityRGB(finding.severity);
      doc.setFillColor(...sevColor);
      doc.roundedRect(MARGIN, y - 3, 18, 5, 1, 1, 'F');
      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255);
      doc.text(finding.severity.toUpperCase(), MARGIN + 9, y, { align: 'center' });

      // Title
      doc.setTextColor(30);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(finding.title, MARGIN + 22, y);
      if (finding.page) {
        doc.setFontSize(8);
        doc.setTextColor(130);
        doc.text(`Page ${finding.page}`, PAGE_W - MARGIN, y, { align: 'right' });
      }
      y += 6;

      // User explanation
      doc.setTextColor(60);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      const userLines = doc.splitTextToSize(finding.userExplanation, CONTENT_W - 5) as string[];
      doc.text(userLines, MARGIN + 2, y);
      y += userLines.length * 4.5 + 2;

      // Technical explanation
      doc.setFillColor(245, 245, 245);
      const techLines = doc.splitTextToSize(
        `Technical: ${finding.technicalExplanation}`,
        CONTENT_W - 12
      ) as string[];
      const techH = techLines.length * 4 + 6;
      y = ensureSpace(doc, y, techH + 2, pageNum);
      doc.roundedRect(MARGIN + 2, y - 2, CONTENT_W - 4, techH, 1, 1, 'F');
      doc.setFontSize(7.5);
      doc.setTextColor(90);
      doc.text(techLines, MARGIN + 5, y + 2);
      y += techH + 5;

      // Separator
      doc.setDrawColor(230);
      doc.line(MARGIN, y, PAGE_W - MARGIN, y);
      y += 5;
    }
  }

  addPageFooter(doc, pageNum.n);

  // ── Module Summaries Page ────────────────────────
  doc.addPage();
  pageNum.n++;
  y = MARGIN;

  doc.setTextColor(50);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Module Summaries', MARGIN, y + 5);
  y += 14;

  // Table header
  doc.setFillColor(240, 240, 240);
  doc.rect(MARGIN, y - 4, CONTENT_W, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(80);
  doc.text('Module', MARGIN + 2, y);
  doc.text('Status', MARGIN + 70, y);
  doc.text('Score', MARGIN + 100, y);
  doc.text('Findings', MARGIN + 125, y);
  doc.text('Time', MARGIN + 150, y);
  y += 6;

  for (const [id, result] of data.moduleResults) {
    y = ensureSpace(doc, y, 7, pageNum);

    const label = moduleLabels[id];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(50);
    doc.text(label?.displayName ?? id, MARGIN + 2, y);

    // Status indicator
    const statusColor = getStatusRGB(result.status);
    doc.setTextColor(...statusColor);
    doc.setFont('helvetica', 'bold');
    doc.text(result.status.toUpperCase(), MARGIN + 70, y);

    doc.setTextColor(50);
    doc.setFont('helvetica', 'normal');
    doc.text(
      result.status === 'success' ? `${Math.round(result.score * 100)}%` : '—',
      MARGIN + 100,
      y
    );
    doc.text(String(result.findings.length), MARGIN + 125, y);
    doc.text(`${result.executionTimeMs}ms`, MARGIN + 150, y);
    y += 5.5;
  }

  y += 8;

  // Score breakdown
  y = ensureSpace(doc, y, 30, pageNum);
  doc.setTextColor(50);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Score Breakdown', MARGIN, y);
  y += 8;

  doc.setFillColor(240, 240, 240);
  doc.rect(MARGIN, y - 4, CONTENT_W, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(80);
  doc.text('Module', MARGIN + 2, y);
  doc.text('Weight', MARGIN + 80, y);
  doc.text('Eff. Weight', MARGIN + 110, y);
  doc.text('Score', MARGIN + 145, y);
  y += 6;

  for (const b of data.tamperScore.breakdown) {
    y = ensureSpace(doc, y, 7, pageNum);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(50);
    doc.text(b.displayName, MARGIN + 2, y);
    doc.text(`${(b.weight * 100).toFixed(0)}%`, MARGIN + 80, y);
    doc.text(`${(b.effectiveWeight * 100).toFixed(1)}%`, MARGIN + 110, y);
    doc.text(b.status === 'success' ? `${b.score}%` : '—', MARGIN + 145, y);
    y += 5.5;
  }

  addPageFooter(doc, pageNum.n);

  return doc;
}

export function downloadPDF(data: ReportData): void {
  const doc = generatePDFReport(data);
  doc.save(buildReportFilename(data.fileName, 'pdf'));
}

// ── Helpers ─────────────────────────────────────────────

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatInterpretation(interp: string): string {
  switch (interp) {
    case 'likely_original':
      return 'Likely Original';
    case 'minor_edits':
      return 'Minor Edits Detected';
    case 'suspicious':
      return 'Suspicious';
    case 'likely_tampered':
      return 'Likely Tampered';
    default:
      return interp;
  }
}

function getScoreRGB(score: number): [number, number, number] {
  if (score <= 20) return [34, 197, 94]; // green
  if (score <= 40) return [234, 179, 8]; // yellow
  if (score <= 70) return [249, 115, 22]; // orange
  return [239, 68, 68]; // red
}

function getSeverityRGB(severity: string): [number, number, number] {
  switch (severity) {
    case 'critical':
      return [220, 38, 38];
    case 'high':
      return [239, 68, 68];
    case 'medium':
      return [249, 115, 22];
    case 'low':
      return [234, 179, 8];
    default:
      return [148, 163, 184]; // info
  }
}

function getStatusRGB(status: string): [number, number, number] {
  switch (status) {
    case 'success':
      return [34, 197, 94];
    case 'failed':
      return [239, 68, 68];
    default:
      return [234, 179, 8]; // skipped
  }
}
