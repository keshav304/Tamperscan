/**
 * Score Explainer — §7.3, §7.8, §7.9
 *
 * Generates dual-explanation findings, "Why this score?" panel data,
 * and the analysis disclaimer.
 */
import type {
  ModuleId,
  ModuleResult,
  Finding,
  ScoreExplanation,
  TamperScore,
  DetectionModule,
} from '../types';
import {
  computeEffectiveWeights,
  computeRawScore,
  smoothScore,
  buildBreakdown,
} from './aggregator';
import {
  getInterpretation,
  computeConfidence,
  computeEvidenceStrength,
} from './interpreter';
/** Modules excluded from scoring (feed into other modules) */
const NON_SCORING_MODULES: ModuleId[] = ['textlayer', 'cloneDetection', 'noiseAnalysis'];

/**
 * The analysis disclaimer required by §7.9.
 */
export const ANALYSIS_DISCLAIMER =
  'This analysis provides automated indicators of possible tampering. ' +
  'It is not a definitive authenticity certification. ' +
  'Manual expert review may still be required.';

/**
 * Generate the complete TamperScore from module results (§7.3).
 * This is the main entry point for Stage 15.
 */
export function computeTamperScore(
  enabledModules: DetectionModule[],
  results: Map<ModuleId, ModuleResult>
): TamperScore {
  const effectiveWeights = computeEffectiveWeights(enabledModules, results);
  const rawScore = computeRawScore(results, effectiveWeights);
  const value = smoothScore(rawScore);

  const interpretation = getInterpretation(value);
  const confidence = computeConfidence(enabledModules, results);
  const evidenceStrength = computeEvidenceStrength(enabledModules, results);
  const breakdown = buildBreakdown(enabledModules, results, effectiveWeights);
  const topFindings = extractTopFindings(results);
  const explanation = buildExplanation(enabledModules, results, topFindings);

  return {
    value,
    interpretation,
    confidence,
    evidenceStrength,
    breakdown,
    topFindings,
    explanation,
  };
}

/**
 * Extract the top 5 most severe findings across all modules.
 */
function extractTopFindings(results: Map<ModuleId, ModuleResult>): Finding[] {
  const severityOrder: Record<string, number> = {
    critical: 5,
    high: 4,
    medium: 3,
    low: 2,
    info: 1,
  };

  const allFindings: Finding[] = [];
  for (const result of results.values()) {
    if (result.status === 'success') {
      allFindings.push(...result.findings);
    }
  }

  return allFindings
    .sort((a, b) => (severityOrder[b.severity] ?? 0) - (severityOrder[a.severity] ?? 0))
    .slice(0, 5);
}

/**
 * Build the "Why this score?" explanation (§7.8).
 */
function buildExplanation(
  enabledModules: DetectionModule[],
  results: Map<ModuleId, ModuleResult>,
  topFindings: Finding[]
): ScoreExplanation {
  const scorable = enabledModules.filter(
    (m) => !NON_SCORING_MODULES.includes(m.id)
  );

  let modulesRan = 0;
  let modulesSkipped = 0;
  let modulesFailed = 0;

  for (const m of scorable) {
    const status = results.get(m.id)?.status;
    if (status === 'success') modulesRan++;
    else if (status === 'skipped') modulesSkipped++;
    else if (status === 'failed') modulesFailed++;
    else modulesSkipped++; // no result = skipped
  }

  // Build primary signals from top findings
  const primarySignals = topFindings
    .slice(0, 3)
    .map((f) => {
      if (f.page) {
        return `${f.title} (page ${f.page})`;
      }
      return f.title;
    });

  // Build user summary
  const userSummary = buildUserSummary(topFindings);

  return {
    userSummary,
    primarySignals,
    modulesRan,
    modulesSkipped,
    modulesFailed,
  };
}

/**
 * Build a plain-language summary of findings for non-technical users.
 */
function buildUserSummary(
  topFindings: Finding[]
): string {
  if (topFindings.length === 0) {
    return 'No significant indicators of tampering were detected.';
  }

  const hasCritical = topFindings.some((f) => f.severity === 'critical');
  const hasHigh = topFindings.some((f) => f.severity === 'high');

  if (hasCritical) {
    return 'Critical indicators of document manipulation were detected. This document may have been significantly altered.';
  }

  if (hasHigh) {
    return 'Several indicators suggest this document may have been modified. Manual review is recommended.';
  }

  const findingCount = topFindings.length;
  if (findingCount >= 3) {
    return 'Multiple minor indicators were found. While not conclusive, some editing may have occurred.';
  }

  return 'A small number of indicators were detected. These may be normal or could indicate minor changes.';
}

/**
 * Get the user-facing description for an interpretation band.
 */
export function getInterpretationDescription(
  interpretation: TamperScore['interpretation']
): string {
  switch (interpretation) {
    case 'likely_original':
      return 'No significant signs of tampering detected.';
    case 'minor_edits':
      return 'Some editing indicators detected. This could be normal (e.g., form filling) or could indicate changes.';
    case 'suspicious':
      return 'Multiple indicators of possible tampering found. We recommend manual review.';
    case 'likely_tampered':
      return 'Strong evidence of document manipulation detected. This document may have been altered.';
  }
}

/**
 * Get the color associated with an interpretation band.
 */
export function getInterpretationColor(
  interpretation: TamperScore['interpretation']
): string {
  switch (interpretation) {
    case 'likely_original':
      return 'green';
    case 'minor_edits':
      return 'yellow';
    case 'suspicious':
      return 'orange';
    case 'likely_tampered':
      return 'red';
  }
}
