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
} from '../types';

interface OCRPageResult {
  page: number;
  ocrText: string;
  embeddedText: string;
  similarity: number;
  mismatches: Array<{
    ocrWord: string;
    embeddedWord: string;
    position?: { x: number; y: number };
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

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    const overlays: OverlayData[] = [];
    let score = 0;
    const pageResults: OCRPageResult[] = [];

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

      // Lazy-load Tesseract.js
      input.emit({
        type: 'LOG',
        timestamp: Date.now(),
        data: { message: 'Loading OCR engine...', level: 'info', moduleId: this.id },
      });

      let Tesseract: typeof import('tesseract.js');
      try {
        Tesseract = await import('tesseract.js');
      } catch {
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [{
            severity: 'info',
            title: 'OCR engine not available',
            userExplanation: 'Text verification was skipped because the OCR engine could not be loaded.',
            technicalExplanation: 'Tesseract.js failed to load. Module skipped.',
          }],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
        };
      }

      // Create Tesseract worker
      const worker = await Tesseract.createWorker('eng');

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
          const ctx = canvas.getContext('2d')!;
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
          } catch {
            // No embedded text available
          }

          const ocrText = ocrResult.data.text.trim();
          const ocrData = ocrResult.data as unknown as Record<string, unknown>;
          const rawWords = Array.isArray(ocrData.words) ? ocrData.words : [];
          const words = rawWords.map((w: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number }; confidence: number }) => ({
            text: w.text,
            bbox: w.bbox,
            confidence: w.confidence,
          }));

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
              technicalExplanation: `OCR detected ${ocrText.length} characters of text, but embedded text layer contains only ${embeddedText.length} characters. Missing text layer suggests image-based text overlay or flattened content.`,
            });
          } else if (similarity < 0.90 && embeddedText.length > 10) {
            // Text mismatch detected
            const severityLevel = similarity < 0.7 ? 'critical' : similarity < 0.85 ? 'high' : 'medium';
            score += severityLevel === 'critical' ? 0.5 : severityLevel === 'high' ? 0.35 : 0.2;

            findings.push({
              severity: severityLevel,
              title: 'Possible text modification detected',
              page: pageImage.page,
              userExplanation: `Some text on page ${pageImage.page} appears different from what is stored inside the PDF file. This may happen if someone edited the document visually.`,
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

  // Use word-level comparison for better accuracy
  const wordsA = a.split(/\s+/);
  const wordsB = b.split(/\s+/);

  if (wordsA.length === 0 && wordsB.length === 0) return 1;

  const setA = new Set(wordsA);
  const setB = new Set(wordsB);

  let matches = 0;
  for (const word of setA) {
    if (setB.has(word)) matches++;
  }

  const union = new Set([...setA, ...setB]).size;
  return union > 0 ? matches / union : 0;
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

  return mismatches;
}
