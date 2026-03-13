/**
 * Image Forensics Module — §6.6.1
 * ID: imageForensics · Weight: 0.20 · Profiles: Standard (ELA only), Deep (all sub-modules)
 *
 * Implements Error Level Analysis (ELA) to detect regions of a page
 * that have different compression histories, indicating post-save manipulation.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
  OverlayData,
  BoundingBox,
} from '../types';

interface ELARegion {
  x: number;
  y: number;
  width: number;
  height: number;
  intensity: number; // Average ELA intensity in this region
}

export class ImageForensicsModule implements DetectionModule {
  id = 'imageForensics' as const;
  name = 'ImageForensicsModule';
  displayName = 'Image Analysis';
  description = 'Error Level Analysis and image manipulation detection';
  weight = 0.20;
  profiles = ['standard' as const, 'deep' as const];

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

      const elaResults: Array<{
        page: number;
        avgIntensity: number;
        maxIntensity: number;
        suspiciousRegions: ELARegion[];
      }> = [];

      for (let i = 0; i < pageImages.length; i++) {
        const pageImage = pageImages[i]!;

        if (input?.emit) {
          input.emit({
            type: 'PAGE_PROGRESS',
            timestamp: Date.now(),
            data: {
              page: i + 1,
              totalPages: pageImages.length,
              moduleId: this.id,
              message: `Analyzing image on page ${pageImage.page}...`,
            },
          });
        }

        // Perform ELA
        const elaResult = await performELA(
          pageImage.imageData,
          pageImage.width,
          pageImage.height
        );

        elaResults.push({
          page: pageImage.page,
          ...elaResult,
        });

        // Analyze ELA results
        if (elaResult.suspiciousRegions.length > 0) {
          const avgSuspicious = elaResult.suspiciousRegions.reduce(
            (s, r) => s + r.intensity, 0
          ) / elaResult.suspiciousRegions.length;

          const severity = avgSuspicious > 3.0 ? 'high' : avgSuspicious > 2.0 ? 'medium' : 'low';
          score += severity === 'high' ? 0.4 : severity === 'medium' ? 0.25 : 0.1;

          findings.push({
            severity,
            title: 'Image compression differences detected',
            page: pageImage.page,
            userExplanation: `Some areas of page ${pageImage.page} show image compression differences. This can happen if parts of the document were modified after the file was originally created.`,
            whyItMatters: 'When part of a document image is edited and re-saved, the modified area gets compressed differently than the original. This leaves a visible "fingerprint" that our analysis can detect.',
            evidenceItems: [
              { label: 'Suspicious regions', value: `${elaResult.suspiciousRegions.length} area(s)`, type: 'found' },
              { label: 'Max intensity', value: `${elaResult.maxIntensity.toFixed(1)}× above average`, type: 'warning' },
              { label: 'Avg suspicious intensity', value: `${avgSuspicious.toFixed(1)}× page average`, type: 'comparison' },
              { label: 'Normal range', value: 'Uniform compression (< 1.5×)', type: 'expected' },
            ],
            technicalExplanation: `High error-level variance detected via ELA. ${elaResult.suspiciousRegions.length} suspicious region(s). Max intensity: ${elaResult.maxIntensity.toFixed(1)}× average. Average suspicious intensity: ${avgSuspicious.toFixed(1)}×.`,
          });

          // Add overlay data for suspicious regions
          overlays.push({
            type: 'ela-heatmap',
            page: pageImage.page,
            regions: elaResult.suspiciousRegions.map((r): BoundingBox => ({
              x: r.x,
              y: r.y,
              width: r.width,
              height: r.height,
            })),
            data: { intensities: elaResult.suspiciousRegions.map((r) => r.intensity) },
          });
        }
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'No image manipulation detected',
          userExplanation: 'Error Level Analysis found consistent compression levels across all analyzed pages.',
          technicalExplanation: `ELA completed on ${pageImages.length} pages. No significant error-level variance detected. All regions within normal compression parameters.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: pageImages.length > 0 ? 0.75 : 0.3,
        findings,
        overlays,
        raw: {
          elaResults: elaResults.map((r) => ({
            page: r.page,
            avgIntensity: r.avgIntensity,
            maxIntensity: r.maxIntensity,
            suspiciousRegionCount: r.suspiciousRegions.length,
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
 * Perform Error Level Analysis on an image.
 *
 * 1. Re-compress the image as JPEG at quality 95
 * 2. Compute per-pixel absolute difference
 * 3. Find regions with higher-than-average error levels
 */
