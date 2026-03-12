import { describe, it, expect } from 'vitest';
import type {
  ModuleId,
  ModuleResult,
  DetectionModule,
  ModuleInput,
  Finding,
} from '../analysis/types';
import {
  computeEffectiveWeights,
  computeRawScore,
  smoothScore,
  buildBreakdown,
  DEFAULT_WEIGHTS,
} from '../analysis/scoring/aggregator';
import {
  getInterpretation,
  computeConfidence,
  computeEvidenceStrength,
} from '../analysis/scoring/interpreter';
import {
  computeTamperScore,
  getInterpretationDescription,
  getInterpretationColor,
  ANALYSIS_DISCLAIMER,
} from '../analysis/scoring/explainer';

// --- Test Helpers ---

function makeModule(
  id: ModuleId,
  profiles: ('quick' | 'standard' | 'deep')[] = ['quick', 'standard', 'deep']
): DetectionModule {
  return {
    id,
    name: id,
    displayName: id,
    description: '',
    weight: DEFAULT_WEIGHTS[id] ?? 0,
    profiles,
    analyze: async (_input: ModuleInput): Promise<ModuleResult> => ({
      moduleId: id,
      status: 'success',
      score: 0,
      confidence: 1,
      findings: [],
      overlays: [],
      raw: {},
      executionTimeMs: 0,
    }),
  };
}

function makeResult(
  moduleId: ModuleId,
  score: number,
  confidence = 1,
  status: 'success' | 'skipped' | 'failed' = 'success',
  findings: Finding[] = []
): ModuleResult {
  return {
    moduleId,
    status,
    score,
    confidence,
    findings,
    overlays: [],
    raw: {},
    executionTimeMs: 100,
    ...(status === 'failed' ? { error: 'test failure' } : {}),
  };
}

function makeFinding(
  severity: Finding['severity'],
  title: string,
  page?: number
): Finding {
  return {
    severity,
    title,
    userExplanation: `User explanation for ${title}`,
    technicalExplanation: `Technical explanation for ${title}`,
    page,
  };
}

/** All scoring module IDs (excluding textlayer, cloneDetection, noiseAnalysis) */
const SCORING_MODULES: ModuleId[] = [
  'metadata',
  'revision',
  'fonts',
  'ocr',
  'imageForensics',
  'bboxConsistency',
  'digitAnomaly',
  'vectorRaster',
  'layout',
  'mlDetection',
];

function allModules(): DetectionModule[] {
  return SCORING_MODULES.map((id) => makeModule(id));
}

function allSuccessResults(score: number): Map<ModuleId, ModuleResult> {
  const results = new Map<ModuleId, ModuleResult>();
  for (const id of SCORING_MODULES) {
    results.set(id, makeResult(id, score));
  }
  return results;
}

// ==========================================================================
// aggregator.ts tests
// ==========================================================================

