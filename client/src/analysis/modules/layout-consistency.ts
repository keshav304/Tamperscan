/**
 * Layout Consistency Detection Module — §6.10
 * ID: layout · Weight: 0.08 · Profiles: Quick, Standard, Deep
 *
 * Checks text alignment consistency, line spacing, font size consistency,
 * and overlapping text regions using text positions from pdf.js and
 * OCR bounding boxes.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
  OverlayData,
  BoundingBox,
} from '../types';
import type { PDFDocumentProxy } from 'pdfjs-dist';

interface TextLine {
  y: number;
  x: number;
  text: string;
  fontSize: number;
  page: number;
}

export class LayoutConsistencyModule implements DetectionModule {
  id = 'layout' as const;
  name = 'LayoutConsistencyModule';
  displayName = 'Layout Check';
  description = 'Checks text alignment, margins, and spacing consistency';
  weight = 0.08;
  profiles = ['quick' as const, 'standard' as const, 'deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    const overlays: OverlayData[] = [];
    let score = 0;

    try {
      const pdfDoc = input.pdfDocument as PDFDocumentProxy;

      const allLines: TextLine[] = [];

      // Extract text positions from all pages
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const page = await pdfDoc.getPage(p);
        const textContent = await page.getTextContent();

        for (const item of textContent.items) {
          if (!('str' in item) || !item.str.trim()) continue;
          const typedItem = item as {
            str: string;
            transform: number[];
            height: number;
          };
          allLines.push({
            x: typedItem.transform[4]!,
            y: typedItem.transform[5]!,
            text: typedItem.str,
            fontSize: typedItem.height || Math.abs(typedItem.transform[3]!),
            page: p,
          });
        }
      }

      if (allLines.length === 0) {
        return {
          moduleId: this.id,
          status: 'success',
          score: 0,
          confidence: 0.3,
          findings: [{
            severity: 'info',
            title: 'No text content to analyze',
            userExplanation: 'This document has no extractable text for layout analysis.',
            technicalExplanation: 'No text items found via pdf.js getTextContent(). Layout analysis skipped.',
          }],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
        };
      }

      // Group lines by page
      const byPage = new Map<number, TextLine[]>();
      for (const line of allLines) {
        if (!byPage.has(line.page)) byPage.set(line.page, []);
        byPage.get(line.page)!.push(line);
      }

      for (const [pageNum, pageLines] of byPage) {
        if (pageLines.length < 5) continue; // Need enough lines to detect patterns

        // Sort by Y position (top to bottom in PDF coordinates: higher Y = higher on page)
        const sortedLines = [...pageLines].sort((a, b) => b.y - a.y);

        // Check 1: Margin deviations
        const margins = detectMarginDeviations(sortedLines);
        if (margins) {
          score += 0.15;
          findings.push({
            severity: 'medium',
            title: 'Margin deviation detected',
            page: pageNum,
            userExplanation: `Some text on page ${pageNum} has different margins than the rest of the page. This can indicate that text was added or changed.`,
            whyItMatters: 'When someone adds or replaces text in a document, the new text often doesn\'t align perfectly with the original margins. Think of it like pasting a sticker slightly off-center.',
            evidenceItems: [
              { label: 'Issue', value: margins.technicalDetail.split('.')[0]!, type: 'found' },
              { label: 'Expected', value: 'Consistent margins throughout page', type: 'expected' },
            ],
            technicalExplanation: margins.technicalDetail,
          });

          overlays.push({
            type: 'layout-anomaly',
            page: pageNum,
            regions: margins.regions,
          });
        }

        // Check 2: Line spacing inconsistency
        const spacing = detectSpacingInconsistency(sortedLines);
        if (spacing) {
          score += 0.15;
          findings.push({
            severity: 'medium',
            title: 'Line spacing inconsistency',
            page: pageNum,
            userExplanation: `Lines on page ${pageNum} have inconsistent spacing. Some lines are closer together or further apart than the document's normal spacing.`,
            whyItMatters: 'Inserted or replaced text often has slightly different line spacing compared to the surrounding text — like squeezing an extra line into a paragraph.',
            evidenceItems: [
              { label: 'Issue', value: spacing.technicalDetail.split('.')[0]!, type: 'found' },
              { label: 'Expected', value: 'Uniform line spacing throughout sections', type: 'expected' },
            ],
            technicalExplanation: spacing.technicalDetail,
          });
        }

        // Check 3: Font size inconsistency within sections
        const fontSizeIssue = detectFontSizeInconsistency(sortedLines);
        if (fontSizeIssue) {
          score += 0.1;
          findings.push({
            severity: 'medium',
            title: 'Font size inconsistency',
            page: pageNum,
            userExplanation: `Text on page ${pageNum} uses inconsistent font sizes within what appears to be the same section.`,
            whyItMatters: 'Text that was added or replaced often has a slightly different size than the original text, even if it looks similar at first glance.',
            evidenceItems: [
              { label: 'Issue', value: fontSizeIssue.technicalDetail.split('.')[0]!, type: 'found' },
              { label: 'Expected', value: 'Consistent font sizes within body text sections', type: 'expected' },
            ],
            technicalExplanation: fontSizeIssue.technicalDetail,
          });
        }

        // Check 4: Overlapping text regions
        const overlapping = detectOverlappingText(sortedLines);
        if (overlapping) {
          score += 0.3;
          findings.push({
            severity: 'high',
            title: 'Overlapping text detected',
            page: pageNum,
            userExplanation: `Text on page ${pageNum} overlaps with other content. This pattern is common when text is placed on top of existing content to conceal it.`,
            whyItMatters: 'Overlapping text is a strong indication that new text was placed on top of the original text to change what the document shows — the original text is hidden underneath.',
            evidenceItems: [
              { label: 'Issue', value: overlapping.technicalDetail.split('.')[0]!, type: 'found' },
              { label: 'Expected', value: 'No overlapping text regions', type: 'expected' },
            ],
            technicalExplanation: overlapping.technicalDetail,
          });

          overlays.push({
            type: 'overlapping-text',
            page: pageNum,
            regions: overlapping.regions,
          });
        }
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Layout appears consistent',
          userExplanation: 'Text alignment, spacing, and margins appear consistent throughout the document.',
          technicalExplanation: `Layout analysis completed on ${byPage.size} pages with ${allLines.length} text items. No significant anomalies detected.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: allLines.length > 20 ? 0.7 : 0.4,
        findings,
        overlays,
        raw: {
          totalTextItems: allLines.length,
          pagesAnalyzed: byPage.size,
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

function detectMarginDeviations(
  lines: TextLine[]
): { technicalDetail: string; regions: BoundingBox[] } | null {
  if (lines.length < 5) return null;

  // Get the dominant left margin
  const leftMargins = lines.map((l) => l.x);
  const marginCounts = new Map<number, number>();

  for (const m of leftMargins) {
    const rounded = Math.round(m / 5) * 5; // Round to 5pt grid
    marginCounts.set(rounded, (marginCounts.get(rounded) ?? 0) + 1);
  }

  // Find dominant margin
  let dominantMargin = 0;
  let maxCount = 0;
  for (const [margin, count] of marginCounts) {
    if (count > maxCount) {
      maxCount = count;
      dominantMargin = margin;
    }
  }

  // Find lines that deviate significantly (> 20pt from dominant)
  const deviatingLines = lines.filter((l) => {
    const rounded = Math.round(l.x / 5) * 5;
    return Math.abs(rounded - dominantMargin) > 20;
  });

  // Only flag if a small number deviate (suggesting targeted edits)
  if (deviatingLines.length > 0 && deviatingLines.length < lines.length * 0.3) {
    return {
      technicalDetail: `Left margin anomaly. Dominant margin: ${dominantMargin}pt. ${deviatingLines.length} line(s) deviate by >20pt. Deviating lines at Y: ${deviatingLines.slice(0, 5).map((l) => l.y.toFixed(0)).join(', ')}.`,
      regions: deviatingLines.slice(0, 10).map((l): BoundingBox => ({
        x: l.x,
        y: l.y,
        width: 200,
        height: l.fontSize || 12,
      })),
    };
  }

  return null;
}

function detectSpacingInconsistency(
  lines: TextLine[]
): { technicalDetail: string } | null {
  if (lines.length < 5) return null;

  // Compute line spacings
  const spacings: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const spacing = Math.abs(lines[i - 1]!.y - lines[i]!.y);
    if (spacing > 1 && spacing < 100) {
      spacings.push(spacing);
    }
  }

  if (spacings.length < 3) return null;

  const mean = spacings.reduce((s, v) => s + v, 0) / spacings.length;
  const variance = spacings.reduce((s, v) => s + (v - mean) ** 2, 0) / spacings.length;
  const stdDev = Math.sqrt(variance);

  // Flag if coefficient of variation is high
  const cv = mean > 0 ? stdDev / mean : 0;
  if (cv > 0.35) {
    // Find specific outlier spacings
    const outlierIndices = spacings
      .map((s, i) => ({ spacing: s, index: i, zScore: stdDev > 0 ? Math.abs(s - mean) / stdDev : 0 }))
      .filter((o) => o.zScore > 1.5);

    if (outlierIndices.length > 0) {
      return {
        technicalDetail: `Line spacing anomaly. Mean spacing: ${mean.toFixed(1)}px, StdDev: ${stdDev.toFixed(1)}px (CV: ${(cv * 100).toFixed(0)}%). ${outlierIndices.length} outlier spacing(s) detected.`,
      };
    }
  }

  return null;
}

function detectFontSizeInconsistency(
  lines: TextLine[]
): { technicalDetail: string } | null {
  if (lines.length < 5) return null;

  // Group by approximate font size
  const fontSizes = lines.map((l) => l.fontSize).filter((s) => s > 0);
  if (fontSizes.length < 5) return null;

  // Find dominant body text size
  const sizeCounts = new Map<number, number>();
  for (const size of fontSizes) {
    const rounded = Math.round(size);
    sizeCounts.set(rounded, (sizeCounts.get(rounded) ?? 0) + 1);
  }

  let dominantSize = 0;
  let maxCount = 0;
  for (const [size, count] of sizeCounts) {
    if (count > maxCount) {
      maxCount = count;
      dominantSize = size;
    }
  }

  // Find lines with unusual sizes (not headers/footers)
  const unusualLines = lines.filter((l) => {
    const diff = Math.abs(l.fontSize - dominantSize);
    // Exclude likely headers (much larger) and only flag small deviations
    return diff > 0.5 && diff < 4 && l.fontSize > 0;
  });

  if (unusualLines.length > 0 && unusualLines.length < lines.length * 0.2) {
    return {
      technicalDetail: `Font size inconsistency. Dominant body size: ${dominantSize}pt. ${unusualLines.length} items have slightly different sizes (within 4pt but >0.5pt difference). May indicate text replacement with imperfect formatting.`,
    };
  }

  return null;
}

function detectOverlappingText(
  lines: TextLine[]
): { technicalDetail: string; regions: BoundingBox[] } | null {
  const overlapping: TextLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i]!;
      const b = lines[j]!;

      // Check if two text items occupy approximately the same position
      if (
        Math.abs(a.x - b.x) < 5 &&
        Math.abs(a.y - b.y) < 3 &&
        a.text !== b.text
      ) {
        overlapping.push(a, b);
      }
    }
  }

  if (overlapping.length > 0) {
    const unique = [...new Set(overlapping)];
    return {
      technicalDetail: `${unique.length} text items overlap at approximately the same position. This pattern is consistent with text overlay modifications (whiteout + retype).`,
      regions: unique.slice(0, 10).map((l): BoundingBox => ({
        x: l.x,
        y: l.y,
        width: l.text.length * (l.fontSize * 0.6),
        height: l.fontSize || 12,
      })),
    };
  }

  return null;
}
