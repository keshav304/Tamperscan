/**
 * Vector/Raster Detection Module — §6.9
 * ID: vectorRaster · Weight: 0.05 · Profiles: Quick, Standard, Deep
 *
 * Detects pages that are entirely raster images vs vector text,
 * mixed overlays, and inconsistent page types.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
} from '../types';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { OPS } from 'pdfjs-dist';

interface PageComposition {
  page: number;
  vectorOps: number;
  rasterOps: number;
  ratio: number; // vector / (vector + raster), 0 = all raster, 1 = all vector
  isFullPageRaster: boolean;
}

export class VectorRasterModule implements DetectionModule {
  id = 'vectorRaster' as const;
  name = 'VectorRasterModule';
  displayName = 'Content Type Check';
  description = 'Detects pages that are images vs vector text';
  weight = 0.05;
  profiles = ['quick' as const, 'standard' as const, 'deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    let score = 0;

    try {
      if (!input.pdfDocument) {
        return {
          moduleId: this.id,
          status: 'failed',
          score: 0,
          confidence: 0,
          findings: [],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
          error: 'No PDF document provided',
        };
      }
      const pdfDoc = input.pdfDocument as PDFDocumentProxy;
      const pages: PageComposition[] = [];

      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const opList = await page.getOperatorList();

        let vectorOps = 0;
        let rasterOps = 0;

        for (const op of opList.fnArray) {
          if (isVectorOp(op)) vectorOps++;
          if (isRasterOp(op)) rasterOps++;
        }

        const total = vectorOps + rasterOps;
        const ratio = total > 0 ? vectorOps / total : 1;
        const isFullPageRaster = rasterOps > 0 && vectorOps < 3;

        pages.push({ page: i, vectorOps, rasterOps, ratio, isFullPageRaster });
      }

      // Check 1: Full-page raster pages with no vector text
      const fullRasterPages = pages.filter((p) => p.isFullPageRaster);
      if (fullRasterPages.length > 0) {
        const allRaster = fullRasterPages.length === pages.length;
        if (!allRaster) {
          // Only some pages are raster — suspicious
          score += 0.4;
          findings.push({
            severity: 'high',
            title: 'Inconsistent page types',
            userExplanation: `Some pages in this document are stored as images instead of text (pages ${fullRasterPages.map((p) => p.page).join(', ')}). This is unusual in a document that also contains text-based pages.`,
            whyItMatters: 'When some pages are images and others are text, it often means those image pages were converted to hide any editing traces — like printing and re-scanning specific pages.',
            evidenceItems: [
              { label: 'Image-only pages', value: fullRasterPages.map((p) => `Page ${p.page}`).join(', '), type: 'found' },
              { label: 'Text-based pages', value: pages.filter(p => !p.isFullPageRaster).map(p => `Page ${p.page}`).join(', '), type: 'expected' },
              { label: 'Expected', value: 'All pages should be the same type', type: 'expected' },
            ],
            technicalExplanation: `${fullRasterPages.length} of ${pages.length} pages are full-page raster images with minimal vector content. Pages ${fullRasterPages.map((p) => p.page).join(', ')} have <3 vector ops each. Inconsistent page composition suggests selective flattening.`,
          });
        } else {
          // All pages are raster (likely a scanned document)
          score += 0.1;
          findings.push({
            severity: 'medium',
            title: 'Document appears to be scanned',
            userExplanation:
              'All pages in this document are stored as images. This is typical for scanned documents, but also occurs when documents are "flattened" to hide editing traces.',
            whyItMatters: 'While scanned documents are common, "flattening" a PDF converts editable text into images, making it impossible to detect text-level changes.',
            evidenceItems: [
              { label: 'Page type', value: 'All pages are images (raster)', type: 'found' },
              { label: 'Pages analyzed', value: `${pages.length}`, type: 'detail' },
            ],
            technicalExplanation: `All ${pages.length} pages are full-page raster images. This is consistent with a scanned document or a fully flattened export.`,
          });
        }
      }

      // Check 2: Mixed vector + covering raster on same page
      const mixedPages = pages.filter(
        (p) => p.rasterOps > 0 && p.vectorOps > 5 && p.ratio < 0.7
      );
      if (mixedPages.length > 0) {
        score += 0.3;
        findings.push({
          severity: 'medium',
          title: 'Mixed content detected',
          userExplanation: `Some pages contain both text and image overlays. This can happen when parts of a document are covered by images to hide or replace content.`,
          whyItMatters: 'Placing an image on top of text is a common way to "cover up" original content. The text still exists underneath, but the image hides it from view.',
          evidenceItems: [
            { label: 'Affected pages', value: mixedPages.map((p) => `Page ${p.page}`).join(', '), type: 'found' },
            ...mixedPages.slice(0, 3).map(p => ({
              label: `Page ${p.page} ratio` as string,
              value: `${p.vectorOps} text ops + ${p.rasterOps} image ops (${(p.ratio * 100).toFixed(0)}% text)` as string,
              type: 'comparison' as const,
            })),
          ],
          technicalExplanation: `Pages ${mixedPages.map((p) => p.page).join(', ')} have significant raster operations (${mixedPages.map((p) => p.rasterOps).join(', ')} raster ops) mixed with vector text (${mixedPages.map((p) => p.vectorOps).join(', ')} vector ops). Vector/raster ratio: ${mixedPages.map((p) => p.ratio.toFixed(2)).join(', ')}.`,
        });
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Content types are consistent',
          userExplanation:
            'All pages in this document have consistent content types (text and/or images).',
          technicalExplanation: `${pages.length} pages analyzed. Average vector/raster ratio: ${pages.length > 0 ? (pages.reduce((s, p) => s + p.ratio, 0) / pages.length).toFixed(2) : 'N/A'}. No inconsistencies detected.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: 0.7,
        findings,
        overlays: [],
        raw: {
          pages: pages.map((p) => ({
            page: p.page,
            vectorOps: p.vectorOps,
            rasterOps: p.rasterOps,
            ratio: p.ratio,
            isFullPageRaster: p.isFullPageRaster,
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

function isVectorOp(op: number): boolean {
  return (
    op === OPS.showText ||
    op === OPS.showSpacedText ||
    op === OPS.moveTo ||
    op === OPS.lineTo ||
    op === OPS.curveTo ||
    op === OPS.rectangle ||
    op === OPS.stroke ||
    op === OPS.fill ||
    op === OPS.eoFill
  );
}

function isRasterOp(op: number): boolean {
  return (
    op === OPS.paintImageXObject ||
    op === OPS.paintImageMaskXObject ||
    op === OPS.paintInlineImageXObject
  );
}