describe('computeEffectiveWeights', () => {
  it('returns original weights when all modules succeed', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    const weights = computeEffectiveWeights(modules, results);

    // All weights should sum to ~1.0
    let sum = 0;
    for (const w of weights.values()) sum += w;
    expect(sum).toBeCloseTo(1.0, 5);

    // Each effective weight equals original weight (since all succeed, sum=1.0)
    for (const [id, w] of weights) {
      expect(w).toBeCloseTo(DEFAULT_WEIGHTS[id]!, 5);
    }
  });

  it('redistributes weight when one module fails', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    // OCR fails
    results.set('ocr', makeResult('ocr', 0, 0, 'failed'));

    const weights = computeEffectiveWeights(modules, results);

    // OCR should not be in the map
    expect(weights.has('ocr')).toBe(false);

    // Sum should still be 1.0
    let sum = 0;
    for (const w of weights.values()) sum += w;
    expect(sum).toBeCloseTo(1.0, 5);

    // metadata effective weight = 0.08 / (1.0 - 0.18) = 0.08 / 0.82 ≈ 0.0976
    expect(weights.get('metadata')).toBeCloseTo(0.08 / 0.82, 4);
    // imageForensics effective weight = 0.20 / 0.82 ≈ 0.2439
    expect(weights.get('imageForensics')).toBeCloseTo(0.20 / 0.82, 4);
  });

  it('redistributes weight when multiple modules fail', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    results.set('ocr', makeResult('ocr', 0, 0, 'failed'));
    results.set('mlDetection', makeResult('mlDetection', 0, 0, 'failed'));

    const weights = computeEffectiveWeights(modules, results);
    expect(weights.has('ocr')).toBe(false);
    expect(weights.has('mlDetection')).toBe(false);

    let sum = 0;
    for (const w of weights.values()) sum += w;
    expect(sum).toBeCloseTo(1.0, 5);

    // Active weight = 1.0 - 0.18 - 0.05 = 0.77
    expect(weights.get('metadata')).toBeCloseTo(0.08 / 0.77, 4);
  });

  it('handles skipped modules like failed', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    results.set('imageForensics', makeResult('imageForensics', 0, 0, 'skipped'));

    const weights = computeEffectiveWeights(modules, results);
    expect(weights.has('imageForensics')).toBe(false);

    let sum = 0;
    for (const w of weights.values()) sum += w;
    expect(sum).toBeCloseTo(1.0, 5);
  });

  it('returns empty map when all modules fail', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();
    for (const id of SCORING_MODULES) {
      results.set(id, makeResult(id, 0, 0, 'failed'));
    }

    const weights = computeEffectiveWeights(modules, results);
    expect(weights.size).toBe(0);
  });

  it('excludes textlayer from weight calculation', () => {
    const modules = [...allModules(), makeModule('textlayer')];
    const results = allSuccessResults(0.5);
    results.set('textlayer', makeResult('textlayer', 0.8));

    const weights = computeEffectiveWeights(modules, results);
    expect(weights.has('textlayer')).toBe(false);
  });
});

describe('computeRawScore', () => {
  it('returns 0 when no modules have effective weights', () => {
    const results = new Map<ModuleId, ModuleResult>();
    const weights = new Map<ModuleId, number>();
    expect(computeRawScore(results, weights)).toBe(0);
  });

  it('returns the module score when only one module runs', () => {
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 0.6));
    const weights = new Map<ModuleId, number>();
    weights.set('metadata', 1.0);

    expect(computeRawScore(results, weights)).toBeCloseTo(0.6, 5);
  });

  it('computes weighted average correctly', () => {
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 0.2, 1.0));
    results.set('revision', makeResult('revision', 0.8, 1.0));

    const weights = new Map<ModuleId, number>();
    weights.set('metadata', 0.4);
    weights.set('revision', 0.6);

    // (0.2 * 0.4 * 1.0 + 0.8 * 0.6 * 1.0) / (0.4 * 1.0 + 0.6 * 1.0)
    // = (0.08 + 0.48) / 1.0 = 0.56
    expect(computeRawScore(results, weights)).toBeCloseTo(0.56, 5);
  });

  it('factors in confidence', () => {
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 1.0, 0.5));
    results.set('revision', makeResult('revision', 0.0, 1.0));

    const weights = new Map<ModuleId, number>();
    weights.set('metadata', 0.5);
    weights.set('revision', 0.5);

    // numerator = (1.0 * 0.5 * 0.5) + (0.0 * 0.5 * 1.0) = 0.25
    // denominator = (0.5 * 0.5) + (0.5 * 1.0) = 0.75
    // result = 0.25 / 0.75 ≈ 0.333
    expect(computeRawScore(results, weights)).toBeCloseTo(0.25 / 0.75, 5);
  });
});

describe('smoothScore', () => {
  it('scales to 0-100 and rounds', () => {
    expect(smoothScore(0)).toBe(0);
    expect(smoothScore(1)).toBe(100);
    expect(smoothScore(0.5)).toBe(50);
    expect(smoothScore(0.406)).toBe(41);
    expect(smoothScore(0.405)).toBe(41);
    expect(smoothScore(0.204)).toBe(20);
  });

  it('clamps values above 1', () => {
    expect(smoothScore(1.5)).toBe(100);
  });

  it('clamps values below 0', () => {
    expect(smoothScore(-0.1)).toBe(0);
  });
});

