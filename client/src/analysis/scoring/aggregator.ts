/**
 * Signal Aggregator — §7.1, §7.2, §7.4, §7.6
 *
 * Collects ModuleResult objects, computes effective weights with
 * checkpoint-aware redistribution, and produces a weighted tamper score.
 */
import type {
  ModuleId,
  ModuleResult,
  ModuleScoreBreakdown,
  DetectionModule,
} from '../types';
import { moduleLabels } from '../../lib/module-labels';

/** Default scoring weights per architecture §7.2 */
export const DEFAULT_WEIGHTS: Record<string, number> = {
  metadata: 0.08,
  revision: 0.12,
  fonts: 0.08,
  ocr: 0.18,
  imageForensics: 0.20,
  bboxConsistency: 0.08,
  digitAnomaly: 0.08,
  vectorRaster: 0.05,
  layout: 0.08,
  mlDetection: 0.05,
  // textlayer has no independent weight (feeds into OCR and BBox modules)
};

/**
 * Modules that do not get an independent scoring weight.
 * Their analysis feeds into other modules instead.
 */
const WEIGHT_EXCLUDED_MODULES: ModuleId[] = ['textlayer', 'cloneDetection', 'noiseAnalysis'];

/**
 * Compute checkpoint-aware effective weights (§7.4).
 *
 * When modules are skipped or fail, their weights are redistributed
 * proportionally to the surviving successful modules.
 */
export function computeEffectiveWeights(
  enabledModules: DetectionModule[],
  results: Map<ModuleId, ModuleResult>
): Map<ModuleId, number> {
  const effective = new Map<ModuleId, number>();

  // Filter to scorable modules (those with weights)
  const scorableModules = enabledModules.filter(
    (m) => !WEIGHT_EXCLUDED_MODULES.includes(m.id) && getWeight(m.id) > 0
  );

  // Sum weights of successful modules only
  const activeWeight = scorableModules
    .filter((m) => results.get(m.id)?.status === 'success')
    .reduce((sum, m) => sum + getWeight(m.id), 0);

  if (activeWeight === 0) {
    return effective;
  }

  // Redistribute: each active module gets (original_weight / activeWeight)
  for (const m of scorableModules) {
    const result = results.get(m.id);
    if (result?.status === 'success') {
      effective.set(m.id, getWeight(m.id) / activeWeight);
    }
  }

  return effective;
}

/**
 * Compute the raw weighted tamper score (§7.1).
 *
 * Formula: TamperScore = Σ (module_score × effective_weight × confidence) / Σ (effective_weight × confidence)
 */
export function computeRawScore(
  results: Map<ModuleId, ModuleResult>,
  effectiveWeights: Map<ModuleId, number>
): number {
  let numerator = 0;
  let denominator = 0;

  for (const [moduleId, weight] of effectiveWeights) {
    const result = results.get(moduleId);
    if (!result || result.status !== 'success') continue;

    const confidence = Math.max(0, Math.min(1, result.confidence));
    numerator += result.score * weight * confidence;
    denominator += weight * confidence;
  }

  if (denominator === 0) return 0;
  return numerator / denominator;
}

/**
 * Smooth and scale the raw score to 0-100 integer (§7.6).
 */
export function smoothScore(rawScore: number): number {
  return Math.round(Math.max(0, Math.min(1, rawScore)) * 100);
}

/**
 * Build the per-module score breakdown for the report.
 */
export function buildBreakdown(
  enabledModules: DetectionModule[],
  results: Map<ModuleId, ModuleResult>,
  effectiveWeights: Map<ModuleId, number>
): ModuleScoreBreakdown[] {
  return enabledModules
    .filter((m) => !WEIGHT_EXCLUDED_MODULES.includes(m.id))
    .map((m) => {
      const result = results.get(m.id);
      const label = moduleLabels[m.id];
      return {
        moduleId: m.id,
        displayName: label?.displayName ?? m.displayName,
        score: result?.status === 'success' ? Math.round(result.score * 100) : 0,
        weight: getWeight(m.id),
        effectiveWeight: effectiveWeights.get(m.id) ?? 0,
        status: result?.status ?? 'skipped',
      };
    });
}

/** Get the scoring weight for a module. */
function getWeight(moduleId: ModuleId): number {
  return DEFAULT_WEIGHTS[moduleId] ?? 0;
}
