/**
 * Score Interpreter — §7.5, §7.7
 *
 * Determines confidence level, evidence strength,
 * and interpretation bands from module results.
 */
import type {
  ModuleId,
  ModuleResult,
  ScoreConfidence,
  ScoreInterpretation,
  EvidenceStrength,
  DetectionModule,
} from '../types';

/**
 * Modules excluded from confidence/evidence calculations
 * (they feed into other modules rather than scoring independently).
 */
const NON_SCORING_MODULES: ModuleId[] = ['textlayer', 'cloneDetection', 'noiseAnalysis'];

/**
 * Determine the interpretation band for a score (§7.7).
 */
export function getInterpretation(score: number): ScoreInterpretation {
  if (score <= 20) return 'likely_original';
  if (score <= 40) return 'minor_edits';
  if (score <= 70) return 'suspicious';
  return 'likely_tampered';
}

/**
 * Compute score confidence based on the percentage of modules that
 * completed successfully (§7.5).
 *
 * ≥ 80% → high
 * 50–79% → medium
 * < 50% → low
 */
export function computeConfidence(
  enabledModules: DetectionModule[],
  results: Map<ModuleId, ModuleResult>
): ScoreConfidence {
  const scorable = enabledModules.filter(
    (m) => !NON_SCORING_MODULES.includes(m.id)
  );

  if (scorable.length === 0) return 'low';

  const succeeded = scorable.filter(
    (m) => results.get(m.id)?.status === 'success'
  ).length;

  const ratio = succeeded / scorable.length;

  if (ratio >= 0.8) return 'high';
  if (ratio >= 0.5) return 'medium';
  return 'low';
}

/**
 * Compute evidence strength based on signal agreement (§7.5).
 *
 * - Strong: ≥ 3 modules agree (score > 0.5 OR score < 0.2)
 * - Moderate: 1–2 modules disagree
 * - Weak: modules produce conflicting signals
 */
export function computeEvidenceStrength(
  enabledModules: DetectionModule[],
  results: Map<ModuleId, ModuleResult>
): EvidenceStrength {
  const successfulScores = enabledModules
    .filter(
      (m) =>
        !NON_SCORING_MODULES.includes(m.id) &&
        results.get(m.id)?.status === 'success'
    )
    .map((m) => results.get(m.id)!.score);

  if (successfulScores.length === 0) return 'weak';

  const highSignals = successfulScores.filter((s) => s > 0.5).length;
  const lowSignals = successfulScores.filter((s) => s < 0.2).length;

  // Check for agreement: ≥ 3 modules agree in one direction
  if (highSignals >= 3 || lowSignals >= 3) return 'strong';

  // Check for conflict: both high and low signals present
  if (highSignals > 0 && lowSignals > 0) {
    const disagreements = Math.min(highSignals, lowSignals);
    if (disagreements >= 2) return 'weak';
  }

  return 'moderate';
}