describe('buildBreakdown', () => {
  it('returns breakdown for each scoring module', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    const weights = computeEffectiveWeights(modules, results);
    const breakdown = buildBreakdown(modules, results, weights);

    expect(breakdown.length).toBe(SCORING_MODULES.length);
    for (const entry of breakdown) {
      expect(entry.score).toBe(50);
      expect(entry.status).toBe('success');
      expect(entry.weight).toBeGreaterThan(0);
      expect(entry.effectiveWeight).toBeGreaterThan(0);
    }
  });

  it('shows 0 score and 0 effectiveWeight for failed modules', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    results.set('ocr', makeResult('ocr', 0, 0, 'failed'));
    const weights = computeEffectiveWeights(modules, results);
    const breakdown = buildBreakdown(modules, results, weights);

    const ocrEntry = breakdown.find((b) => b.moduleId === 'ocr');
    expect(ocrEntry?.score).toBe(0);
    expect(ocrEntry?.effectiveWeight).toBe(0);
    expect(ocrEntry?.status).toBe('failed');
  });
});

// ==========================================================================
// interpreter.ts tests
// ==========================================================================

describe('getInterpretation', () => {
  it('returns likely_original for 0-20', () => {
    expect(getInterpretation(0)).toBe('likely_original');
    expect(getInterpretation(10)).toBe('likely_original');
    expect(getInterpretation(20)).toBe('likely_original');
  });

  it('returns minor_edits for 21-40', () => {
    expect(getInterpretation(21)).toBe('minor_edits');
    expect(getInterpretation(30)).toBe('minor_edits');
    expect(getInterpretation(40)).toBe('minor_edits');
  });

  it('returns suspicious for 41-70', () => {
    expect(getInterpretation(41)).toBe('suspicious');
    expect(getInterpretation(55)).toBe('suspicious');
    expect(getInterpretation(70)).toBe('suspicious');
  });

  it('returns likely_tampered for 71-100', () => {
    expect(getInterpretation(71)).toBe('likely_tampered');
    expect(getInterpretation(85)).toBe('likely_tampered');
    expect(getInterpretation(100)).toBe('likely_tampered');
  });
});

describe('computeConfidence', () => {
  it('returns high when ≥ 80% modules succeed', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    expect(computeConfidence(modules, results)).toBe('high');
  });

  it('returns medium when 50-79% modules succeed', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    // Fail 4 out of 10 → 60% success
    results.set('ocr', makeResult('ocr', 0, 0, 'failed'));
    results.set('imageForensics', makeResult('imageForensics', 0, 0, 'failed'));
    results.set('mlDetection', makeResult('mlDetection', 0, 0, 'failed'));
    results.set('digitAnomaly', makeResult('digitAnomaly', 0, 0, 'failed'));
    expect(computeConfidence(modules, results)).toBe('medium');
  });

  it('returns low when < 50% modules succeed', () => {
    const modules = allModules();
    const results = allSuccessResults(0.5);
    // Fail 6 out of 10 → 40% success
    results.set('ocr', makeResult('ocr', 0, 0, 'failed'));
    results.set('imageForensics', makeResult('imageForensics', 0, 0, 'failed'));
    results.set('mlDetection', makeResult('mlDetection', 0, 0, 'failed'));
    results.set('digitAnomaly', makeResult('digitAnomaly', 0, 0, 'failed'));
    results.set('fonts', makeResult('fonts', 0, 0, 'failed'));
    results.set('layout', makeResult('layout', 0, 0, 'failed'));
    expect(computeConfidence(modules, results)).toBe('low');
  });

  it('returns low when no modules present', () => {
    expect(computeConfidence([], new Map())).toBe('low');
  });
});

