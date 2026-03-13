/**
 * OCR Comparison Module — §6.5
 * ID: ocr · Weight: 0.18 · Profiles: Standard, Deep
 *
 * Compares OCR-extracted text from rendered page images against
 * the embedded text layer from pdf.js. Mismatches indicate possible
 * text replacement tampering.
 *
 * Lazy-loads Tesseract.js when the module starts.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
  OverlayData,
  EvidenceItem,
} from '../types';

// Resolve the Tesseract worker script from node_modules so the browser
// fetches it directly instead of attempting importScripts from the CDN.
import tesseractWorkerUrl from 'tesseract.js/dist/worker.min.js?url';

interface OCRWord {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  confidence: number;
}

function isOCRWord(w: unknown): w is OCRWord {
  if (w == null || typeof w !== 'object') return false;
  const obj = w as Record<string, unknown>;
  if (typeof obj.text !== 'string' || typeof obj.confidence !== 'number') return false;
  if (obj.bbox == null || typeof obj.bbox !== 'object') return false;
  const bbox = obj.bbox as Record<string, unknown>;
  return (
    typeof bbox.x0 === 'number' &&
    typeof bbox.y0 === 'number' &&
    typeof bbox.x1 === 'number' &&
    typeof bbox.y1 === 'number'
  );
}

interface OCRPageResult {
  page: number;
  ocrText: string;
  embeddedText: string;
  similarity: number;
  mismatches: Array<{
    ocrWord: string;
    embeddedWord: string;
  }>;
  words: Array<{
    text: string;
    bbox: { x0: number; y0: number; x1: number; y1: number };
    confidence: number;
  }>;
}

export class OCRComparisonModule implements DetectionModule {
  id = 'ocr' as const;
  name = 'OCRComparisonModule';
  displayName = 'Text Verification';
  description = 'Compares visible text against embedded text layer via OCR';
  weight = 0.18;
  profiles = ['standard' as const, 'deep' as const];
  /** BCP-47 language codes for Tesseract (e.g. 'eng', 'fra', 'deu+eng'). */
  language: string;

  constructor(language = 'eng') {
    this.language = language;
  }

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    const overlays: OverlayData[] = [];
    let score = 0;
    const pageResults: OCRPageResult[] = [];

    try {
      const rawPageImages = input.pageImages;
      if (
        !Array.isArray(rawPageImages) ||
        !rawPageImages.every(
          (p: unknown): p is { page: number; imageData: ImageData; width: number; height: number } => {
            const obj = p as Record<string, unknown>;
            return (
              obj != null &&
              typeof obj.page === 'number' &&
              typeof obj.width === 'number' &&
              typeof obj.height === 'number' &&
              obj.imageData instanceof ImageData
            );
          }
        )
      ) {
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
          error: 'Invalid or missing page images',
        };
      }
      const pageImages = rawPageImages;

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

      // Lazy-load Tesseract.js
      input.emit({
        type: 'LOG',
        timestamp: Date.now(),
        data: { message: 'Loading OCR engine...', level: 'info', moduleId: this.id },
      });

      let Tesseract: typeof import('tesseract.js');
      try {
        Tesseract = await import('tesseract.js');
      } catch (importErr) {
        console.warn('[OCR] Failed to load Tesseract.js:', importErr);
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [{
            severity: 'info',
            title: 'OCR engine not available',
            userExplanation: 'Text verification was skipped because the OCR engine could not be loaded.',
            technicalExplanation: `Tesseract.js failed to load: ${String(importErr)}. Module skipped.`,
          }],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
        };
      }

      // Create Tesseract worker — use local worker script to avoid CDN failures
      const worker = await Tesseract.createWorker(this.language, undefined, {
        workerPath: tesseractWorkerUrl,
        workerBlobURL: false,
      });

      try {
        // Get embedded text from textlayer module results
        const pdfDoc = input.pdfDocument as import('pdfjs-dist').PDFDocumentProxy;

        for (let i = 0; i < pageImages.length; i++) {
          const pageImage = pageImages[i]!;

          input.emit({
            type: 'PAGE_PROGRESS',
            timestamp: Date.now(),
            data: {
              page: i + 1,
              totalPages: pageImages.length,
              moduleId: this.id,
              message: `Running OCR on page ${pageImage.page}...`,
            },
          });

          // Create canvas from ImageData for Tesseract
          const canvas = document.createElement('canvas');
          canvas.width = pageImage.width;
          canvas.height = pageImage.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error(`Failed to acquire 2D context for page ${pageImage.page}`);
          }
          ctx.putImageData(pageImage.imageData, 0, 0);

          // Run OCR
          const ocrResult = await worker.recognize(canvas);

          // Extract embedded text
          let embeddedText = '';
          try {
            const page = await pdfDoc.getPage(pageImage.page);
            const textContent = await page.getTextContent();
            embeddedText = textContent.items
              .filter((item) => 'str' in item)
              .map((item) => (item as { str: string }).str)
              .join(' ');
          } catch (textErr) {
            console.warn(`[OCR] Could not extract embedded text for page ${pageImage.page}:`, textErr);
          }

          const ocrText = ocrResult.data.text.trim();
          const ocrData = ocrResult.data as unknown as Record<string, unknown>;
          const rawWords = Array.isArray(ocrData.words) ? ocrData.words : [];
          const words: OCRWord[] = rawWords.filter(isOCRWord);

          // Compare texts
          const normalizedOCR = normalizeText(ocrText);
          const normalizedEmbedded = normalizeText(embeddedText);
          const similarity = computeSimilarity(normalizedOCR, normalizedEmbedded);

          // Find specific mismatches
          const mismatches = findMismatches(normalizedOCR, normalizedEmbedded);

          pageResults.push({
            page: pageImage.page,
            ocrText: ocrText.substring(0, 500),
            embeddedText: embeddedText.substring(0, 500),
            similarity,
            mismatches,
            words,
          });

          // Analyze results
          if (embeddedText.length < 10 && ocrText.length > 20) {
            // Page has visible text but no embedded text layer
            score += 0.3;
            findings.push({
              severity: 'high',
              title: 'Missing text layer',
              page: pageImage.page,
              userExplanation: `Page ${pageImage.page} has visible text but no embedded text layer. This may indicate that the text was added as an image overlay.`,
              whyItMatters: 'A legitimate PDF normally contains searchable text. When text is only visible as an image, it could mean someone replaced the original content with a doctored image.',
              evidenceItems: [
                { label: 'Visible text (OCR)', value: ocrText.substring(0, 150) + (ocrText.length > 150 ? '…' : ''), type: 'found' },
                { label: 'Embedded text', value: embeddedText.length > 0 ? embeddedText.substring(0, 150) : '(empty — no text stored in PDF)', type: 'expected' },
                { label: 'OCR characters found', value: `${ocrText.length}`, type: 'detail' },
                { label: 'Embedded characters', value: `${embeddedText.length}`, type: 'warning' },
              ],
              technicalExplanation: `OCR detected ${ocrText.length} characters of text, but embedded text layer contains only ${embeddedText.length} characters. Missing text layer suggests image-based text overlay or flattened content.`,
            });
          } else if (similarity < 0.90 && embeddedText.length > 10) {
            // Text mismatch detected
            const severityLevel = similarity < 0.7 ? 'critical' : similarity < 0.85 ? 'high' : 'medium';
            score += severityLevel === 'critical' ? 0.5 : severityLevel === 'high' ? 0.35 : 0.2;

            // Build evidence items showing mismatches
            const evidenceItems: EvidenceItem[] = [
              { label: 'Match score', value: `${(similarity * 100).toFixed(0)}% (${similarity < 0.7 ? 'very low' : similarity < 0.85 ? 'low' : 'below normal'})`, type: 'comparison' },
              { label: 'Words that differ', value: `${mismatches.length} word-level mismatches`, type: 'warning' },
            ];
            // Show each mismatch as evidence
            for (const mm of mismatches.slice(0, 5)) {
              if (mm.embeddedWord && mm.ocrWord) {
                evidenceItems.push({ label: 'Stored in PDF', value: `"${mm.embeddedWord}"`, type: 'expected' });
                evidenceItems.push({ label: 'Visible on page', value: `"${mm.ocrWord}"`, type: 'found' });
              } else if (mm.ocrWord && !mm.embeddedWord) {
                evidenceItems.push({ label: 'Extra visible word', value: `"${mm.ocrWord}" (not in PDF text)`, type: 'found' });
              } else if (mm.embeddedWord && !mm.ocrWord) {
                evidenceItems.push({ label: 'Missing from view', value: `"${mm.embeddedWord}" (in PDF but not visible)`, type: 'warning' });
              }
            }
            if (mismatches.length > 5) {
              evidenceItems.push({ label: 'More mismatches', value: `+${mismatches.length - 5} additional differences not shown`, type: 'detail' });
            }

            findings.push({
              severity: severityLevel,
              title: 'Possible text modification detected',
              page: pageImage.page,
              userExplanation: `Some text on page ${pageImage.page} appears different from what is stored inside the PDF file. The words you see on the page don't match the words saved in the document's data.`,
              whyItMatters: 'In a normal PDF, the text you see and the text stored internally are identical. When they differ, it suggests someone may have changed what the document shows without updating the underlying data — a common sign of tampering.',
              evidenceItems,
              technicalExplanation: `OCR mismatch between rendered text and embedded text layer. Similarity score: ${similarity.toFixed(2)}. ${mismatches.length} word-level mismatches detected.`,
            });

            // Add overlay data for mismatch regions
            if (words.length > 0) {
              overlays.push({
                type: 'ocr-mismatch',
                page: pageImage.page,
                regions: words
                  .filter((w) => w.confidence < 80)
                  .map((w) => ({
                    x: w.bbox.x0,
                    y: w.bbox.y0,
                    width: w.bbox.x1 - w.bbox.x0,
                    height: w.bbox.y1 - w.bbox.y0,
                  })),
              });
            }
          }

          // Clean up canvas
          canvas.width = 0;
          canvas.height = 0;
        }
      } finally {
        await worker.terminate();
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Text verification passed',
          userExplanation: 'The visible text on all analyzed pages matches the embedded text layer.',
          technicalExplanation: `OCR comparison completed on ${pageImages.length} pages. All pages show high text similarity (≥ 0.90).`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: pageResults.length > 0 ? 0.85 : 0.3,
        findings,
        overlays,
        raw: {
          pageResults: pageResults.map((r) => ({
            page: r.page,
            similarity: r.similarity,
            mismatchCount: r.mismatches.length,
            ocrLength: r.ocrText.length,
            embeddedLength: r.embeddedText.length,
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

function normalizeText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[^\w\s]/g, '')
    .toLowerCase()
    .trim();
}

function computeSimilarity(a: string, b: string): number {
  if (a.length === 0 && b.length === 0) return 1;
  if (a.length === 0 || b.length === 0) return 0;

  // Positional word-level comparison — consistent with findMismatches
  const wordsA = a.split(/\s+/).filter(Boolean);
  const wordsB = b.split(/\s+/).filter(Boolean);

  if (wordsA.length === 0 && wordsB.length === 0) return 1;

  const maxLen = Math.max(wordsA.length, wordsB.length);
  if (maxLen === 0) return 1;

  const minLen = Math.min(wordsA.length, wordsB.length);
  let matches = 0;
  for (let i = 0; i < minLen; i++) {
    if (wordsA[i] === wordsB[i]) matches++;
  }

  return matches / maxLen;
}

function findMismatches(
  ocrText: string,
  embeddedText: string
): Array<{ ocrWord: string; embeddedWord: string }> {
  const ocrWords = ocrText.split(/\s+/).filter(Boolean);
  const embWords = embeddedText.split(/\s+/).filter(Boolean);
  const mismatches: Array<{ ocrWord: string; embeddedWord: string }> = [];

  const maxLen = Math.min(ocrWords.length, embWords.length);
  for (let i = 0; i < maxLen; i++) {
    if (ocrWords[i] !== embWords[i]) {
      mismatches.push({ ocrWord: ocrWords[i]!, embeddedWord: embWords[i]! });
    }
    if (mismatches.length >= 10) break; // Limit to 10 mismatches
  }

  // Handle remaining words when arrays differ in length
  if (mismatches.length < 10) {
    if (ocrWords.length > embWords.length) {
      for (let i = maxLen; i < ocrWords.length && mismatches.length < 10; i++) {
        mismatches.push({ ocrWord: ocrWords[i]!, embeddedWord: '' });
      }
    } else if (embWords.length > ocrWords.length) {
      for (let i = maxLen; i < embWords.length && mismatches.length < 10; i++) {
        mismatches.push({ ocrWord: '', embeddedWord: embWords[i]! });
      }
    }
  }

  return mismatches;
}
