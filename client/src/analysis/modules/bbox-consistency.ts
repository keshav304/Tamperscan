/**
 * Bounding Box Consistency Module — §6.7
 * ID: bboxConsistency · Weight: 0.08 · Profiles: Standard, Deep
 *
 * Compares pdf.js text bounding boxes against OCR bounding boxes.
 * Significant misalignment indicates image overlay tampering
 * (whiteout + retype pattern). Very strong forensic signal.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
  OverlayData,
  BoundingBox,
} from '../types';

interface BBoxMismatch {
  page: number;
  pdfPosition: { x: number; y: number };
  ocrPosition: { x: number; y: number };
  offset: number;
  text: string;
}

export class BBoxConsistencyModule implements DetectionModule {
  id = 'bboxConsistency' as const;
  name = 'BBoxConsistencyModule';
  displayName = 'Text Position Check';
  description = 'Compares text positions between PDF layer and visible content';
  weight = 0.08;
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
        dpi: number;
      }>;

      const ocrResults = input.ocrResults as Array<{
        page: number;
        words: Array<{
          text: string;
          bbox: { x0: number; y0: number; x1: number; y1: number };
        }>;
      }>;

      if (!ocrResults || ocrResults.length === 0 || !pageImages || pageImages.length === 0) {
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
          error: 'OCR results or page images not available',
        };
      }

      const pdfDoc = input.pdfDocument as import('pdfjs-dist').PDFDocumentProxy;
      const allMismatches: BBoxMismatch[] = [];
      const offsetThreshold = 5; // pixels — accounting for render DPI scaling

      for (const ocrPage of ocrResults) {
        if (!ocrPage.words || ocrPage.words.length === 0) continue;

        // Get pdf.js text items for this page
        let pdfTextItems: Array<{ str: string; transform: number[] }> = [];
        try {
          const page = await pdfDoc.getPage(ocrPage.page);
          const textContent = await page.getTextContent();
          pdfTextItems = textContent.items
            .filter((item) => 'str' in item && (item as { str: string }).str.trim().length > 0)
            .map((item) => {
              const typed = item as { str: string; transform: number[] };
              return { str: typed.str, transform: typed.transform };
            });
        } catch {
          continue;
        }

        if (pdfTextItems.length === 0) continue;

        // Match OCR words with PDF text items by content similarity
        for (const ocrWord of ocrPage.words) {
          if (ocrWord.text.trim().length < 2) continue;

          // Find closest matching pdf text item
          const matchedPdfItem = findClosestMatch(ocrWord.text, pdfTextItems);
          if (!matchedPdfItem) continue;

          // Extract positions
          const pdfX = matchedPdfItem.transform[4]!;
          const pdfY = matchedPdfItem.transform[5]!;
          const ocrX = ocrWord.bbox.x0;
          const ocrY = ocrWord.bbox.y0;

          // Compute offset (accounting for coordinate system differences)
          // pdf.js uses bottom-left origin, OCR uses top-left origin
          const pageImg = pageImages.find((p) => p.page === ocrPage.page);
          const scaleFactor = pageImg ? pageImg.dpi / 72 : 1;

          const scaledPdfX = pdfX * scaleFactor;
          const scaledPdfY = pageImg ? pageImg.height - pdfY * scaleFactor : pdfY * scaleFactor;
          const offset = Math.sqrt(
            (scaledPdfX - ocrX) ** 2 + (scaledPdfY - ocrY) ** 2
          );

          if (offset > offsetThreshold) {
            allMismatches.push({
              page: ocrPage.page,
              pdfPosition: { x: pdfX, y: pdfY },
              ocrPosition: { x: ocrX, y: ocrY },
              offset,
              text: ocrWord.text,
            });
          }
        }
      }

      // Analyze mismatches
      if (allMismatches.length > 0) {
        // Group by page
        const byPage = new Map<number, BBoxMismatch[]>();
        for (const m of allMismatches) {
          if (!byPage.has(m.page)) byPage.set(m.page, []);
          byPage.get(m.page)!.push(m);
        }

        for (const [pageNum, pageMismatches] of byPage) {
          const avgOffset = pageMismatches.reduce((s, m) => s + m.offset, 0) / pageMismatches.length;

          // Check if mismatches are selective (only some regions)
          const isSelective = pageMismatches.length < 10; // Only a few items misaligned
          const severity = isSelective ? 'critical' : avgOffset > 10 ? 'high' : 'medium';

          score += severity === 'critical' ? 0.5 : severity === 'high' ? 0.3 : 0.15;

          findings.push({
            severity,
            title: isSelective
              ? 'Selective text position mismatch'
              : 'Text position mismatch',
            page: pageNum,
            userExplanation: isSelective
              ? `The position of some text on page ${pageNum} doesn't match where it actually appears. This pattern is consistent with someone covering original text and placing new text over it.`
              : `Text positions on page ${pageNum} show misalignment between the stored text and what's visible. This may indicate text overlay modifications.`,
            whyItMatters: isSelective
              ? 'This "whiteout and retype" pattern is one of the strongest signs of tampering — the original text position in the PDF data doesn\'t match where the visible text sits on the page.'
              : 'When stored text coordinates don\'t match what\'s visible, it may mean the visible content was overlaid on top of the original.',
            evidenceItems: [
              { label: 'Misaligned items', value: `${pageMismatches.length} text item(s)`, type: 'found' },
              { label: 'Avg position offset', value: `${avgOffset.toFixed(1)}px`, type: 'warning' },
              { label: 'Threshold', value: `${offsetThreshold}px`, type: 'expected' },
              ...pageMismatches.slice(0, 3).map(m => ({
                label: `"${m.text}"` as string,
                value: `offset ${m.offset.toFixed(1)}px (stored: ${m.pdfPosition.x.toFixed(0)},${m.pdfPosition.y.toFixed(0)} → visible: ${m.ocrPosition.x.toFixed(0)},${m.ocrPosition.y.toFixed(0)})` as string,
                type: 'comparison' as const,
              })),
            ],
            technicalExplanation: `Text bounding box misalignment on page ${pageNum}. ${pageMismatches.length} misaligned item(s). Average offset: ${avgOffset.toFixed(1)}px. Threshold: ${offsetThreshold}px. ${isSelective ? 'Selective region misalignment — consistent with whiteout + retype pattern.' : ''}`,
          });

          overlays.push({
            type: 'bbox-mismatch',
            page: pageNum,
            regions: pageMismatches.map((m): BoundingBox => ({
              x: m.ocrPosition.x,
              y: m.ocrPosition.y,
              width: 50,
              height: 15,
            })),
          });
        }
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Text positions are consistent',
          userExplanation: 'Text position checks show the stored text layer aligns with the visible content.',
          technicalExplanation: `BBox consistency check completed. All matched text items are within ${offsetThreshold}px alignment threshold.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: allMismatches.length > 0 ? 0.85 : 0.7,
        findings,
        overlays,
        raw: {
          totalMismatches: allMismatches.length,
          threshold: offsetThreshold,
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

function findClosestMatch(
  ocrText: string,
  pdfItems: Array<{ str: string; transform: number[] }>
): { str: string; transform: number[] } | null {
  const normalized = ocrText.toLowerCase().trim();
  let bestMatch: { str: string; transform: number[] } | null = null;
  let bestScore = 0;

  for (const item of pdfItems) {
    const itemNorm = item.str.toLowerCase().trim();
    if (itemNorm.length === 0) continue;

    // Exact match
    if (itemNorm === normalized) return item;

    // Partial match (OCR word contained in PDF item or vice versa)
    if (itemNorm.includes(normalized) || normalized.includes(itemNorm)) {
      const matchScore = Math.min(itemNorm.length, normalized.length) /
        Math.max(itemNorm.length, normalized.length);
      if (matchScore > bestScore && matchScore > 0.5) {
        bestScore = matchScore;
        bestMatch = item;
      }
    }
  }

  return bestMatch;
}