async function performELA(
  imageData: ImageData,
  width: number,
  height: number
): Promise<{
  avgIntensity: number;
  maxIntensity: number;
  suspiciousRegions: ELARegion[];
}> {
  // Create original canvas
  const origCanvas = document.createElement('canvas');
  origCanvas.width = width;
  origCanvas.height = height;
  const origCtx = origCanvas.getContext('2d');
  if (!origCtx) {
    return { avgIntensity: 0, maxIntensity: 0, suspiciousRegions: [] };
  }
  origCtx.putImageData(imageData, 0, 0);

  // Re-compress as JPEG at quality 95
  const blob = await new Promise<Blob>((resolve, reject) => {
    origCanvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to create blob from canvas'));
    }, 'image/jpeg', 0.95);
  });

  // Decode recompressed image
  const recompressedBitmap = await createImageBitmap(blob);
  const reCanvas = document.createElement('canvas');
  reCanvas.width = width;
  reCanvas.height = height;
  const reCtx = reCanvas.getContext('2d');
  if (!reCtx) {
    return { avgIntensity: 0, maxIntensity: 0, suspiciousRegions: [] };
  }
  reCtx.drawImage(recompressedBitmap, 0, 0);
  const reData = reCtx.getImageData(0, 0, width, height);

  // Compute per-pixel ELA difference
  const origPixels = imageData.data;
  const rePixels = reData.data;
  const elaValues = new Float32Array(width * height);
  let totalIntensity = 0;

  for (let i = 0; i < origPixels.length; i += 4) {
    const dr = Math.abs(origPixels[i]! - rePixels[i]!);
    const dg = Math.abs(origPixels[i + 1]! - rePixels[i + 1]!);
    const db = Math.abs(origPixels[i + 2]! - rePixels[i + 2]!);
    const intensity = (dr + dg + db) / 3;
    elaValues[i / 4] = intensity;
    totalIntensity += intensity;
  }

  const pixelCount = width * height;
  const avgIntensity = totalIntensity / pixelCount;

  // Find suspicious regions using block analysis
  const blockSize = 32;
  const suspiciousRegions: ELARegion[] = [];
  let maxIntensity = 0;
  const threshold = avgIntensity * 2.5; // Region is suspicious if > 2.5× average

  for (let by = 0; by < height; by += blockSize) {
    for (let bx = 0; bx < width; bx += blockSize) {
      let blockSum = 0;
      let blockCount = 0;

      for (let y = by; y < Math.min(by + blockSize, height); y++) {
        for (let x = bx; x < Math.min(bx + blockSize, width); x++) {
          blockSum += elaValues[y * width + x]!;
          blockCount++;
        }
      }

      const blockAvg = blockSum / blockCount;
      if (blockAvg > threshold && blockAvg > 5) {
        const relativeIntensity = blockAvg / (avgIntensity || 1);
        maxIntensity = Math.max(maxIntensity, relativeIntensity);

        suspiciousRegions.push({
          x: bx,
          y: by,
          width: Math.min(blockSize, width - bx),
          height: Math.min(blockSize, height - by),
          intensity: relativeIntensity,
        });
      }
    }
  }

  // Merge adjacent regions
  const mergedRegions = mergeAdjacentRegions(suspiciousRegions, blockSize);

  // Clean up
  origCanvas.width = 0;
  origCanvas.height = 0;
  reCanvas.width = 0;
  reCanvas.height = 0;
  recompressedBitmap.close();

  return {
    avgIntensity,
    maxIntensity,
    suspiciousRegions: mergedRegions,
  };
}

function mergeAdjacentRegions(regions: ELARegion[], tolerance: number): ELARegion[] {
  if (regions.length <= 1) return regions;

  const merged: ELARegion[] = [];
  const used = new Set<number>();

  for (let i = 0; i < regions.length; i++) {
    if (used.has(i)) continue;
    let r = { ...regions[i]! };
    used.add(i);

    let changed = true;
    while (changed) {
      changed = false;
      for (let j = 0; j < regions.length; j++) {
        if (used.has(j)) continue;
        const other = regions[j]!;
        if (
          Math.abs(r.x - other.x) <= tolerance &&
          Math.abs(r.y - other.y) <= tolerance
        ) {
          const newX = Math.min(r.x, other.x);
          const newY = Math.min(r.y, other.y);
          r = {
            x: newX,
            y: newY,
            width: Math.max(r.x + r.width, other.x + other.width) - newX,
            height: Math.max(r.y + r.height, other.y + other.height) - newY,
            intensity: Math.max(r.intensity, other.intensity),
          };
          used.add(j);
          changed = true;
        }
      }
    }
    merged.push(r);
  }

  return merged;
}
