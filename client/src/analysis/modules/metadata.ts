/**
 * Metadata Analysis Module — §6.1
 * ID: metadata · Weight: 0.08 · Profiles: Quick, Standard, Deep
 *
 * Checks: Creator ≠ Producer, known editor signatures, ModDate vs CreationDate,
 * missing metadata, XMP/Info dictionary mismatch.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
} from '../types';
import { extractMetadata, extractXMPMetadata } from '../../lib/pdf-utils';
import type { PDFDocumentProxy } from 'pdfjs-dist';

const KNOWN_EDITORS = [
  'adobe acrobat',
  'pdfill',
  'itext',
  'foxit editor',
  'foxit phantompdf',
  'nitro',
  'pdfelement',
  'sejda',
  'smallpdf',
  'pdf-xchange',
];

export class MetadataAnalysisModule implements DetectionModule {
  id = 'metadata' as const;
  name = 'MetadataAnalysisModule';
  displayName = 'Document Info Check';
  description = 'Checks PDF metadata fields for inconsistencies';
  weight = 0.08;
  profiles = ['quick' as const, 'standard' as const, 'deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    let score = 0;

    try {
      const pdfDoc = input.pdfDocument as PDFDocumentProxy;
      const info = await extractMetadata(pdfDoc);
      const xmpRaw = await extractXMPMetadata(pdfDoc);

      const creator = String(info.Creator ?? '').trim();
      const producer = String(info.Producer ?? '').trim();
      const creationDate = String(info.CreationDate ?? '');
      const modDate = String(info.ModDate ?? '');
      const author = String(info.Author ?? '').trim();
      const title = String(info.Title ?? '').trim();

      // Store extracted metadata in input for downstream modules
      input.metadata.creator = creator || undefined;
      input.metadata.producer = producer || undefined;
      input.metadata.creationDate = creationDate || undefined;
      input.metadata.modDate = modDate || undefined;
      input.metadata.author = author || undefined;
      input.metadata.title = title || undefined;

      // Check 1: Creator ≠ Producer
      if (creator && producer && creator.toLowerCase() !== producer.toLowerCase()) {
        score += 0.25;
        findings.push({
          severity: 'medium',
          title: 'Creator and Producer mismatch',
          userExplanation:
            'This document was created with one program but edited or saved with a different program.',
          technicalExplanation: `Creator field ('${creator}') differs from Producer field ('${producer}'). Indicates post-creation editing.`,
        });
      }

      // Check 2: Known editor signatures in Producer
      if (producer) {
        const producerLower = producer.toLowerCase();
        const matchedEditor = KNOWN_EDITORS.find((ed) =>
          producerLower.includes(ed)
        );
        if (matchedEditor) {
          score += 0.2;
          findings.push({
            severity: 'medium',
            title: 'Known PDF editor detected',
            userExplanation:
              'This document was processed by a known PDF editing tool, which may indicate post-creation modifications.',
            technicalExplanation: `Producer field contains known editor signature: '${matchedEditor}'. Full producer: '${producer}'.`,
          });
        }
      }

      // Check 3: ModDate significantly after CreationDate
      if (creationDate && modDate) {
        const cDate = parsePDFDate(creationDate);
        const mDate = parsePDFDate(modDate);
        if (cDate && mDate) {
          const diffMs = mDate.getTime() - cDate.getTime();
          const diffDays = diffMs / (1000 * 60 * 60 * 24);
          if (diffDays > 30) {
            score += 0.15;
            findings.push({
              severity: 'low',
              title: 'Document modified long after creation',
              userExplanation: `This document was modified ${Math.round(diffDays)} days after it was created. This may be normal, but could indicate later changes.`,
              technicalExplanation: `CreationDate: ${creationDate}, ModDate: ${modDate}. Time difference: ${Math.round(diffDays)} days.`,
            });
          }
        }
      }

      // Check 4: Missing metadata fields
      const missingFields: string[] = [];
      if (!creator) missingFields.push('Creator');
      if (!producer) missingFields.push('Producer');
      if (!author) missingFields.push('Author');
      if (!creationDate) missingFields.push('CreationDate');

      if (missingFields.length >= 3) {
        score += 0.15;
        findings.push({
          severity: 'low',
          title: 'Missing metadata fields',
          userExplanation:
            'Several standard document information fields are missing. This can happen when metadata has been intentionally stripped.',
          technicalExplanation: `Missing fields: ${missingFields.join(', ')}. ${missingFields.length} of 4 standard fields absent.`,
        });
      }

      // Check 5: XMP / Info dictionary mismatch
      if (xmpRaw && creator) {
        try {
          const xmpData = JSON.parse(xmpRaw);
          if (xmpData && typeof xmpData === 'object') {
            const xmpCreator =
              xmpData['dc:creator'] ?? xmpData['xmp:CreatorTool'] ?? '';
            if (
              xmpCreator &&
              typeof xmpCreator === 'string' &&
              xmpCreator.toLowerCase() !== creator.toLowerCase()
            ) {
              score += 0.35;
              findings.push({
                severity: 'high',
                title: 'XMP and Info dictionary mismatch',
                userExplanation:
                  'The document contains conflicting information about how it was created. This is unusual and may indicate tampering.',
                technicalExplanation: `XMP Creator ('${xmpCreator}') differs from Info dict Creator ('${creator}'). Inconsistency between metadata sources.`,
              });
            }
          }
        } catch {
          // XMP parse error — not a finding
        }
      }

      // Clamp score
      score = Math.min(1.0, score);

      // If no issues found
      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Metadata appears consistent',
          userExplanation:
            'No significant metadata inconsistencies were found in this document.',
          technicalExplanation:
            'All standard metadata fields are present and consistent. No known editor signatures detected.',
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: findings.length > 0 && score > 0 ? 0.7 : 0.5,
        findings,
        overlays: [],
        raw: { info, xmpRaw },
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

function parsePDFDate(dateStr: string): Date | null {
  // PDF date format: D:YYYYMMDDHHmmSSOHH'mm'
  const match = dateStr.match(
    /D:(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?/
  );
  if (!match) {
    // Try ISO format
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
  }
  const [, year, month, day, hour = '0', min = '0', sec = '0'] = match;
  return new Date(
    parseInt(year!),
    parseInt(month!) - 1,
    parseInt(day!),
    parseInt(hour),
    parseInt(min),
    parseInt(sec)
  );
}
