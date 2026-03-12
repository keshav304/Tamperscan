/**
 * Privacy-Safe Anonymous Analytics — §15.5
 *
 * Opt-in only. Collects zero document content.
 * Sends only aggregate performance/device metadata.
 */
import type { AnalysisProfile, ModuleId, ModuleResult } from '../analysis/types';

// ── Configuration ───────────────────────────────────────

const ANALYTICS_OPT_IN_KEY = 'tamperscan_analytics_optin';

/** Data that is safe to collect per §15.5 */
export interface AnalyticsEvent {
  eventType: 'scan_completed';
  scanDurationSeconds: number;
  pageCount: number;
  fileSizeBucket: string;
  browser: string;
  os: string;
  deviceTier: 'low' | 'medium' | 'high';
  profile: AnalysisProfile;
  modulesRan: number;
  modulesSkipped: number;
  modulesFailed: number;
  tamperScoreBand: string;
}

/** Fields that are NEVER collected per §15.5 */
// - File name, file content, file hash
// - Metadata content (title, author, etc.)
// - Finding details
// - Page images or text
// - IP address (privacy-preserving service handles this)

// ── Opt-In Management ───────────────────────────────────

export function isAnalyticsOptedIn(): boolean {
  try {
    return localStorage.getItem(ANALYTICS_OPT_IN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAnalyticsOptIn(optedIn: boolean): void {
  try {
    if (optedIn) {
      localStorage.setItem(ANALYTICS_OPT_IN_KEY, 'true');
    } else {
      localStorage.removeItem(ANALYTICS_OPT_IN_KEY);
    }
  } catch {
    // localStorage unavailable
  }
}

// ── File Size Bucketing ──────────────────────────────────

function getFileSizeBucket(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb <= 1) return '0-1MB';
  if (mb <= 5) return '1-5MB';
  if (mb <= 20) return '5-20MB';
  if (mb <= 50) return '20-50MB';
  return '50MB+';
}

// ── Score Banding ────────────────────────────────────────

function getScoreBand(score: number): string {
  if (score <= 20) return 'low';
  if (score <= 40) return 'moderate-low';
  if (score <= 70) return 'moderate-high';
  return 'high';
}

// ── Browser Detection ────────────────────────────────────

function detectBrowser(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Edg')) return 'Edge';
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Safari')) return 'Safari';
  return 'Other';
}

function detectOS(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Windows')) return 'Windows';
  if (ua.includes('Mac')) return 'macOS';
  if (ua.includes('Linux')) return 'Linux';
  if (ua.includes('Android')) return 'Android';
  if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) return 'iOS';
  return 'Other';
}

// ── Event Building ───────────────────────────────────────

export interface ScanCompletedParams {
  scanDurationMs: number;
  pageCount: number;
  fileSize: number;
  deviceTier: 'low' | 'medium' | 'high';
  profile: AnalysisProfile;
  moduleResults: Map<ModuleId, ModuleResult>;
  tamperScoreValue: number;
}

export function buildScanEvent(params: ScanCompletedParams): AnalyticsEvent {
  let modulesRan = 0;
  let modulesSkipped = 0;
  let modulesFailed = 0;

  for (const result of params.moduleResults.values()) {
    if (result.status === 'success') modulesRan++;
    else if (result.status === 'skipped') modulesSkipped++;
    else if (result.status === 'failed') modulesFailed++;
  }

  return {
    eventType: 'scan_completed',
    scanDurationSeconds: Math.round(params.scanDurationMs / 1000),
    pageCount: params.pageCount,
    fileSizeBucket: getFileSizeBucket(params.fileSize),
    browser: detectBrowser(),
    os: detectOS(),
    deviceTier: params.deviceTier,
    profile: params.profile,
    modulesRan,
    modulesSkipped,
    modulesFailed,
    tamperScoreBand: getScoreBand(params.tamperScoreValue),
  };
}

// ── Send Analytics ───────────────────────────────────────

/**
 * Tracks a scan_completed event if opted in.
 * Uses navigator.sendBeacon for reliability.
 * No document content is ever included.
 */
export function trackScanCompleted(params: ScanCompletedParams): void {
  if (!isAnalyticsOptedIn()) return;

  const event = buildScanEvent(params);

  // In production, this would send to Plausible/Umami.
  // For now, log locally to demonstrate the pipeline works
  // without requiring a third-party analytics service.
  try {
    const stored = JSON.parse(
      localStorage.getItem('tamperscan_analytics_log') ?? '[]'
    );
    stored.push({ ...event, sentAt: new Date().toISOString() });
    // Keep only last 50 events
    if (stored.length > 50) stored.splice(0, stored.length - 50);
    localStorage.setItem('tamperscan_analytics_log', JSON.stringify(stored));
  } catch {
    // Storage full or unavailable — silently ignore
  }

  // Placeholder for real analytics endpoint:
  // if (ANALYTICS_ENDPOINT) {
  //   navigator.sendBeacon(ANALYTICS_ENDPOINT, JSON.stringify(event));
  // }
}

/**
 * Returns collected fields for the opt-in dialog explanation.
 */
export function getCollectedFields(): string[] {
  return [
    'Scan duration (seconds)',
    'PDF page count',
    'File size bucket (e.g., 0–1 MB)',
    'Browser & OS',
    'Device performance tier',
    'Scan profile selected',
    'Module run/skip/fail counts',
    'Tamper score band (not exact value)',
  ];
}

/**
 * Returns fields that are never collected for the opt-in dialog.
 */
export function getNeverCollectedFields(): string[] {
  return [
    'File name or content',
    'File hash',
    'Document metadata (title, author)',
    'Finding details',
    'Page images or text',
    'IP address',
  ];
}