describe('computeEvidenceStrength', () => {
  it('returns strong when ≥ 3 modules agree with high scores', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();
    for (const id of SCORING_MODULES) {
      results.set(id, makeResult(id, 0.7)); // all > 0.5
    }
    expect(computeEvidenceStrength(modules, results)).toBe('strong');
  });

  it('returns strong when ≥ 3 modules agree with low scores', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();
    for (const id of SCORING_MODULES) {
      results.set(id, makeResult(id, 0.1)); // all < 0.2
    }
    expect(computeEvidenceStrength(modules, results)).toBe('strong');
  });

  it('returns weak when modules produce conflicting signals', () => {
    const modules = allModules().slice(0, 4); // 4 modules
    const results = new Map<ModuleId, ModuleResult>();
    // 2 high, 2 low → conflicting
    results.set('metadata', makeResult('metadata', 0.8));
    results.set('revision', makeResult('revision', 0.9));
    results.set('fonts', makeResult('fonts', 0.1));
    results.set('ocr', makeResult('ocr', 0.05));
    expect(computeEvidenceStrength(modules, results)).toBe('weak');
  });

  it('returns moderate for mixed signals', () => {
    const modules = allModules().slice(0, 3); // 3 modules
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 0.3));
    results.set('revision', makeResult('revision', 0.4));
    results.set('fonts', makeResult('fonts', 0.6));
    expect(computeEvidenceStrength(modules, results)).toBe('moderate');
  });

  it('returns weak when no modules present', () => {
    expect(computeEvidenceStrength([], new Map())).toBe('weak');
  });
});

// ==========================================================================
// explainer.ts tests
// ==========================================================================

describe('computeTamperScore', () => {
  it('produces 0 score when all modules report 0', () => {
    const modules = allModules();
    const results = allSuccessResults(0);
    const score = computeTamperScore(modules, results);

    expect(score.value).toBe(0);
    expect(score.interpretation).toBe('likely_original');
    expect(score.confidence).toBe('high');
  });

  it('produces 100 score when all modules report 1.0', () => {
    const modules = allModules();
    const results = allSuccessResults(1.0);
    const score = computeTamperScore(modules, results);

    expect(score.value).toBe(100);
    expect(score.interpretation).toBe('likely_tampered');
    expect(score.confidence).toBe('high');
    expect(score.evidenceStrength).toBe('strong');
  });

  it('produces correct score for mixed signals', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();
    // All modules succeed with varied scores
    results.set('metadata', makeResult('metadata', 0.1));
    results.set('revision', makeResult('revision', 0.8));
    results.set('fonts', makeResult('fonts', 0.3));
    results.set('ocr', makeResult('ocr', 0.7));
    results.set('imageForensics', makeResult('imageForensics', 0.6));
    results.set('bboxConsistency', makeResult('bboxConsistency', 0.2));
    results.set('digitAnomaly', makeResult('digitAnomaly', 0.4));
    results.set('vectorRaster', makeResult('vectorRaster', 0.1));
    results.set('layout', makeResult('layout', 0.3));
    results.set('mlDetection', makeResult('mlDetection', 0.5));

    const score = computeTamperScore(modules, results);

    expect(score.value).toBeGreaterThan(0);
    expect(score.value).toBeLessThan(100);
    expect(score.confidence).toBe('high');
    expect(score.breakdown.length).toBe(SCORING_MODULES.length);
  });

  it('handles weight redistribution with failed modules', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();

    // Only 3 modules succeed
    results.set('metadata', makeResult('metadata', 0.5));
    results.set('revision', makeResult('revision', 0.5));
    results.set('fonts', makeResult('fonts', 0.5));

    // Rest fail
    results.set('ocr', makeResult('ocr', 0, 0, 'failed'));
    results.set('imageForensics', makeResult('imageForensics', 0, 0, 'failed'));
    results.set('bboxConsistency', makeResult('bboxConsistency', 0, 0, 'failed'));
    results.set('digitAnomaly', makeResult('digitAnomaly', 0, 0, 'failed'));
    results.set('vectorRaster', makeResult('vectorRaster', 0, 0, 'failed'));
    results.set('layout', makeResult('layout', 0, 0, 'failed'));
    results.set('mlDetection', makeResult('mlDetection', 0, 0, 'failed'));

    const score = computeTamperScore(modules, results);

    // Score should be ~50 since surviving modules all score 0.5
    expect(score.value).toBe(50);
    expect(score.confidence).toBe('low');
    expect(score.explanation.modulesFailed).toBe(7);
    expect(score.explanation.modulesRan).toBe(3);
  });

  it('returns 0 when all modules fail', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();
    for (const id of SCORING_MODULES) {
      results.set(id, makeResult(id, 0, 0, 'failed'));
    }

    const score = computeTamperScore(modules, results);
    expect(score.value).toBe(0);
    expect(score.confidence).toBe('low');
    expect(score.explanation.modulesRan).toBe(0);
    expect(score.explanation.modulesFailed).toBe(10);
  });

  it('extracts top 5 findings sorted by severity', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();

    const findings: Finding[] = [
      makeFinding('info', 'Info finding'),
      makeFinding('low', 'Low finding'),
      makeFinding('medium', 'Medium finding'),
      makeFinding('high', 'High finding'),
      makeFinding('critical', 'Critical finding'),
      makeFinding('high', 'Another high finding'),
    ];

    results.set('metadata', makeResult('metadata', 0.5, 1, 'success', findings));
    // Fill remaining with empty results
    for (const id of SCORING_MODULES.filter((i) => i !== 'metadata')) {
      results.set(id, makeResult(id, 0.1));
    }

    const score = computeTamperScore(modules, results);
    expect(score.topFindings.length).toBe(5);
    expect(score.topFindings[0]!.severity).toBe('critical');
    expect(score.topFindings[1]!.severity).toBe('high');
    expect(score.topFindings[2]!.severity).toBe('high');
    expect(score.topFindings[3]!.severity).toBe('medium');
    expect(score.topFindings[4]!.severity).toBe('low');
  });

  it('includes page numbers in primary signals', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();

    const findings = [
      makeFinding('critical', 'Text modification detected', 2),
      makeFinding('high', 'Image anomaly', 5),
    ];

    results.set('ocr', makeResult('ocr', 0.8, 1, 'success', findings));
    for (const id of SCORING_MODULES.filter((i) => i !== 'ocr')) {
      results.set(id, makeResult(id, 0.1));
    }

    const score = computeTamperScore(modules, results);
    expect(score.explanation.primarySignals.length).toBeGreaterThan(0);
    expect(score.explanation.primarySignals[0]).toContain('page 2');
  });

  it('counts skipped modules separately from failed', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();

    results.set('metadata', makeResult('metadata', 0.3));
    results.set('revision', makeResult('revision', 0.3));
    results.set('fonts', makeResult('fonts', 0.3));
    results.set('ocr', makeResult('ocr', 0, 0, 'skipped'));
    results.set('imageForensics', makeResult('imageForensics', 0, 0, 'failed'));
    results.set('bboxConsistency', makeResult('bboxConsistency', 0.3));
    results.set('digitAnomaly', makeResult('digitAnomaly', 0.3));
    results.set('vectorRaster', makeResult('vectorRaster', 0.3));
    results.set('layout', makeResult('layout', 0.3));
    results.set('mlDetection', makeResult('mlDetection', 0, 0, 'skipped'));

    const score = computeTamperScore(modules, results);
    expect(score.explanation.modulesRan).toBe(7);
    expect(score.explanation.modulesSkipped).toBe(2);
    expect(score.explanation.modulesFailed).toBe(1);
  });
});

