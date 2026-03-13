/**
 * Noise Consistency Analysis Module — §6.6.3
 * ID: noiseAnalysis · Profiles: Deep only
 *
 * Extracts noise residual using a high-pass filter and computes
 * local noise variance in a sliding window. Regions with significantly
 * different noise variance indicate splicing or compositing.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
  OverlayData,
  BoundingBox,
} from '../types';

interface NoiseRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  variance: number;
  deviation: number; // How many times the page average
}

export class NoiseAnalysisModule implements DetectionModule {
  id = 'noiseAnalysis' as const;
  name = 'NoiseAnalysisModule';
  displayName = 'Image Noise Check';
  description = 'Checks for noise consistency across image regions';
  weight = 0; // Weight is part of imageForensics umbrella
  profiles = ['deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    const overlays: OverlayData[] = [];
    let score = 0;

    try {
      const pageImages = input.pageImages as Array<{
        page: number;
        imageData: ImageData;
        width: number;
        height: number;
      }>;

      if (!pageImages || pageImages.length === 0) {
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
          error: 'No rendered page images available',
        };
      }

      const noiseResults: Array<{
        page: number;
        avgVariance: number;
        inconsistentRegions: NoiseRegion[];
      }> = [];

      for (const pageImage of pageImages) {
        input.emit({
          type: 'LOG',
          timestamp: Date.now(),
          data: {
            message: `Noise analysis on page ${pageImage.page}...`,
            level: 'detail',
            moduleId: this.id,
          },
        });

        const result = analyzeNoiseConsistency(
          pageImage.imageData,
          pageImage.width,
          pageImage.height
        );

        noiseResults.push({ page: pageImage.page, ...result });

        if (result.inconsistentRegions.length > 0) {
          const maxDeviation = Math.max(
            ...result.inconsistentRegions.map((r) => r.deviation)
          );

          const severity = maxDeviation > 3.0 ? 'high' : maxDeviation > 2.0 ? 'medium' : 'low';
          score += severity === 'high' ? 0.35 : severity === 'medium' ? 0.2 : 0.1;

          findings.push({
            severity,
            title: 'Image noise inconsistency detected',
            page: pageImage.page,
            userExplanation: `Some parts of page ${pageImage.page} have a different image quality than the rest. This can happen when content from another source is pasted into the document.`,
            whyItMatters: 'Every image has a natural "noise" pattern. When part of an image is spliced in from a different source, it brings a different noise pattern — like a patch of different fabric on a shirt.',
            evidenceItems: [
              { label: 'Inconsistent regions', value: `${result.inconsistentRegions.length} area(s)`, type: 'found' },
              { label: 'Max deviation', value: `${maxDeviation.toFixed(1)}× page average`, type: 'warning' },
              { label: 'Page avg noise', value: `variance = ${result.avgVariance.toFixed(1)}`, type: 'detail' },
              { label: 'Expected', value: 'Uniform noise variance across entire page', type: 'expected' },
            ],
            technicalExplanation: `Noise variance inconsistency detected. ${result.inconsistentRegions.length} region(s) with anomalous noise. Max deviation: ${maxDeviation.toFixed(1)}× page average variance (σ²=${result.avgVariance.toFixed(1)}).`,
          });

          overlays.push({
            type: 'noise-map',
            page: pageImage.page,
            regions: result.inconsistentRegions.map((r): BoundingBox => ({
              x: r.x,
              y: r.y,
              width: r.width,
              height: r.height,
            })),
          });
        }
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Noise levels are consistent',
          userExplanation: 'Image noise patterns are consistent across all analyzed pages.',
          technicalExplanation: `Noise consistency analysis completed on ${pageImages.length} pages. No significant variance deviations detected.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: 0.6,
        findings,
        overlays,
        raw: {
          noiseResults: noiseResults.map((r) => ({
            page: r.page,
            avgVariance: r.avgVariance,
            inconsistentRegionCount: r.inconsistentRegions.length,
          })),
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

/**
 * Analyze noise consistency using a high-pass filter + sliding window variance.
 */
function analyzeNoiseConsistency(
  imageData: ImageData,
  width: number,
  height: number
): { avgVariance: number; inconsistentRegions: NoiseRegion[] } {
  const pixels = imageData.data;

  // Convert to grayscale
  const gray = new Float32Array(width * height);
  for (let i = 0; i < pixels.length; i += 4) {
    gray[i / 4] = pixels[i]! * 0.299 + pixels[i + 1]! * 0.587 + pixels[i + 2]! * 0.114;
  }

  // Apply 3x3 Laplacian high-pass filter to extract noise residual
  const noise = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const laplacian =
        -gray[(y - 1) * width + x]! -
        gray[y * width + (x - 1)]! +
        4 * gray[idx]! -
        gray[y * width + (x + 1)]! -
        gray[(y + 1) * width + x]!;
      noise[idx] = laplacian;
    }
  }

  // Compute local variance in blocks
  const blockSize = 64;
  const variances: Array<{ x: number; y: number; variance: number }> = [];

  for (let by = 0; by <= height - blockSize; by += blockSize) {
    for (let bx = 0; bx <= width - blockSize; bx += blockSize) {
      let sum = 0;
      let sumSq = 0;
      let count = 0;

      for (let y = by; y < by + blockSize; y++) {
        for (let x = bx; x < bx + blockSize; x++) {
          const val = noise[y * width + x]!;
          sum += val;
          sumSq += val * val;
          count++;
        }
      }

      const mean = sum / count;
      const variance = sumSq / count - mean * mean;
      variances.push({ x: bx, y: by, variance: Math.abs(variance) });
    }
  }

  if (variances.length === 0) {
    return { avgVariance: 0, inconsistentRegions: [] };
  }

  // Compute average variance
  const avgVariance = variances.reduce((s, v) => s + v.variance, 0) / variances.length;

  // Find regions with anomalous variance (> 2× or < 0.3× average)
  const inconsistentRegions: NoiseRegion[] = [];
  const threshold = 2.0;

  for (const block of variances) {
    if (avgVariance > 0) {
      const deviation = block.variance / avgVariance;
      if (deviation > threshold || deviation < 1 / threshold) {
        inconsistentRegions.push({
          x: block.x,
          y: block.y,
          width: blockSize,
          height: blockSize,
          variance: block.variance,
          deviation,
        });
      }
    }
  }

  return { avgVariance, inconsistentRegions };
}
