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
          whyItMatters: 'When someone edits a PDF to change its contents, the editing tool often leaves its name in the "Producer" field, creating a mismatch with the original creator.',
          evidenceItems: [
            { label: 'Original creator', value: creator, type: 'expected' },
            { label: 'Last saved by', value: producer, type: 'found' },
          ],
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
            whyItMatters: 'PDF editors are commonly used to alter document content such as amounts, dates, or names after the original document was created.',
            evidenceItems: [
              { label: 'Editor detected', value: matchedEditor, type: 'found' },
              { label: 'Full producer field', value: producer, type: 'detail' },
            ],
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
              whyItMatters: 'Documents that are changed long after they were first created may have had their contents modified at a later date.',
              evidenceItems: [
                { label: 'Created', value: cDate.toLocaleDateString(), type: 'expected' },
                { label: 'Last modified', value: mDate.toLocaleDateString(), type: 'found' },
                { label: 'Time gap', value: `${Math.round(diffDays)} days`, type: 'warning' },
              ],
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
          whyItMatters: 'Removing metadata is a common technique to hide traces of editing, such as which tool was used to modify the document.',
          evidenceItems: [
            { label: 'Missing fields', value: missingFields.join(', '), type: 'warning' },
            { label: 'Fields checked', value: 'Creator, Producer, Author, CreationDate', type: 'detail' },
            { label: 'Missing count', value: `${missingFields.length} of 4 standard fields`, type: 'comparison' },
          ],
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
                whyItMatters: 'A PDF stores its creation info in two places. When these two records disagree, it suggests someone edited one but forgot to update the other — a telltale sign of modification.',
                evidenceItems: [
                  { label: 'Info dict Creator', value: creator, type: 'expected' },
                  { label: 'XMP Creator', value: xmpCreator, type: 'found' },
                ],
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