describe('getInterpretationDescription', () => {
  it('returns correct descriptions for each band', () => {
    expect(getInterpretationDescription('likely_original')).toContain(
      'No significant signs'
    );
    expect(getInterpretationDescription('minor_edits')).toContain(
      'editing indicators'
    );
    expect(getInterpretationDescription('suspicious')).toContain(
      'manual review'
    );
    expect(getInterpretationDescription('likely_tampered')).toContain(
      'Strong evidence'
    );
  });
});

describe('getInterpretationColor', () => {
  it('returns correct colors', () => {
    expect(getInterpretationColor('likely_original')).toBe('green');
    expect(getInterpretationColor('minor_edits')).toBe('yellow');
    expect(getInterpretationColor('suspicious')).toBe('orange');
    expect(getInterpretationColor('likely_tampered')).toBe('red');
  });
});

describe('ANALYSIS_DISCLAIMER', () => {
  it('contains required disclaimer text', () => {
    expect(ANALYSIS_DISCLAIMER).toContain('automated indicators');
    expect(ANALYSIS_DISCLAIMER).toContain('not a definitive');
    expect(ANALYSIS_DISCLAIMER).toContain('Manual expert review');
  });
});

// ==========================================================================
// Integration / edge case tests
// ==========================================================================

describe('scoring edge cases', () => {
  it('handles a single module scenario', () => {
    const modules = [makeModule('metadata')];
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 0.75));

    const score = computeTamperScore(modules, results);
    expect(score.value).toBe(75);
    expect(score.interpretation).toBe('likely_tampered');
    expect(score.confidence).toBe('high'); // 1/1 = 100%
  });

  it('handles low confidence results', () => {
    const modules = allModules();
    const results = new Map<ModuleId, ModuleResult>();
    // All modules succeed but with very low confidence
    for (const id of SCORING_MODULES) {
      results.set(id, makeResult(id, 0.9, 0.1));
    }

    const score = computeTamperScore(modules, results);
    // Score should still reflect the module scores (weighted by confidence in formula)
    expect(score.value).toBe(90);
    expect(score.confidence).toBe('high'); // confidence calc is about module count, not per-module confidence
  });

  it('correctly handles the architecture example (§7.4)', () => {
    // Per §7.4: OCR (0.18) and mlDetection (0.05) both fail
    const modules = allModules();
    const results = allSuccessResults(0.5);
    results.set('ocr', makeResult('ocr', 0, 0, 'failed'));
    results.set('mlDetection', makeResult('mlDetection', 0, 0, 'failed'));

    const weights = computeEffectiveWeights(modules, results);

    // Active weight = 1.0 - 0.18 - 0.05 = 0.77
    expect(weights.get('metadata')).toBeCloseTo(0.08 / 0.77, 4);
    expect(weights.get('imageForensics')).toBeCloseTo(0.20 / 0.77, 4);

    // Score should still be ~50 since all surviving modules score 0.5
    const score = computeTamperScore(modules, results);
    expect(score.value).toBe(50);
  });

  it('produces a valid TamperScore structure', () => {
    const modules = allModules();
    const results = allSuccessResults(0.4);
    const score = computeTamperScore(modules, results);

    // Validate complete TamperScore structure
    expect(score).toHaveProperty('value');
    expect(score).toHaveProperty('interpretation');
    expect(score).toHaveProperty('confidence');
    expect(score).toHaveProperty('evidenceStrength');
    expect(score).toHaveProperty('breakdown');
    expect(score).toHaveProperty('topFindings');
    expect(score).toHaveProperty('explanation');

    expect(typeof score.value).toBe('number');
    expect(score.value).toBeGreaterThanOrEqual(0);
    expect(score.value).toBeLessThanOrEqual(100);

    expect(['likely_original', 'minor_edits', 'suspicious', 'likely_tampered']).toContain(
      score.interpretation
    );
    expect(['low', 'medium', 'high']).toContain(score.confidence);
    expect(['weak', 'moderate', 'strong']).toContain(score.evidenceStrength);

    expect(Array.isArray(score.breakdown)).toBe(true);
    expect(Array.isArray(score.topFindings)).toBe(true);
    expect(score.explanation).toHaveProperty('userSummary');
    expect(score.explanation).toHaveProperty('primarySignals');
    expect(score.explanation).toHaveProperty('modulesRan');
    expect(score.explanation).toHaveProperty('modulesSkipped');
    expect(score.explanation).toHaveProperty('modulesFailed');
  });

  it('boundary score 20 → likely_original', () => {
    // Exact boundary: 20 = likely_original
    const modules = [makeModule('metadata')];
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 0.2));
    const score = computeTamperScore(modules, results);
    expect(score.value).toBe(20);
    expect(score.interpretation).toBe('likely_original');
  });

  it('boundary score 21 → minor_edits', () => {
    const modules = [makeModule('metadata')];
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 0.21));
    const score = computeTamperScore(modules, results);
    expect(score.value).toBe(21);
    expect(score.interpretation).toBe('minor_edits');
  });

  it('boundary score 70 → suspicious', () => {
    const modules = [makeModule('metadata')];
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 0.7));
    const score = computeTamperScore(modules, results);
    expect(score.value).toBe(70);
    expect(score.interpretation).toBe('suspicious');
  });

  it('boundary score 71 → likely_tampered', () => {
    const modules = [makeModule('metadata')];
    const results = new Map<ModuleId, ModuleResult>();
    results.set('metadata', makeResult('metadata', 0.71));
    const score = computeTamperScore(modules, results);
    expect(score.value).toBe(71);
    expect(score.interpretation).toBe('likely_tampered');
  });
});
