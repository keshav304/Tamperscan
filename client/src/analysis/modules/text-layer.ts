/**
 * Text Layer Detection Module — §6.4
 * ID: textlayer · Weight: 0 (feeds into OCR and BBox modules)
 * Profiles: Quick, Standard, Deep
 *
 * Determines whether each page contains an embedded text layer or is image-only.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
} from '../types';
import type { PDFDocumentProxy } from 'pdfjs-dist';

interface PageTextInfo {
  page: number;
  hasTextLayer: boolean;
  textLength: number;
  itemCount: number;
}

export class TextLayerModule implements DetectionModule {
  id = 'textlayer' as const;
  name = 'TextLayerModule';
  displayName = 'Text Layer Check';
  description = 'Determines if pages have embedded text layers';
  weight = 0; // No independent scoring weight — feeds into OCR and BBox modules
  profiles = ['quick' as const, 'standard' as const, 'deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    let score = 0;

    try {
      const pdfDoc = input.pdfDocument as PDFDocumentProxy;
      const pageInfos: PageTextInfo[] = [];

      if (pdfDoc.numPages === 0) {
        findings.push({
          severity: 'info',
          title: 'Empty PDF',
          userExplanation: 'This document contains no pages.',
          technicalExplanation: 'PDF has 0 pages. No text layer analysis possible.',
        });

        return {
          moduleId: this.id,
          status: 'success',
          score: 0,
          confidence: 0.8,
          findings,
          overlays: [],
          raw: { pages: [], pagesWithText: 0, pagesWithoutText: 0 },
          executionTimeMs: performance.now() - start,
        };
      }

      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const textContent = await page.getTextContent();

        const items = textContent.items.filter(
          (item) => 'str' in item
        ) as Array<{ str: string; transform: number[] }>;

        const textLength = items.reduce((sum, item) => sum + item.str.length, 0);
        const hasTextLayer = textLength > 10; // At least 10 characters

        pageInfos.push({
          page: i,
          hasTextLayer,
          textLength,
          itemCount: items.length,
        });
      }

      const pagesWithText = pageInfos.filter((p) => p.hasTextLayer);
      const pagesWithoutText = pageInfos.filter((p) => !p.hasTextLayer);

      // Check for missing text layers
      if (pagesWithoutText.length > 0 && pagesWithText.length > 0) {
        // Mixed: some pages have text, others don't
        score += 0.3;
        findings.push({
          severity: 'medium',
          title: 'Inconsistent text layers',
          userExplanation: `Some pages have embedded text while others are image-only (pages ${pagesWithoutText.map((p) => p.page).join(', ')} have no text). This can indicate that some pages were modified or replaced.`,
          whyItMatters: 'In a normal document, all pages either have text or are all scanned images. A mix of both suggests some pages may have been swapped or flattened to hide edits.',
          evidenceItems: [
            { label: 'Pages with text', value: `${pagesWithText.length} page(s): ${pagesWithText.map(p => p.page).join(', ')}`, type: 'expected' },
            { label: 'Pages without text', value: `${pagesWithoutText.length} page(s): ${pagesWithoutText.map(p => p.page).join(', ')}`, type: 'found' },
          ],
          technicalExplanation: `${pagesWithText.length} pages have text layers, ${pagesWithoutText.length} pages are image-only. Image-only pages: ${pagesWithoutText.map((p) => p.page).join(', ')}.`,
        });
      } else if (pagesWithoutText.length === pageInfos.length && pageInfos.length > 0) {
        // All pages lack text
        findings.push({
          severity: 'info',
          title: 'No text layers detected',
          userExplanation:
            'This document has no embedded text on any page. It may be a scanned document or a document composed entirely of images.',
          technicalExplanation: `All ${pageInfos.length} pages lack embedded text layers. Total text content length: 0.`,
        });
      }

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Text layers present',
          userExplanation: 'All pages in this document contain embedded text layers.',
          technicalExplanation: `${pagesWithText.length} of ${pageInfos.length} pages have embedded text layers. Average text items per page: ${Math.round(pagesWithText.reduce((s, p) => s + p.itemCount, 0) / pagesWithText.length)}.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score: Math.min(1.0, score),
        confidence: 0.8,
        findings,
        overlays: [],
        raw: {
          pages: pageInfos,
          pagesWithText: pagesWithText.length,
          pagesWithoutText: pagesWithoutText.length,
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
