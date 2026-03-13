/**
 * Clone Detection Module — §6.6.2
 * ID: cloneDetection · Weight: (part of imageForensics) · Profiles: Deep only
 *
 * Detects copy-paste regions within page images using block-based
 * feature matching. Divides the image into overlapping blocks,
 * computes simple feature vectors, and finds near-identical blocks
 * at different spatial locations.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
  OverlayData,
  BoundingBox,
} from '../types';

interface CloneMatch {
  region1: BoundingBox;
  region2: BoundingBox;
  similarity: number;
}

export class CloneDetectionModule implements DetectionModule {
  id = 'cloneDetection' as const;
  name = 'CloneDetectionModule';
  displayName = 'Copy-Paste Detection';
  description = 'Detects duplicated image regions';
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

      const allMatches: Array<{ page: number; matches: CloneMatch[] }> = [];

      for (const pageImage of pageImages) {
        input.emit({
          type: 'LOG',
          timestamp: Date.now(),
          data: {
            message: `Clone detection on page ${pageImage.page}...`,
            level: 'detail',
            moduleId: this.id,
          },
        });

        const matches = detectClones(
          pageImage.imageData,
          pageImage.width,
          pageImage.height
        );

        if (matches.length > 0) {
          allMatches.push({ page: pageImage.page, matches });

          score += Math.min(0.4, matches.length * 0.1);
          findings.push({
            severity: matches.length > 5 ? 'high' : 'medium',
            title: 'Duplicated image content detected',
            page: pageImage.page,
            userExplanation: `Identical image content was found in ${matches.length} different location(s) on page ${pageImage.page}. This can indicate that part of the document was copied and pasted to cover original content.`,
            whyItMatters: 'Copy-pasting parts of a document image is a common tampering technique — for example, copying a blank area over text to hide it, or duplicating a signature.',
            evidenceItems: [
              { label: 'Matched regions', value: `${matches.length} pair(s) of identical content`, type: 'found' },
              { label: 'Avg similarity', value: `${(matches.reduce((s, m) => s + m.similarity, 0) / matches.length * 100).toFixed(0)}%`, type: 'comparison' },
              { label: 'Expected', value: 'No identical blocks at different locations', type: 'expected' },
            ],
            technicalExplanation: `Clone detection: ${matches.length} matched block pair(s) found. Average similarity: ${(matches.reduce((s, m) => s + m.similarity, 0) / matches.length).toFixed(2)}.`,
          });

          overlays.push({
            type: 'clone-regions',
            page: pageImage.page,
            regions: matches.flatMap((m): BoundingBox[] => [m.region1, m.region2]),
          });
        }
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'No copy-paste regions detected',
          userExplanation: 'No duplicated image regions were found on the analyzed pages.',
          technicalExplanation: `Clone detection completed on ${pageImages.length} pages. No matching block pairs above similarity threshold.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: 0.6,
        findings,
        overlays,
        raw: { allMatches },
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
 * Block-based clone detection using pixel hashing.
 * Divides image into overlapping blocks and finds near-identical
 * blocks at different locations.
 */
function detectClones(
  imageData: ImageData,
  width: number,
  height: number
): CloneMatch[] {
  const blockSize = 16;
  const stepSize = 8; // Overlap
  const minDistance = blockSize * 3; // Minimum distance between matched blocks

  const pixels = imageData.data;
  const blockHashes = new Map<string, Array<{ x: number; y: number }>>();

  // Compute block features
  for (let y = 0; y <= height - blockSize; y += stepSize) {
    for (let x = 0; x <= width - blockSize; x += stepSize) {
      const hash = computeBlockHash(pixels, width, x, y, blockSize);
      if (!blockHashes.has(hash)) {
        blockHashes.set(hash, []);
      }
      blockHashes.get(hash)!.push({ x, y });
    }
  }

  // Find blocks with matches at different locations
  const matches: CloneMatch[] = [];
  const matchedPairs = new Set<string>();

  for (const [, positions] of blockHashes) {
    if (positions.length < 2) continue;

    for (let i = 0; i < positions.length && matches.length < 20; i++) {
      for (let j = i + 1; j < positions.length && matches.length < 20; j++) {
        const p1 = positions[i]!;
        const p2 = positions[j]!;

        // Check minimum distance
        const dist = Math.sqrt(
          (p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2
        );
        if (dist < minDistance) continue;

        const pairKey = `${p1.x},${p1.y}-${p2.x},${p2.y}`;
        if (matchedPairs.has(pairKey)) continue;
        matchedPairs.add(pairKey);

        // Verify similarity more precisely
        const similarity = computeBlockSimilarity(
          pixels, width, p1.x, p1.y, p2.x, p2.y, blockSize
        );

        if (similarity > 0.95) {
          matches.push({
            region1: { x: p1.x, y: p1.y, width: blockSize, height: blockSize },
            region2: { x: p2.x, y: p2.y, width: blockSize, height: blockSize },
            similarity,
          });
        }
      }
    }
  }

  return matches;
}

/** Compute a simple hash for a block of pixels */
function computeBlockHash(
  pixels: Uint8ClampedArray,
  imageWidth: number,
  blockX: number,
  blockY: number,
  blockSize: number
): string {
  // Sample pixels at intervals for a quick hash
  let r = 0, g = 0, b = 0;
  const sampleStep = 4;

  for (let y = 0; y < blockSize; y += sampleStep) {
    for (let x = 0; x < blockSize; x += sampleStep) {
      const idx = ((blockY + y) * imageWidth + (blockX + x)) * 4;
      r += pixels[idx]!;
      g += pixels[idx + 1]!;
      b += pixels[idx + 2]!;
    }
  }

  const samples = Math.ceil(blockSize / sampleStep) ** 2;
  // Quantize to reduce noise sensitivity
  const qr = Math.floor(r / samples / 8);
  const qg = Math.floor(g / samples / 8);
  const qb = Math.floor(b / samples / 8);

  return `${qr},${qg},${qb}`;
}

/** Compute precise pixel-level similarity between two blocks */
function computeBlockSimilarity(
  pixels: Uint8ClampedArray,
  imageWidth: number,
  x1: number, y1: number,
  x2: number, y2: number,
  blockSize: number
): number {
  let totalDiff = 0;
  let pixelCount = 0;

  for (let y = 0; y < blockSize; y++) {
    for (let x = 0; x < blockSize; x++) {
      const idx1 = ((y1 + y) * imageWidth + (x1 + x)) * 4;
      const idx2 = ((y2 + y) * imageWidth + (x2 + x)) * 4;

      const dr = Math.abs(pixels[idx1]! - pixels[idx2]!);
      const dg = Math.abs(pixels[idx1 + 1]! - pixels[idx2 + 1]!);
      const db = Math.abs(pixels[idx1 + 2]! - pixels[idx2 + 2]!);

      totalDiff += (dr + dg + db) / 3;
      pixelCount++;
    }
  }

  const avgDiff = totalDiff / pixelCount;
  return Math.max(0, 1 - avgDiff / 255);
}
