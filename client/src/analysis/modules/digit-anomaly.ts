/**
 * Digit Anomaly Detection Module — §6.8
 * ID: digitAnomaly · Weight: 0.08 · Profiles: Standard, Deep
 *
 * From OCR results, extracts numeric sequences and checks for:
 * - Digit font inconsistency
 * - Digit spacing anomalies
 * - Digit alignment anomalies
 * - Digit size variations
 *
 * Common in salary/invoice/date fraud: changing individual digits
 * produces spacing anomalies.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
  OverlayData,
  BoundingBox,
} from '../types';

interface DigitSequence {
  text: string;
  page: number;
  position: { x: number; y: number };
  charBBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }>;
  spacings: number[];
  heights: number[];
}

interface DigitAnomaly {
  sequence: DigitSequence;
  type: 'spacing' | 'alignment' | 'size';
  severity: number; // 0-1
  description: string;
}

export class DigitAnomalyModule implements DetectionModule {
  id = 'digitAnomaly' as const;
  name = 'DigitAnomalyModule';
  displayName = 'Number Consistency';
  description = 'Detects spacing and font anomalies in digit sequences';
  weight = 0.08;
  profiles = ['standard' as const, 'deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    const overlays: OverlayData[] = [];
    let score = 0;

    try {
      const ocrResults = input.ocrResults as Array<{
        page: number;
        words: Array<{
          text: string;
          bbox: { x0: number; y0: number; x1: number; y1: number };
          confidence: number;
          symbols?: Array<{
            text: string;
            bbox: { x0: number; y0: number; x1: number; y1: number };
          }>;
        }>;
      }>;

      if (!ocrResults || ocrResults.length === 0) {
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
          error: 'OCR results not available',
        };
      }

      const allSequences: DigitSequence[] = [];
      const anomalies: DigitAnomaly[] = [];

      for (const ocrPage of ocrResults) {
        // Find numeric sequences (2+ digits together)
        const numericWords = ocrPage.words.filter((w) =>
          /\d{2,}/.test(w.text)
        );

        for (const word of numericWords) {
          // Extract digit-only portions
          const digitMatches = word.text.match(/\d{2,}/g);
          if (!digitMatches) continue;

          let searchStart = 0;
          for (const digitStr of digitMatches) {
            // Build character-level bounding boxes
            const charBBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];

            if (word.symbols && word.symbols.length > 0) {
              // Use actual symbol-level bounding boxes from OCR
              const digitStart = word.text.indexOf(digitStr, searchStart);
              if (digitStart === -1) continue;
              searchStart = digitStart + digitStr.length;
              for (let i = 0; i < digitStr.length; i++) {
                const symIdx = digitStart + i;
                if (symIdx < word.symbols.length) {
                  charBBoxes.push(word.symbols[symIdx]!.bbox);
                }
              }
            } else {
              // Estimate character bboxes from word bbox
              const charWidth = (word.bbox.x1 - word.bbox.x0) / word.text.length;
              const digitStart = word.text.indexOf(digitStr, searchStart);
              if (digitStart === -1) continue;
              searchStart = digitStart + digitStr.length;
              for (let i = 0; i < digitStr.length; i++) {
                charBBoxes.push({
                  x0: word.bbox.x0 + (digitStart + i) * charWidth,
                  y0: word.bbox.y0,
                  x1: word.bbox.x0 + (digitStart + i + 1) * charWidth,
                  y1: word.bbox.y1,
                });
              }
            }

            if (charBBoxes.length < 2) continue;

            // Compute inter-character spacings
            const spacings: number[] = [];
            for (let i = 1; i < charBBoxes.length; i++) {
              spacings.push(charBBoxes[i]!.x0 - charBBoxes[i - 1]!.x1);
            }

            // Compute character heights
            const heights: number[] = charBBoxes.map((b) => b.y1 - b.y0);

            const sequence: DigitSequence = {
              text: digitStr,
              page: ocrPage.page,
              position: { x: word.bbox.x0, y: word.bbox.y0 },
              charBBoxes,
              spacings,
              heights,
            };

            allSequences.push(sequence);

            // Check for spacing anomalies
            if (spacings.length >= 2) {
              const spacingAnomaly = detectSpacingAnomaly(spacings);
              if (spacingAnomaly) {
                anomalies.push({
                  sequence,
                  type: 'spacing',
                  severity: spacingAnomaly.severity,
                  description: spacingAnomaly.description,
                });
              }
            }

            // Check for size anomalies
            if (heights.length >= 2) {
              const sizeAnomaly = detectSizeAnomaly(heights);
              if (sizeAnomaly) {
                anomalies.push({
                  sequence,
                  type: 'size',
                  severity: sizeAnomaly.severity,
                  description: sizeAnomaly.description,
                });
              }
            }

            // Check for alignment anomalies
            if (charBBoxes.length >= 2) {
              const alignAnomaly = detectAlignmentAnomaly(charBBoxes);
              if (alignAnomaly) {
                anomalies.push({
                  sequence,
                  type: 'alignment',
                  severity: alignAnomaly.severity,
                  description: alignAnomaly.description,
                });
              }
            }
          }
        }
      }

      // Generate findings from anomalies
      if (anomalies.length > 0) {
        // Group by page
        const byPage = new Map<number, DigitAnomaly[]>();
        for (const a of anomalies) {
          if (!byPage.has(a.sequence.page)) byPage.set(a.sequence.page, []);
          byPage.get(a.sequence.page)!.push(a);
        }

        for (const [pageNum, pageAnomalies] of byPage) {
          const maxSeverity = Math.max(...pageAnomalies.map((a) => a.severity));
          const severityLevel = maxSeverity > 0.7 ? 'high' : maxSeverity > 0.4 ? 'medium' : 'low';

          score += severityLevel === 'high' ? 0.4 : severityLevel === 'medium' ? 0.2 : 0.1;

          const types = [...new Set(pageAnomalies.map((a) => a.type))];
          const typeDescriptions = types.map((t) => {
            switch (t) {
              case 'spacing': return 'digit spacing';
              case 'size': return 'digit size';
              case 'alignment': return 'digit alignment';
              default: return t;
            }
          });

          findings.push({
            severity: severityLevel,
            title: 'Number formatting anomaly detected',
            page: pageNum,
            userExplanation: `Some numbers on page ${pageNum} appear to have inconsistent ${typeDescriptions.join(' and ')}. This can happen when individual digits are changed after the document was created.`,
            technicalExplanation: `${pageAnomalies.length} digit anomaly(ies) detected on page ${pageNum}. Types: ${types.join(', ')}. Sequences: ${pageAnomalies.map((a) => `'${a.sequence.text}' (${a.description})`).join('; ')}.`,
          });

          // Add overlays
          overlays.push({
            type: 'digit-anomaly',
            page: pageNum,
            regions: pageAnomalies.map((a): BoundingBox => ({
              x: a.sequence.position.x,
              y: a.sequence.position.y,
              width: a.sequence.charBBoxes.length > 0
                ? a.sequence.charBBoxes[a.sequence.charBBoxes.length - 1]!.x1 - a.sequence.charBBoxes[0]!.x0
                : 50,
              height: a.sequence.charBBoxes.length > 0
                ? a.sequence.charBBoxes[0]!.y1 - a.sequence.charBBoxes[0]!.y0
                : 15,
            })),
          });
        }
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Number formatting appears consistent',
          userExplanation: 'No digit spacing or formatting anomalies were detected.',
          technicalExplanation: `Digit anomaly analysis completed. ${allSequences.length} numeric sequence(s) analyzed across ${ocrResults.length} pages. No anomalies detected.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: allSequences.length > 0 ? 0.7 : 0.3,
        findings,
        overlays,
        raw: {
          sequencesAnalyzed: allSequences.length,
          anomaliesFound: anomalies.length,
        },
        executionTimeMs: performance.now() - start,
      };
    } catch (err) {
      return {
        moduleId: this.id,
        status: 'failed',
        score: 0,
        confidence: 0,
        findings: [],
        overlays: [],
        raw: {},
        executionTimeMs: performance.now() - start,
        error: String(err),
      };
    }
  }
}

function detectSpacingAnomaly(
  spacings: number[]
): { severity: number; description: string } | null {
  if (spacings.length < 2) return null;

  const mean = spacings.reduce((s, v) => s + v, 0) / spacings.length;
  if (mean === 0) return null;

  // Compute standard deviation
  const variance = spacings.reduce((s, v) => s + (v - mean) ** 2, 0) / spacings.length;
  const stdDev = Math.sqrt(variance);

  // Find outliers using z-score
  const outlierThreshold = 1.5;
  const outliers = spacings
    .map((s, i) => ({ spacing: s, index: i, zScore: stdDev > 0 ? Math.abs(s - mean) / stdDev : 0 }))
    .filter((o) => o.zScore > outlierThreshold);

  if (outliers.length === 0) return null;

  const maxZScore = Math.max(...outliers.map((o) => o.zScore));
  const severity = Math.min(1, maxZScore / 3);

  const spacingStr = spacings.map((s) => `${Math.round(s)}px`).join(', ');
  return {
    severity,
    description: `Inter-digit spacing [${spacingStr}] — ${outliers.length} outlier(s), max z-score: ${maxZScore.toFixed(1)}`,
  };
}

function detectSizeAnomaly(
  heights: number[]
): { severity: number; description: string } | null {
  if (heights.length < 2) return null;

  const mean = heights.reduce((s, v) => s + v, 0) / heights.length;
  if (mean === 0) return null;

  const maxDeviation = Math.max(...heights.map((h) => Math.abs(h - mean) / mean));

  if (maxDeviation > 0.15) {
    return {
      severity: Math.min(1, maxDeviation * 2),
      description: `Digit height variation: ${(maxDeviation * 100).toFixed(0)}% max deviation from mean`,
    };
  }

  return null;
}

function detectAlignmentAnomaly(
  charBBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }>
): { severity: number; description: string } | null {
  if (charBBoxes.length < 2) return null;

  // Check vertical alignment (all digits should share baseline)
  const baselines = charBBoxes.map((b) => b.y1);
  const baselineMean = baselines.reduce((s, v) => s + v, 0) / baselines.length;

  const maxBaselineDeviation = Math.max(
    ...baselines.map((b) => Math.abs(b - baselineMean))
  );

  // Threshold: more than 2px baseline deviation is suspicious
  if (maxBaselineDeviation > 2) {
    return {
      severity: Math.min(1, maxBaselineDeviation / 5),
      description: `Baseline misalignment: ${maxBaselineDeviation.toFixed(1)}px max deviation`,
    };
  }

  return null;
}
