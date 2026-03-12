/**
 * Smart Page Sampling — §10.4
 *
 * For large PDFs (> 30 pages), selects a representative subset of pages
 * for render-dependent analysis (OCR, image forensics, ML).
 * Structural modules always analyze ALL pages.
 *
 * Sampling Strategy:
 * - 1–30 pages: All pages
 * - 31–80 pages: ~20 pages (first 3 + last 2 + evenly spaced + 3 random)
 * - 81–200 pages: ~15 pages (first 3 + last 2 + evenly spaced + 5 random)
 *
 * Random pages use a deterministic seed (file hash) so re-scanning the
 * same file always produces the same sample.
 */

export interface SamplingResult {
  pages: number[];          // 1-indexed page numbers to render
  totalPages: number;
  isSampled: boolean;       // true if not all pages are included
  samplingMessage: string;  // User-facing message
}

export function selectPages(
  totalPages: number,
  fileHash: string
): SamplingResult {
  if (totalPages <= 30) {
    return {
      pages: Array.from({ length: totalPages }, (_, i) => i + 1),
      totalPages,
      isSampled: false,
      samplingMessage: `All ${totalPages} pages will be analyzed.`,
    };
  }

  const selected = new Set<number>();

  // Always include first 3 pages
  for (let i = 1; i <= Math.min(3, totalPages); i++) {
    selected.add(i);
  }

  // Always include last 2 pages
  for (let i = Math.max(1, totalPages - 1); i <= totalPages; i++) {
    selected.add(i);
  }

  // Determine target count and random count
  let targetCount: number;
  let randomCount: number;

  if (totalPages <= 80) {
    targetCount = 20;
    randomCount = 3;
  } else {
    targetCount = 15;
    randomCount = 5;
  }

  // Add evenly spaced middle pages
  const spacedCount = targetCount - selected.size - randomCount;
  if (spacedCount > 0) {
    const step = (totalPages - 1) / (spacedCount + 1);
    for (let i = 1; i <= spacedCount; i++) {
      const page = Math.round(1 + step * i);
      if (page >= 1 && page <= totalPages) {
        selected.add(page);
      }
    }
  }

  // Add deterministic random pages using file hash as seed
  const seed = hashToSeed(fileHash);
  let rng = seed;
  let added = 0;
  let attempts = 0;
  while (added < randomCount && attempts < 100) {
    rng = mulberry32(rng);
    const page = 1 + Math.abs(rng % totalPages);
    if (!selected.has(page)) {
      selected.add(page);
      added++;
    }
    attempts++;
  }

  const pages = [...selected].sort((a, b) => a - b);

  return {
    pages,
    totalPages,
    isSampled: true,
    samplingMessage: `${pages.length} of ${totalPages} pages will be analyzed. Structural checks cover all pages.`,
  };
}

/**
 * Determines adaptive DPI based on page content and device capabilities.
 */
export function getAdaptiveDPI(
  pageType: 'text-heavy' | 'image-heavy' | 'mixed',
  deviceTier: 'low' | 'medium' | 'high',
  deviceMemoryGB: number | null,
  pageWidthPt: number,
  pageHeightPt: number
): number {
  const effectiveMemory = deviceMemoryGB ?? 4;

  // Memory-constrained devices
  if (effectiveMemory < 4) return 100;

  // Small pages need higher DPI for legible OCR
  const isSmallPage = pageWidthPt < 420 || pageHeightPt < 595; // < A5

  if (isSmallPage) return 180;

  switch (deviceTier) {
    case 'high':
      return pageType === 'text-heavy' ? 150 : 150;
    case 'medium':
      return pageType === 'text-heavy' ? 120 : 150;
    case 'low':
      return pageType === 'text-heavy' ? 120 : 100;
    default:
      return 120;
  }
}

/** Convert hex hash string to numeric seed */
function hashToSeed(hash: string): number {
  let seed = 0;
  for (let i = 0; i < Math.min(hash.length, 8); i++) {
    seed = (seed << 4) | parseInt(hash[i]!, 16);
  }
  return seed >>> 0;
}

/** Simple deterministic PRNG (Mulberry32) */
function mulberry32(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0);
}
