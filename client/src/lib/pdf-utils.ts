/**
 * pdf.js wrapper with security configuration per §12.4, §12.5
 */
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Configure pdf.js worker — use Vite ?url import for reliable resolution
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export interface ParsedPDFInfo {
  pageCount: number;
  pdfVersion: string;
}

/**
 * Load a PDF from an ArrayBuffer with security settings.
 * Disables auto-fetch, streaming, and eval support for safety.
 * Font-face rendering is enabled for accurate visual analysis.
 */
export async function loadPDF(
  buffer: ArrayBuffer
): Promise<pdfjsLib.PDFDocumentProxy> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    disableAutoFetch: true,
    disableStream: true,
    disableFontFace: false,
    isEvalSupported: false,
    // Do not extract embedded files
    pdfBug: false,
  });

  const pdfDocument = await loadingTask.promise;
  return pdfDocument;
}

/**
 * Extract basic document info from a loaded PDF.
 */
export async function getPDFInfo(
  pdfDocument: pdfjsLib.PDFDocumentProxy
): Promise<ParsedPDFInfo> {
  const pageCount = pdfDocument.numPages;

  // pdfjs-dist provides fingerprints but not direct version access
  // We try to extract from metadata or fall back to a default
  let pdfVersion = 'Unknown';
  try {
    const metadata = await pdfDocument.getMetadata();
    if (metadata.info && 'PDFFormatVersion' in metadata.info) {
      pdfVersion = String(
        (metadata.info as Record<string, unknown>).PDFFormatVersion
      );
    }
  } catch {
    // version not available
  }

  return { pageCount, pdfVersion };
}

/**
 * Extract metadata dictionary from the PDF.
 */
export async function extractMetadata(
  pdfDocument: pdfjsLib.PDFDocumentProxy
): Promise<Record<string, unknown>> {
  const metadata = await pdfDocument.getMetadata();
  const info = (metadata.info ?? {}) as Record<string, unknown>;
  return info;
}

/**
 * Extract XMP metadata as a JSON string if present.
 * Returns a JSON-serialized representation of the XMP metadata, or null.
 */
export async function extractXMPMetadata(
  pdfDocument: pdfjsLib.PDFDocumentProxy
): Promise<string | null> {
  try {
    const metadata = await pdfDocument.getMetadata();
    if (metadata.metadata) {
      // metadata.metadata is a Metadata object with getAll()
      const raw = metadata.metadata.getAll();
      return JSON.stringify(raw);
    }
  } catch {
    // XMP not available
  }
  return null;
}

export { pdfjsLib };
